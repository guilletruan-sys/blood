import { localDay, onlyCardio } from './coach'
import type { Session, WatchLog } from './model'
import { FREE } from './routine'
import { known } from './store'

// A web app cannot read Health. A shortcut of the iPhone copies the workouts as text (scripts/atajo.mjs)
// and here they are read: a title, and then a line for each with start; end; type; energy; distance.
export const TITLE = 'blood-reloj'

export interface Found extends WatchLog {
  type: string
}

/** Kinds of workout that Blood keeps, by the name in English or Spanish, and the exercise that stands for each. */
const KINDS: [name: RegExp, ex: string][] = [
  [/strength|fuerza|pesas|muscula|\bcore\b|cross.?training|interval|hiit|mixed/i, ''],
  [/walk|camina|\bandar/i, 'outdoor-walk'],
  [/hik|senderis/i, 'hiking'],
  [/run|correr|carrera/i, 'long-run'],
  [/cycl|cicl|bici|bike|ride/i, 'steady-state-ride'],
  [/ellip|el[ií]ptic/i, 'elliptical'],
  [/\brow|\bremo/i, 'steady-state-rowing-machine'],
  [/stair|escal/i, 'stair-climber'],
]
/** The exercise for a type of workout. Nothing for weights, and undefined for what Blood does not keep. */
const exerciseOf = (type: string) => KINDS.find(([name]) => name.test(type))?.[1]

/** A number as iPhone writes it in Spanish or in English: 2.746,215 or 2,746.215. */
function amountOf(text = '') {
  const digits = text.match(/\d[\d.,]*/)?.[0].replace(/[.,]$/, '')
  if (!digits) return undefined
  const decimal = digits.includes(',') && digits.includes('.') ? (digits.lastIndexOf(',') > digits.lastIndexOf('.') ? ',' : '.') : digits.includes(',') ? ',' : /^\d{1,3}(\.\d{3})+$/.test(digits) ? ',' : '.'
  const value = Number(digits.replaceAll(decimal === ',' ? '.' : ',', '').replace(decimal, '.'))
  return Number.isFinite(value) && value > 0 ? value : undefined
}

function energy(text?: string) {
  const n = amountOf(text)
  return n && Math.round(/kj/i.test(text!) ? n / 4.184 : n)
}

function distance(text?: string) {
  const n = amountOf(text)
  if (!n) return undefined
  const km = /km/i.test(text!) ? n : /mi/i.test(text!) ? n * 1.609344 : /m/i.test(text!) || n > 100 ? n / 1000 : n
  return Math.round(km * 100) / 100 || undefined
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** A moment as the shortcut writes it, or as the iPhone does in Spanish when it leaves the format out: 31 dic 2026, 9:05. */
function moment(text = '') {
  const iso = Date.parse(text)
  if (/^\d{4}-/.test(text) && iso) return iso
  const [, d, m, y, h, min, late] = text.match(/(\d{1,2})(?:\/| (?:de )?)(\d{1,2}|[a-z]{3,})\.?(?:\/| (?:de )?)(\d{2,4})\D+?(\d{1,2}):(\d{2})(?::\d{2})?\s*(p)?/i) ?? []
  const month = /^\d/.test(m ?? '') ? Number(m) - 1 : MONTHS.indexOf(m?.slice(0, 3).toLowerCase())
  return d && month >= 0 ? new Date(Number(y) + (y.length < 3 ? 2000 : 0), month, Number(d), (Number(h) % (late ? 12 : 24)) + (late ? 12 : 0), Number(min)).getTime() : NaN
}

/** The workouts in the text of the shortcut, oldest first, or null when it is some other text. */
export function readWatch(text: string): Found[] | null {
  const [title, ...lines] = text.trim().split(/\r?\n/)
  if (title.trim() !== TITLE) return null
  const all = lines.flatMap((line) => {
    const [from, to, type = '', kcal, km] = line.split(';').map((part) => part.trim())
    const [start, end] = [moment(from), moment(to)]
    return start && end > start ? [{ start, end, type, kcal: energy(kcal), km: distance(km) }] : []
  })
  all.sort((a, b) => a.start - b.start)
  // Two apps may save the same workout. The one that says more stays.
  const says = (f: Found) => Number(Boolean(f.kcal)) + Number(Boolean(f.km))
  return all.filter((f, n) => !all.some((o, m) => m !== n && exerciseOf(o.type) === exerciseOf(f.type) && f.start < o.end && o.start < f.end && (says(o) > says(f) || (says(o) === says(f) && m < n))))
}

export interface Match {
  found: Found
  /** `new`: a workout is added. `join`: it completes one. */
  kind: 'new' | 'join' | 'known' | 'other'
  /** The workout after the change. */
  session?: Session
}

const minutes = ({ start, end }: WatchLog) => Math.max(1, Math.round((end - start) / 60_000))
/** The cardio at the end of a workout with weights starts a moment later. */
const NEAR = 20 * 60_000
const near = (a: { start: number; end: number }, b: { start: number; end: number }) => a.start < b.end + NEAR && b.start < a.end + NEAR

/** Puts every workout of the watch where it belongs. Nothing is saved. */
export function match(all: Found[], sessions: Session[]): { list: Match[]; sessions: Session[] } {
  const next = structuredClone(sessions)
  const place = (found: Found): Match => {
    const ex = exerciseOf(found.type)
    if (ex === undefined) return { found, kind: 'other' }
    if (next.some((s) => s.watch?.some((w) => w.start === found.start))) return { found, kind: 'known' }
    const { type: _type, ...log } = found
    const own = next.filter((s) => localDay(s.start) === localDay(found.start))
    const weights = own.filter((s) => !onlyCardio(s))
    const join = (s: Session) => {
      s.watch = [...(s.watch ?? []), log]
      // The watch knows when it was. A workout written down later has only a guess.
      s.start = Math.min(...s.watch.map((w) => w.start))
      s.end = Math.max(...s.watch.map((w) => w.end))
      return { found, kind: 'join' as const, session: s }
    }
    const add = (name: string, items: Session['items']): Match => {
      const session: Session = { id: `reloj-${found.start.toString(36)}`, dayId: FREE.id, dayName: name, color: 0, start: found.start, end: found.end, items, watch: [log] }
      next.push(session)
      return { found, kind: 'new', session }
    }
    if (!ex) {
      const s = weights.find((s) => near(s, found)) ?? weights.find((s) => !s.watch)
      // The watch does not know the exercises. They can be added later.
      return s ? join(s) : add('Pesas', [])
    }
    const inside = weights.find((s) => near(s, found) && s.items.some((i) => i.plan.unit === 'min'))
    if (inside) return join(inside)
    const same = own.find((s) => onlyCardio(s) && !s.watch && s.items.length === 1 && exerciseOf(s.items[0].plan.ex) === ex)
    if (same) {
      same.items[0].sets = [{ kg: 0, n: minutes(found) }]
      return join(same)
    }
    return add(FREE.name, [{ plan: structuredClone(known(ex)), sets: [{ kg: 0, n: minutes(found) }] }])
  }
  // Weights first: then it is clear which cardio was part of the same visit to the gym.
  const list = [...all].sort((a, b) => Number(Boolean(exerciseOf(a.type))) - Number(Boolean(exerciseOf(b.type)))).map(place)
  return { list: list.sort((a, b) => b.found.start - a.found.start), sessions: next.sort((a, b) => a.start - b.start) }
}

/** What the watch measured in a workout, all together. */
export function measured({ watch = [] }: Session) {
  const sum = (key: 'kcal' | 'km') => watch.reduce((n, w) => n + (w[key] ?? 0), 0)
  return { kcal: sum('kcal'), km: Math.round(sum('km') * 100) / 100 }
}
