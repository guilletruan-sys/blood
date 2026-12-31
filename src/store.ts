import { useEffect, useState } from 'preact/hooks'
import { advise, lastSets } from './coach'
import type { Active, Day, PlanItem, Session, State } from './model'
import { planFor, swap } from './plan'
import { defaultDays, extraDay } from './routine'

// The app was first called Gimnasio. The saved data and the backups keep that name, so that none is lost.
const PREFIX = 'gimnasio.'
type Key = keyof State

const empty = (): State => ({
  prefs: { sex: null, careBack: true, sound: true, saved: '', extra: true },
  days: defaultDays(),
  sessions: [],
  active: null,
  body: [],
  notes: {},
})

function read(): State {
  const state = empty()
  for (const key of Object.keys(state) as Key[]) {
    try {
      const text = localStorage.getItem(PREFIX + key)
      if (text === null) continue
      const value = JSON.parse(text)
      Object.assign(state, { [key]: key === 'prefs' ? { ...state.prefs, extra: false, ...value } : value })
    } catch (error) {
      console.error(`No se pudo leer ${key}`, error)
    }
  }
  return state
}

export const state: State = read()
export let failed = false
const listeners = new Set<() => void>()

/** Changes one part of the state, saves it and draws again. */
export function update<K extends Key>(key: K, change: (value: State[K]) => State[K] | void) {
  const next = change(state[key])
  if (next !== undefined) state[key] = next as State[K]
  save(key)
  for (const listener of listeners) listener()
}

function save(key: Key) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(state[key]))
    failed = false
  } catch (error) {
    failed = true
    console.error('No se pudo guardar', error)
  }
}

export function useStore() {
  const [, draw] = useState(0)
  useEffect(() => {
    const listener = () => draw((n) => n + 1)
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }, [])
  return state
}

export const addExtra = () => update('days', (all) => (all.some((d) => d.extra) ? all : [...all, extraDay()]))

// Data from before the extra day existed gets it once.
if (!state.prefs.extra) {
  addExtra()
  update('prefs', (p) => void (p.extra = true))
}

export function start(day: Day) {
  const color = Math.max(0, state.days.indexOf(day))
  const now = Date.now()
  update('active', () => ({
    id: now.toString(36),
    dayId: day.id,
    dayName: day.name,
    color,
    start: now,
    end: now,
    at: 0,
    rest: null,
    items: day.items.map((plan) => ({ plan: structuredClone(plan), sets: [] })),
  }))
}

/** The way an exercise was planned before, or a sensible plan when it is new. */
const known = (id: string) => [...state.days, ...[...state.sessions].reverse()].flatMap((from) => from.items.map((i) => ('plan' in i ? i.plan : i))).find((p) => p.ex === id) ?? planFor(id)

/** Adds exercises at the end of the workout. It goes to the first one when the current exercise is done. */
export function addToday(ids: string[]) {
  update('active', (active) => {
    if (!active || !ids.length) return
    const now = active.items[active.at]
    if (!now || now.sets.length >= now.plan.sets) active.at = active.items.length
    active.items.push(...ids.map((id) => ({ plan: structuredClone(known(id)), sets: [] })))
  })
}

/** Puts an equivalent exercise in the routine, in one day or in all that have the old one. */
export const swapInRoutine = (from: string, to: string, dayId?: string) =>
  update('days', (days) => {
    for (const d of days) if (!dayId || d.id === dayId) d.items = d.items.map((i) => (i.ex === from ? swap(i, to) : i))
  })

/** Takes an exercise without sets out of the workout. */
export function dropToday(at: number) {
  update('active', (active) => {
    if (!active || active.items[at]?.sets.length) return
    active.items.splice(at, 1)
    active.at = Math.max(0, Math.min(active.at, active.items.length - 1))
    active.rest = null
  })
}

export const lastBack = () => state.sessions.at(-1)?.back
export const adviceFor = (plan: PlanItem) => advise(plan, lastSets(state.sessions, plan.ex), lastBack())

/** The workout without what was not done. */
export function finished(active: Active): Session {
  const { at: _at, rest: _rest, ...session } = active
  return { ...session, end: Date.now(), items: active.items.filter((i) => i.sets.length) }
}

export function finish(session: Session) {
  update('sessions', (all) => [...all, session].sort((a, b) => a.start - b.start))
  update('active', () => null)
}

export const backup = () => JSON.stringify({ app: 'gimnasio', version: 1, date: new Date().toISOString(), ...state, active: null })

/** Reads a backup. Throws when the file is something else. */
export function parseBackup(text: string): State {
  const data = JSON.parse(text)
  const ok =
    data?.app === 'gimnasio' &&
    data.version === 1 &&
    Array.isArray(data.days) &&
    data.days.every((d: Day) => d.id && d.name && Array.isArray(d.items) && d.items.every((i) => typeof i.ex === 'string' && i.sets > 0)) &&
    Array.isArray(data.sessions) &&
    data.sessions.every((s: Session) => s.id && s.start > 0 && Array.isArray(s.items) && s.items.every((i) => i.plan?.ex && Array.isArray(i.sets))) &&
    Array.isArray(data.body)
  if (!ok) throw new Error('Este archivo no es una copia de la app.')
  const base = empty()
  return { prefs: { ...base.prefs, ...data.prefs, saved: '', extra: true }, days: data.days, sessions: data.sessions, body: data.body, notes: data.notes ?? {}, active: null }
}

export function restore(next: State) {
  for (const key of Object.keys(next) as Key[]) {
    if (key === 'active') continue
    update(key, () => next[key] as never)
  }
}
