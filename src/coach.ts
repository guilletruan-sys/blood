import { exercise, MUSCLES, nearBack, share } from './catalog'
import { unitOf } from './plan'
import type { Back, BodyEntry, Day, PlanItem, Session, SetLog } from './model'

export const DAY = 86_400_000

/** Estimated one-rep maximum (Epley). It compares sets with different weights and reps. */
export const e1rm = ({ kg, n }: SetLog) => (n > 0 ? kg * (1 + n / 30) : 0)

export const num = (n: number, digits = 1) => n.toLocaleString('es-ES', { maximumFractionDigits: digits })

export const localDay = (time: number) => {
  const d = new Date(time)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function monday(time: number) {
  const d = new Date(time)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.getTime()
}

/** The days that take turns. */
export const core = (days: Day[]) => days.filter((d) => !d.extra)

/** The day after the last one trained, whatever the day of the week. Extra days and free workouts do not move the turn. */
export function nextDay(all: Day[], sessions: Session[]): Day | undefined {
  const days = core(all)
  for (let i = sessions.length - 1; i >= 0; i--) {
    const at = days.findIndex((d) => d.id === sessions[i].dayId)
    if (at >= 0) return days[(at + 1) % days.length]
  }
  return days[0]
}

/** The routine of this week is done, so anything else is extra. */
export function weekDone(days: Day[], sessions: Session[], now: number) {
  const ids = new Set(core(days).map((d) => d.id))
  return ids.size > 0 && sessions.filter((s) => s.start >= monday(now) && ids.has(s.dayId)).length >= ids.size
}

/** A walk, or other cardio alone. It is told in minutes, and does not stand for the workout of the day. */
export const onlyCardio = ({ items }: Session) => items.length > 0 && items.every((i) => i.plan.unit === 'min')

/** Minutes of a workout. Cardio alone is often written down afterwards, so there the clock says nothing. */
export const lasted = (s: Session) =>
  Math.max(1, onlyCardio(s) ? s.items.flatMap((i) => i.sets).reduce((sum, { n }) => sum + n, 0) : Math.round((s.end - s.start) / 60_000))

/** What was done, in short: 24 series, or 50 min. */
export function amount(s: Session) {
  const sets = s.items.reduce((sum, i) => sum + i.sets.length, 0)
  return onlyCardio(s) || !sets ? `${lasted(s)} min` : `${sets} ${sets === 1 ? 'serie' : 'series'}`
}

/** How the back was after the last workout with weights. A walk after it, or a workout of the watch, says nothing new. */
export const backAfter = (sessions: Session[]) => sessions.findLast((s) => s.back !== undefined || (s.items.length > 0 && !onlyCardio(s)))?.back

/** Sets of an exercise in every session that has it, oldest first. */
export const history = (sessions: Session[], ex: string) =>
  sessions.flatMap((s) => {
    const sets = s.items.filter((i) => i.plan.ex === ex).flatMap((i) => i.sets)
    return sets.length ? [{ session: s, sets }] : []
  })

export const lastSets = (sessions: Session[], ex: string): SetLog[] | null => history(sessions, ex).at(-1)?.sets ?? null

export interface Advice {
  kg: number
  /** Goal for each set. */
  goal: number[]
  tone: 'new' | 'up' | 'same' | 'down' | 'care'
  text: string
}

const round = (kg: number, step: number) => Math.round(kg / step) * step

/**
 * Double progression: first more reps with the same weight, and more weight when every set reaches the top of the range.
 */
export function advise(plan: PlanItem, last: SetLog[] | null, back?: Back): Advice {
  const goals = (f: (i: number) => number) => Array.from({ length: plan.sets }, (_, i) => f(i))
  if (!last?.length) {
    const text =
      plan.unit !== 'reps' || !plan.step
        ? 'Primera vez: empieza por lo bajo y con buena técnica.'
        : 'Primera vez: que te sobren 2 repeticiones.'
    return { kg: 0, goal: goals(() => plan.min), tone: 'new', text }
  }
  const best = last.reduce((a, b) => (e1rm(b) > e1rm(a) || (!a.kg && b.n > a.n) ? b : a))
  const kg = best.kg
  const full = last.length >= plan.sets && last.every((s) => s.n >= plan.max && s.kg >= kg)
  const jump = plan.unit === 'reps' ? 1 : plan.unit === 'seg' ? 5 : 1
  const more = goals((i) => Math.max(plan.min, Math.min(plan.max, (last[i] ?? last[last.length - 1]).n + jump)))

  if (plan.unit !== 'reps' || !plan.step || !kg) {
    if (!full) return { kg, goal: more, tone: 'same', text: 'Intenta mejorar un poco lo de la última vez.' }
    const text = plan.ex === 'outdoor-walk' ? 'Ya llegas al máximo: busca un recorrido con cuestas.' : plan.unit === 'min' ? 'Ya llegas al máximo: sube un punto la inclinación.' : 'Ya llegas al máximo: añade peso o cambia a una variante más difícil.'
    return { kg, goal: goals(() => plan.max), tone: 'up', text }
  }
  if (full) {
    const e = exercise(plan.ex)
    if (back === 2 && e && nearBack(e)) {
      return { kg, goal: goals(() => plan.max), tone: 'care', text: `Repite ${num(kg, 2)} kg: la última sesión acabaste con dolor de espalda.` }
    }
    const next = kg + plan.step
    return { kg: next, goal: goals(() => plan.min), tone: 'up', text: `Sube a ${num(next, 2)} kg: la última vez lo completaste todo.` }
  }
  if (last.every((s) => s.n < plan.min)) {
    const next = Math.max(0, Math.min(kg - plan.step, round(kg * 0.9, plan.step)))
    return { kg: next, goal: goals(() => plan.min), tone: 'down', text: `Baja a ${num(next, 2)} kg: no llegaste a ${plan.min} repeticiones.` }
  }
  return { kg, goal: more, tone: 'same', text: 'Mismo peso. Busca una repetición más.' }
}

/** Seconds a day takes, with 40 s per set and a minute to change place. */
export function estimate(day: Day) {
  return day.items.reduce((sum, i) => {
    if (i.unit === 'min') return sum + i.sets * i.min * 60 + 60
    const work = i.unit === 'seg' ? i.max : 40
    return sum + i.sets * (work * (i.side ? 2 : 1) + i.rest) + 60
  }, 0)
}

export type Metric = 'kg' | 'n'

/** Best set of each session: estimated maximum with weight, or reps, seconds or minutes without it. */
export function curve(sessions: Session[], ex: string): { metric: Metric; points: { t: number; v: number; set: SetLog }[] } {
  const all = history(sessions, ex)
  const metric: Metric = all.some((h) => h.sets.some((s) => s.kg > 0)) ? 'kg' : 'n'
  const value = metric === 'kg' ? e1rm : (s: SetLog) => s.n
  const points = all.flatMap(({ session, sets }) => {
    const set = sets.reduce((a, b) => (value(b) > value(a) ? b : a))
    return value(set) > 0 ? [{ t: session.start, v: value(set), set }] : []
  })
  return { metric, points }
}

/** Exercises of a session that beat everything before it. */
export function records(before: Session[], session: Session) {
  return [...new Set(session.items.map((i) => i.plan.ex))].flatMap((ex) => {
    if (session.items.some((i) => i.plan.ex === ex && i.plan.unit === 'min')) return []
    const now = curve([...before, session], ex)
    const own = now.points.at(-1)
    const old = now.points.slice(0, -1)
    if (!own || own.t !== session.start || !old.length) return []
    return own.v > Math.max(...old.map((p) => p.v)) + 1e-9 ? [{ ex, set: own.set }] : []
  })
}

export const MAIN = ['Chest', 'Lats', 'Upper Back', 'Side Delts', 'Rear Delts', 'Biceps', 'Triceps', 'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Core']

/** Sets per muscle. A muscle that helps counts for half a set. */
function count(list: { plan: PlanItem; n: number }[], names = MAIN) {
  const total = new Map(names.map((m) => [m, 0]))
  for (const { plan, n } of list) {
    const e = plan.unit === 'min' ? undefined : exercise(plan.ex)
    if (!e) continue
    for (const m of names) {
      const part = share(e, m)
      total.set(m, total.get(m)! + n * (part >= 0.8 ? 1 : part >= 0.5 ? 0.5 : 0))
    }
  }
  return total
}

const done = (sessions: Session[]) => sessions.flatMap((s) => s.items.map((i) => ({ plan: i.plan, n: i.sets.length })))
const planned = (days: Day[]) => days.flatMap((d) => d.items.map((plan) => ({ plan, n: plan.sets })))

/** How much every muscle works, from 0 to 1, for the picture of the body. 1 is the muscle that works most. */
export function effort(from: { days: Day[] } | { sessions: Session[] }): Record<string, number> {
  const total = count('days' in from ? planned(from.days) : done(from.sessions), Object.keys(MUSCLES))
  const most = Math.max(1, ...total.values())
  return Object.fromEntries([...total].map(([m, n]) => [m, n / most]))
}

/** Part of the routine done per muscle since a moment, from 0 to 1. */
export function covered(sessions: Session[], days: Day[], since: number): Record<string, number> {
  const names = Object.keys(MUSCLES)
  const goal = count(planned(core(days)), names)
  const now = count(done(sessions.filter((s) => s.start >= since)), names)
  return Object.fromEntries(names.map((m) => [m, now.get(m)! / Math.max(1, goal.get(m)!)]).map(([m, v]) => [m, Math.min(1, v as number)]))
}

/** Exercises in the order they are missed: first those for the muscles with least work in the last week. Cardio goes last. */
export function byNeed(ids: string[], sessions: Session[], days: Day[], now: number) {
  const have = covered(sessions, days, now - 7 * DAY)
  const need = (id: string) => {
    const e = exercise(id)
    if (!e || unitOf(id) === 'min') return -1
    const weight = e.muscles.reduce((sum, m) => sum + m.share ** 2, 0)
    return e.muscles.reduce((sum, m) => sum + m.share ** 2 * (1 - (have[m.name] ?? 0)), 0) / weight
  }
  return ids.map((id) => [need(id), id] as const).sort((a, b) => b[0] - a[0]).map(([, id]) => id)
}

/** Sets done per muscle since a moment. */
export const muscleSets = (sessions: Session[], since: number) =>
  count(done(sessions.filter((s) => s.start >= since)))

/** Sets per muscle in one round of the routine. */
export const plannedSets = (days: Day[]) => count(planned(core(days)))

/** Change between the first and the last value in the last weeks. Null without two values a week apart. */
export function change(entries: BodyEntry[], key: 'kg' | 'cm', now: number, days = 28) {
  const from = localDay(now - days * DAY)
  const list = entries.filter((e) => e.d >= from && e[key] !== undefined)
  const [a, b] = [list[0], list.at(-1)]
  if (!a || !b || Date.parse(b.d) - Date.parse(a.d) < 6 * DAY) return null
  return b[key]! - a[key]!
}

/** Mean change of the estimated maximum over the exercises trained at least twice in the last weeks, as a part of 1. */
export function strength(sessions: Session[], now: number, days = 28) {
  const recent = sessions.filter((s) => s.start >= now - days * DAY)
  const ids = [...new Set(recent.flatMap((s) => s.items.map((i) => i.plan.ex)))]
  const changes = ids.flatMap((ex) => {
    const { metric, points } = curve(recent, ex)
    return metric === 'kg' && points.length >= 2 ? [points.at(-1)!.v / points[0].v - 1] : []
  })
  return changes.length ? changes.reduce((a, b) => a + b, 0) / changes.length : null
}
