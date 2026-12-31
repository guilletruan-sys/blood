import './setup'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { amount, lasted, lastSets, localDay, nextDay, onlyCardio } from '../src/coach'
import type { Session } from '../src/model'
import { backup, isNew, openDraft, parseBackup, removeSession, saveDraft, startOn, state, unsaved, update } from '../src/store'

const at = (text: string) => new Date(text).getTime()
const press = 'machine-leg-press'
const workout = (id: string, start: number, dayId: string, kg: number, reps = 10): Session => {
  const day = state.days.find((d) => d.id === dayId)!
  return { id, dayId, dayName: day.name, color: 0, start, end: start + 3_600_000, items: day.items.map((plan) => ({ plan: structuredClone(plan), sets: Array.from({ length: plan.sets }, () => ({ kg, n: reps })) })) }
}
const [A, B, C] = state.days.map((d) => d.id)

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(at('2027-01-15T18:30'))
  update('draft', () => null)
  update('sessions', () => [workout('one', at('2027-01-04T19:00'), A, 80), workout('two', at('2027-01-13T19:00'), C, 50)])
})

describe('a past workout', () => {
  it('starts with what its day asked for, and is not in the history until it is saved', () => {
    expect(openDraft(`nuevo/${A}/2027-01-11`)).toBe(true)
    const { session } = state.draft!
    expect(localDay(session.start)).toBe('2027-01-11')
    expect(session.items).toHaveLength(state.days[0].items.length)
    expect(session.items[0]).toMatchObject({ plan: { ex: press }, sets: [{ kg: 80, n: 11 }, { kg: 80, n: 11 }, { kg: 80, n: 11 }] })
    expect(state.sessions).toHaveLength(2)
    saveDraft()
    expect(state.sessions.map((s) => localDay(s.start))).toEqual(['2027-01-04', '2027-01-11', '2027-01-13'])
    expect(state.draft).toBeNull()
  })
  it('does not know what came later, but takes its weights when there is nothing before', () => {
    openDraft(`nuevo/${A}/2026-12-20`)
    expect(state.draft!.session.items[0].sets).toEqual([{ kg: 80, n: 10 }, { kg: 80, n: 10 }, { kg: 80, n: 10 }])
  })
  it('moves the turn only when it is the last one', () => {
    openDraft(`nuevo/${B}/2027-01-06`)
    saveDraft()
    expect(nextDay(state.days, state.sessions)?.id).toBe(A)
    openDraft(`nuevo/${A}/2027-01-14`)
    saveDraft()
    expect(nextDay(state.days, state.sessions)?.id).toBe(B)
  })
  it('is never in the future nor at the same time as another', () => {
    expect(startOn('2027-01-15', 60)).toBe(at('2027-01-15T12:00'))
    vi.setSystemTime(at('2027-01-15T09:00'))
    expect(startOn('2027-01-15', 60)).toBe(at('2027-01-15T08:00'))
    update('sessions', () => [workout('x', at('2027-01-10T12:00'), A, 80)])
    expect(startOn('2027-01-10', 60)).toBe(at('2027-01-10T12:01'))
    openDraft(`nuevo/${A}/2031-01-01`)
    expect(localDay(state.draft!.session.start)).toBe('2027-01-15')
  })
  it('leaves out what was not done', () => {
    openDraft(`nuevo/${A}/2027-01-11`)
    update('draft', (d) => {
      d!.session.items[0].sets = []
      d!.session.items[1].sets[2].n = 0
    })
    saveDraft()
    const saved = state.sessions[1]
    expect(saved.items.some((i) => i.plan.ex === press)).toBe(false)
    expect(saved.items[0].sets).toHaveLength(2)
  })
  it('accepts a free workout and a day that is gone', () => {
    for (const day of ['libre', 'borrado']) {
      openDraft(`nuevo/${day}/2027-01-11`)
      expect(state.draft!.session).toMatchObject({ dayId: 'libre', items: [] })
    }
  })
})

describe('a saved workout', () => {
  it('changes only when it is saved', () => {
    openDraft('one')
    expect(unsaved()).toBe(false)
    update('draft', (d) => void (d!.session.items[0].sets[0].kg = 90))
    expect(unsaved()).toBe(true)
    expect(state.sessions[0].items[0].sets[0].kg).toBe(80)
    saveDraft()
    expect(state.sessions).toHaveLength(2)
    expect(lastSets(state.sessions, press)?.[0].kg).toBe(90)
  })
  it('is sorted again when its date changes', () => {
    openDraft('one')
    update('draft', (d) => void (d!.session.start = at('2027-01-14T19:00')))
    saveDraft()
    expect(state.sessions.map((s) => s.id)).toEqual(['two', 'one'])
  })
  it('takes its draft with it when it is deleted', () => {
    openDraft('one')
    removeSession('one')
    expect(state.draft).toBeNull()
    expect(openDraft('one')).toBe(false)
  })
  it('is not confused with a new one', () => expect([isNew('one'), isNew('nuevo/a/2027-01-11')]).toEqual([false, true]))
})

describe('a walk', () => {
  const walk = (...minutes: number[]): Session => {
    const start = at('2027-01-15T09:00')
    return { id: 'walk', dayId: 'libre', dayName: 'Libre', color: 0, start, end: start + 60_000, items: [{ plan: { ex: 'outdoor-walk', sets: 1, min: 30, max: 60, unit: 'min', rest: 0, step: 0 }, sets: minutes.map((n) => ({ kg: 0, n })) }] }
  }
  it('lasts what was walked, not what it took to write it down', () => {
    expect([onlyCardio(walk(50)), lasted(walk(50)), amount(walk(50)), amount(walk(20, 25))]).toEqual([true, 50, '50 min', '45 min'])
  })
  it('is one more exercise in a workout with weights', () => {
    const [one] = state.sessions
    const both = { ...one, items: [one.items[0], ...walk(20).items] }
    expect([onlyCardio(both), lasted(both), amount(both)]).toEqual([false, 60, `${one.items[0].sets.length + 1} series`])
  })
})

it('leaves drafts out of the backup', () => {
  openDraft('one')
  expect(JSON.parse(backup()).draft).toBeNull()
  expect(parseBackup(backup()).draft).toBeNull()
})
