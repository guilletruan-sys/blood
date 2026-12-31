import { useEffect, useState } from 'preact/hooks'
import { advise, backAfter, estimate, history, lastSets, localDay, onlyCardio } from './coach'
import type { Active, Day, PlanItem, Session, SetLog, State } from './model'
import { planFor, swap } from './plan'
import { defaultDays, extraDay, FREE } from './routine'

// The app was first called Gimnasio. The saved data and the backups keep that name, so that none is lost.
const PREFIX = 'gimnasio.'
type Key = keyof State

const empty = (): State => ({
  prefs: { sex: null, careBack: true, sound: true, saved: '', extra: true },
  days: defaultDays(),
  sessions: [],
  active: null,
  draft: null,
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
export const known = (id: string) => [...state.days, ...[...state.sessions].reverse()].flatMap((from) => from.items.map((i) => ('plan' in i ? i.plan : i))).find((p) => p.ex === id) ?? planFor(id)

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

export const lastBack = () => backAfter(state.sessions)
export const adviceFor = (plan: PlanItem) => advise(plan, lastSets(state.sessions, plan.ex), lastBack())

/** The workout without what was not done. */
export function finished(active: Active): Session {
  const { at: _at, rest: _rest, ...session } = active
  return { ...session, end: Date.now(), items: active.items.filter((i) => i.sets.length) }
}

const keep = (session: Session) => update('sessions', (all) => [...all.filter((s) => s.id !== session.id), session].sort((a, b) => a.start - b.start))

export function finish(session: Session) {
  keep(session)
  update('active', () => null)
}

export function removeSession(id: string) {
  skip(state.sessions.find((s) => s.id === id)?.watch?.map((w) => w.start) ?? [])
  update('sessions', (all) => all.filter((s) => s.id !== id))
  if (state.draft?.session.id === id) update('draft', () => null)
}

/** Workouts of the watch that the person does not want. */
export const skip = (starts: number[]) => {
  if (starts.length) update('prefs', (p) => void (p.skipped = [...new Set([...(p.skipped ?? []), ...starts])]))
}

/** The sets an exercise asked for at some moment, with what was known then. */
export function fill(plan: PlanItem, at: number): SetLog[] {
  const before = state.sessions.filter((s) => s.start < at)
  const last = lastSets(before, plan.ex)
  const later = last ? undefined : history(state.sessions, plan.ex)[0]?.sets
  if (later) return structuredClone(later)
  const { kg, goal } = advise(plan, last, backAfter(before))
  return goal.map((n) => ({ kg, n }))
}

/** A start on that date, not in the future and not the same as another workout. */
export function startOn(date: string, minutes: number, clock = '12:00', own?: string) {
  let start = Math.max(Date.parse(`${date}T00:00`), Math.min(Date.parse(`${date}T${clock}`), Date.now() - minutes * 60_000))
  while (state.sessions.some((s) => s.start === start && s.id !== own)) start += 60_000
  return start
}

export const isNew = (key: string) => key.startsWith('nuevo/')

/** The draft has something that would be lost. */
export function unsaved() {
  const { draft, sessions } = state
  if (!draft) return false
  return isNew(draft.key) || JSON.stringify(draft.session) !== JSON.stringify(sessions.find((s) => s.id === draft.key))
}

/** Opens a workout in the editor. A past one starts with what its day asked for. False: that workout does not exist. */
export function openDraft(key: string) {
  if (state.draft?.key === key) return true
  let session = structuredClone(state.sessions.find((s) => s.id === key))
  if (isNew(key)) {
    const [, dayId, asked = ''] = key.split('/')
    const day = state.days.find((d) => d.id === dayId) ?? FREE
    const today = localDay(Date.now())
    const date = /^\d{4}-\d\d-\d\d$/.test(asked) && Date.parse(`${asked}T12:00`) && asked < today ? asked : today
    const minutes = Math.round(estimate(day) / 300) * 5 || 60
    const start = startOn(date, minutes)
    session = {
      id: Date.now().toString(36),
      dayId: day.id,
      dayName: day.name,
      color: Math.max(0, state.days.indexOf(day)),
      start,
      end: start + minutes * 60_000,
      items: day.items.map((plan) => ({ plan: structuredClone(plan), sets: fill(plan, start) })),
    }
  }
  if (!session) return false
  update('draft', () => ({ key, session: session! }))
  return true
}

/** The draft without empty sets, nor exercises without sets. */
export const cleaned = (session: Session): Session => ({
  ...session,
  items: session.items.map((i) => ({ ...i, sets: i.sets.filter((s) => s.n > 0) })).filter((i) => i.sets.length),
})

export function saveDraft() {
  if (!state.draft) return
  const session = cleaned(state.draft.session)
  // The watch had brought this workout without its exercises. Now it is one.
  const bare = isNew(state.draft.key) ? state.sessions.find((s) => !s.items.length && s.watch && localDay(s.start) === localDay(session.start)) : undefined
  if (bare && !onlyCardio(session)) {
    update('sessions', (all) => all.filter((s) => s !== bare))
    Object.assign(session, { start: bare.start, end: bare.end, watch: bare.watch })
  }
  keep(session)
  update('draft', () => null)
}

export const backup = () => JSON.stringify({ app: 'gimnasio', version: 1, date: new Date().toISOString(), ...state, active: null, draft: null })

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
  return { prefs: { ...base.prefs, ...data.prefs, saved: '', extra: true }, days: data.days, sessions: data.sessions, body: data.body, notes: data.notes ?? {}, active: null, draft: null }
}

export function restore(next: State) {
  for (const key of Object.keys(next) as Key[]) {
    if (key === 'active') continue
    update(key, () => next[key] as never)
  }
}
