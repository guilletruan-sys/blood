import './setup'
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { amount, backAfter, onlyCardio } from '../src/coach'
import type { Session } from '../src/model'
import { openDraft, removeSession, saveDraft, state, update } from '../src/store'
import { match, measured, readWatch } from '../src/watch'

const text = (...lines: string[]) => ['blood-reloj', ...lines].join('\n')
const walk = '2027-01-12T09:00:00+01:00;2027-01-12T09:50:00+01:00;Walking;212,4170;4.246,215 m'
const lift = '2027-01-13T19:02:00+01:00;2027-01-13T20:04:00+01:00;Traditional Strength Training;398,2;'
const at = (time: string) => Date.parse(time)
const gym = (start: number, end: number): Session => {
  const day = state.days[0]
  return { id: 'gym', dayId: day.id, dayName: day.name, color: 0, start, end, items: day.items.map((plan) => ({ plan, sets: [{ kg: 50, n: 10 }] })) }
}
const kinds = (lines: string[], sessions: Session[]) => match(readWatch(text(...lines))!, sessions).list.map((m) => m.kind)

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(at('2027-01-20T10:00:00+01:00'))
  update('sessions', () => [])
})

it('has the signed shortcut to download', () => {
  expect(readFileSync('public/Reloj a Blood.shortcut').subarray(0, 4).toString()).toBe('AEA1')
})

describe('the text of the shortcut', () => {
  it('is read with the numbers in Spanish and in English', () => {
    const start = at('2027-01-12T09:00:00+01:00')
    expect(readWatch(text(walk))).toEqual([{ start, end: start + 3_000_000, type: 'Walking', kcal: 212, km: 4.25 }])
    for (const [kcal, km] of [['212.417', '4,246.215 m'], ['212,4 kcal', '4,25 km'], ['889 kJ', '2.64 mi'], ['212,4', '4246']])
      expect(readWatch(text(`2027-01-12T09:00:00Z;2027-01-12T09:50:00Z;Walking;${kcal};${km}`))![0].km, km).toBe(4.25)
  })
  it('is read with the dates of the iPhone too', () => {
    const start = new Date(2027, 0, 12, 9, 5).getTime()
    for (const [from, to] of [['12 ene 2027, 9:05', '12 ene 2027, 9:55'], ['12/1/27, 9:05', '12/1/27, 9:55'], ['12 de enero de 2027, 9:05:00', '12 de enero de 2027, 9:55:00'], ['12/01/2027 9:05 a. m.', '12/01/2027 9:55 a. m.']])
      expect(readWatch(text(`${from};${to};Walking;;`))![0], from).toMatchObject({ start, end: start + 3_000_000 })
    expect(readWatch(text('12 ene 2027, 7:05 p. m.;12 ene 2027, 7:55 p. m.;Walking;;'))![0].start).toBe(new Date(2027, 0, 12, 19, 5).getTime())
  })
  it('may have blanks, and lines that say nothing are left out', () => {
    const [one, ...more] = readWatch(`${text(lift, '', 'nada', ';;;;')}\r\n`)!
    expect(one).toMatchObject({ kcal: 398, km: undefined })
    expect(more).toEqual([])
  })
  it('is not any other text', () => {
    for (const other of ['', 'hola', walk, '{"app":"gimnasio"}']) expect(readWatch(other)).toBeNull()
  })
  it('has once a workout saved by two apps', () => {
    const copy = '2027-01-12T09:01:00+01:00;2027-01-12T09:49:00+01:00;Walking;;'
    expect(readWatch(text(copy, walk))).toHaveLength(1)
    expect(readWatch(text(walk, walk))).toHaveLength(1)
    expect(readWatch(text(copy, walk))![0].kcal).toBe(212)
  })
})

describe('the workouts of the watch', () => {
  it('add a walk, once', () => {
    const { list, sessions } = match(readWatch(text(walk))!, [])
    expect(list.map((m) => m.kind)).toEqual(['new'])
    expect([sessions[0].items[0].plan.ex, amount(sessions[0]), onlyCardio(sessions[0]), measured(sessions[0])]).toEqual(['outdoor-walk', '50 min', true, { kcal: 212, km: 4.25 }])
    expect(kinds([walk], sessions)).toEqual(['known'])
  })
  it('complete a walk that was written down', () => {
    const [mine] = match(readWatch(text(walk))!, []).sessions
    const written = { ...mine, id: 'mine', start: mine.start + 7_200_000, end: mine.end + 7_200_000, watch: undefined, items: [{ ...mine.items[0], sets: [{ kg: 0, n: 45 }] }] }
    const { list, sessions } = match(readWatch(text(walk))!, [written])
    expect(list[0].kind).toBe('join')
    expect(sessions).toHaveLength(1)
    expect([sessions[0].id, sessions[0].start, amount(sessions[0])]).toEqual(['mine', mine.start, '50 min'])
  })
  it('give the weights of that day their real time, and keep the sets', () => {
    const written = gym(at('2027-01-13T12:00:00+01:00'), at('2027-01-13T13:10:00+01:00'))
    const { list, sessions } = match(readWatch(text(lift))!, [written])
    expect(list[0].kind).toBe('join')
    expect(sessions[0]).toMatchObject({ id: 'gym', start: at('2027-01-13T19:02:00+01:00'), end: at('2027-01-13T20:04:00+01:00'), items: written.items })
    expect(written.start).toBe(at('2027-01-13T12:00:00+01:00'))
  })
  it('take the treadmill after the weights as part of the same workout', () => {
    const mill = '2027-01-13T20:08:00+01:00;2027-01-13T20:25:00+01:00;Walking;95;'
    const { list, sessions } = match(readWatch(text(lift, mill))!, [gym(at('2027-01-13T19:00:00+01:00'), at('2027-01-13T20:30:00+01:00'))])
    expect(list.map((m) => m.kind)).toEqual(['join', 'join'])
    expect(measured(sessions[0]).kcal).toBe(493)
    // A walk at another time of the day is a walk.
    expect(kinds([lift, walk.replaceAll('01-12', '01-13')], [gym(at('2027-01-13T19:00:00+01:00'), at('2027-01-13T20:30:00+01:00'))])).toEqual(['join', 'new'])
  })
  it('keep the weights without inventing their exercises, and leave other types out', () => {
    const { list, sessions } = match(readWatch(text(lift, lift.replace('Traditional Strength Training', 'Yoga').replaceAll('01-13', '01-14')))!, [])
    expect(list.map((m) => m.kind)).toEqual(['other', 'new'])
    expect(sessions).toHaveLength(1)
    expect([sessions[0].dayName, sessions[0].items, amount(sessions[0]), measured(sessions[0]).kcal]).toEqual(['Pesas', [], '62 min', 398])
    expect(kinds([lift], sessions)).toEqual(['known'])
  })
  it('get their exercises when the day is written down later', () => {
    const { sessions } = match(readWatch(text(lift, walk.replaceAll('01-12', '01-13')))!, [])
    update('sessions', () => sessions)
    openDraft(`nuevo/${state.days[1].id}/2027-01-13`)
    saveDraft()
    expect(state.sessions).toHaveLength(2)
    expect(state.sessions[1]).toMatchObject({ dayId: state.days[1].id, start: at('2027-01-13T19:02:00+01:00'), end: at('2027-01-13T20:04:00+01:00'), watch: [{ kcal: 398 }] })
    expect(kinds([lift], state.sessions)).toEqual(['known'])
  })
  it('are not offered marked again after they are deleted', () => {
    update('sessions', () => match(readWatch(text(lift))!, []).sessions)
    removeSession(state.sessions[0].id)
    expect(state.prefs.skipped).toEqual([at('2027-01-13T19:02:00+01:00')])
  })
  it('do not hide that the back hurt after the last weights', () => {
    const sore = { ...gym(at('2027-01-11T19:00:00+01:00'), at('2027-01-11T20:00:00+01:00')), back: 2 as const }
    const { sessions } = match(readWatch(text(walk, lift))!, [sore])
    expect(sessions).toHaveLength(3)
    expect(backAfter(sessions)).toBe(2)
    expect(backAfter([...sessions, gym(at('2027-01-14T19:00:00+01:00'), at('2027-01-14T20:00:00+01:00'))])).toBeUndefined()
  })
  it('are known by their names in both languages', () => {
    for (const [type, ex] of [['Caminar', 'outdoor-walk'], ['Outdoor Run', 'long-run'], ['Ciclismo', 'steady-state-ride'], ['Rowing', 'steady-state-rowing-machine'], ['Stair Climbing', 'stair-climber'], ['Hiking', 'hiking'], ['Elliptical', 'elliptical']])
      expect(match(readWatch(text(walk.replace('Walking', type)))!, []).sessions[0]?.items[0].plan.ex, type).toBe(ex)
    for (const type of ['Functional Strength Training', 'Core Training', 'High Intensity Interval Training', 'Entrenamiento de fuerza']) expect(match(readWatch(text(walk.replace('Walking', type)))!, []).sessions[0]?.dayName, type).toBe('Pesas')
  })
})
