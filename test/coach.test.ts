import './setup'
import { describe, expect, it } from 'vitest'
import { advise, byNeed, change, core, covered, curve, DAY, estimate, monday, muscleSets, nextDay, plannedSets, records, strength, weekDone } from '../src/coach'
import type { PlanItem, Session, SetLog } from '../src/model'
import { defaultDays } from '../src/routine'

const plan: PlanItem = { ex: 'machine-leg-press', sets: 3, min: 8, max: 12, unit: 'reps', rest: 120, step: 5 }
const sets = (kg: number, ...reps: number[]): SetLog[] => reps.map((n) => ({ kg, n }))
let id = 0
const session = (start: number, dayId: string, ...items: [PlanItem, SetLog[]][]): Session => ({
  id: String(id++), dayId, dayName: dayId, color: 0, start, end: start + 1, items: items.map(([plan, sets]) => ({ plan, sets })),
})

describe('advise', () => {
  it('starts without a weight', () => expect(advise(plan, null)).toMatchObject({ kg: 0, goal: [8, 8, 8], tone: 'new' }))
  it('adds weight when every set reaches the top', () => expect(advise(plan, sets(100, 12, 12, 12))).toMatchObject({ kg: 105, goal: [8, 8, 8], tone: 'up' }))
  it('asks for one more rep before that', () => expect(advise(plan, sets(100, 12, 11, 9))).toMatchObject({ kg: 100, goal: [12, 12, 10], tone: 'same' }))
  it('does not add weight when a set is missing', () => expect(advise(plan, sets(100, 12, 12)).kg).toBe(100))
  it('takes weight off when every set was too short', () => expect(advise(plan, sets(100, 7, 6, 5))).toMatchObject({ kg: 90, goal: [8, 8, 8], tone: 'down' }))
  it('always goes down by a whole step', () => expect(advise({ ...plan, step: 2 }, sets(6, 5, 5, 5)).kg).toBe(4))
  it('never goes below zero', () => expect(advise(plan, sets(5, 3, 3, 3)).kg).toBe(0))
  it('holds the weight after back pain, for the legs only', () => {
    expect(advise(plan, sets(100, 12, 12, 12), 2)).toMatchObject({ kg: 100, tone: 'care' })
    expect(advise(plan, sets(100, 12, 12, 12), 1).tone).toBe('up')
    expect(advise({ ...plan, ex: 'cable-rope-pushdown' }, sets(20, 12, 12, 12), 2).tone).toBe('up')
  })
  it('counts seconds in fives and stops at the top', () => {
    const plank: PlanItem = { ...plan, ex: 'elbow-side-plank', unit: 'seg', min: 20, max: 40, sets: 2, step: 0 }
    expect(advise(plank, sets(0, 30, 38))).toMatchObject({ kg: 0, goal: [35, 40] })
  })
  it('works from the best set when weights are mixed', () => expect(advise(plan, [{ kg: 90, n: 12 }, { kg: 100, n: 10 }, { kg: 100, n: 9 }]).kg).toBe(100))
  it('gives goals for more sets than last time', () => expect(advise({ ...plan, sets: 4 }, sets(100, 10, 9)).goal).toEqual([11, 10, 10, 10]))
})

describe('days', () => {
  const days = defaultDays()
  it('follows the last day trained', () => {
    expect(nextDay(days, [])?.id).toBe('a')
    expect(nextDay(days, [session(1, 'a')])?.id).toBe('b')
    expect(nextDay(days, [session(1, 'c')])?.id).toBe('a')
    expect(nextDay(days, [session(1, 'b'), session(2, 'gone')])?.id).toBe('c')
    expect(nextDay([], [])).toBeUndefined()
  })
  it('keeps the turn after an extra day or a free workout', () => {
    expect(nextDay(days, [session(1, 'a'), session(2, 'extra')])?.id).toBe('b')
    expect(nextDay(days, [session(1, 'a'), session(2, 'libre')])?.id).toBe('b')
    expect(nextDay(days, [session(1, 'extra')])?.id).toBe('a')
    expect(nextDay(days.filter((d) => d.extra), [])).toBeUndefined()
  })
  it('knows when the week is done', () => {
    const now = new Date(2026, 11, 31, 9).getTime()
    const at = (day: number) => new Date(2026, 11, day, 18).getTime()
    expect(weekDone(days, [session(at(28), 'a'), session(at(29), 'b')], now)).toBe(false)
    expect(weekDone(days, [session(at(28), 'a'), session(at(29), 'extra'), session(at(30), 'libre')], now)).toBe(false)
    expect(weekDone(days, [session(at(28), 'a'), session(at(29), 'b'), session(at(30), 'c')], now)).toBe(true)
    expect(weekDone(days, [session(at(27), 'a'), session(at(29), 'b'), session(at(30), 'c')], now)).toBe(false)
    expect(weekDone([], [], now)).toBe(false)
  })
  it('does not ask for more sets because of the extra day', () => expect(plannedSets(days)).toEqual(plannedSets(core(days))))
  it('spares the big muscles on the extra day', () => {
    const day = days.find((d) => d.extra)!
    const total = muscleSets([session(1, 'extra', ...day.items.map((p): [PlanItem, SetLog[]] => [p, sets(10, ...Array(p.sets).fill(10))]))], 0)
    for (const m of ['Chest', 'Lats', 'Quads', 'Hamstrings', 'Glutes']) expect(total.get(m), m).toBe(0)
    expect(estimate(day) / 60).toBeLessThan(65)
  })
  it('puts first what has had least work', () => {
    const now = 100 * DAY
    const ids = ['incline-treadmill-walk', 'barbell-bench-press', 'machine-leg-press', 'lat-pulldown']
    const week = [session(now - DAY, 'libre', [{ ...plan, ex: 'barbell-bench-press' }, sets(60, ...Array(9).fill(8))], [plan, sets(100, 10, 10, 10)])]
    expect(covered(week, days, 0).Chest).toBe(1)
    expect(byNeed(ids, week, days, now)).toEqual(['lat-pulldown', 'machine-leg-press', 'barbell-bench-press', 'incline-treadmill-walk'])
  })
  it('fits in an hour and a quarter', () => {
    for (const d of days) expect(estimate(d) / 60).toBeLessThan(80)
  })
  it('starts the week on Monday', () => {
    expect(new Date(monday(new Date(2026, 11, 31, 9).getTime())).getDate()).toBe(28)
    expect(new Date(monday(new Date(2027, 0, 3, 23).getTime())).getDate()).toBe(28)
    expect(new Date(monday(new Date(2027, 0, 4, 0).getTime())).getDate()).toBe(4)
  })
  it('gives every main muscle enough sets in a week', () => {
    const week = core(days).map((d, i) => session(i + 1, d.id, ...d.items.map((p): [PlanItem, SetLog[]] => [p, sets(10, ...Array(p.sets).fill(10))])))
    const total = muscleSets(week, 0)
    expect(total).toEqual(plannedSets(days))
    expect(total.get('Side Delts')).toBeGreaterThanOrEqual(6)
    for (const m of ['Chest', 'Upper Back', 'Quads', 'Glutes']) expect(total.get(m), m).toBeGreaterThanOrEqual(9)
    for (const [m, n] of total) expect(n, m).toBeGreaterThanOrEqual(m === 'Calves' ? 3 : 4)
  })
})

describe('progress', () => {
  const bench: PlanItem = { ...plan, ex: 'barbell-bench-press' }
  const now = 100 * DAY
  const all = [session(now - 20 * DAY, 'a', [bench, sets(60, 10, 9)]), session(now - 10 * DAY, 'a', [bench, sets(62.5, 10, 8)])]
  it('takes the best set of each session', () => {
    expect(curve(all, bench.ex).metric).toBe('kg')
    expect(curve(all, bench.ex).points.map((p) => p.v)).toEqual([80, 62.5 * (1 + 10 / 30)])
  })
  it('finds records, but not in the first session', () => {
    expect(records([], all[0])).toEqual([])
    expect(records([all[0]], all[1])).toEqual([{ ex: bench.ex, set: { kg: 62.5, n: 10 } }])
    expect(records(all, session(now, 'a', [bench, sets(60, 10)]))).toEqual([])
  })
  it('measures strength', () => expect(strength(all, now)).toBeCloseTo(62.5 / 60 - 1))
  it('measures the body only with a week between', () => {
    const at = Date.parse('2026-12-31')
    expect(change([{ d: '2026-12-10', kg: 80 }, { d: '2026-12-30', kg: 79 }], 'kg', at)).toBe(-1)
    expect(change([{ d: '2026-12-28', kg: 80 }, { d: '2026-12-30', kg: 79 }], 'kg', at)).toBeNull()
    expect(change([{ d: '2026-12-10', kg: 80 }, { d: '2026-12-30', cm: 90 }], 'kg', at)).toBeNull()
  })
})
