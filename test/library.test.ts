import { raw } from './setup'
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { exercise, exercises, find, GEAR, loadsBack, MUSCLES, perHand } from '../src/catalog'
import own from '../src/data/propios.json'
import { planFor, swap, target } from '../src/plan'
import { Asset, readClip } from '../src/player/asset'
import { Skin } from '../src/player/skin'
import { defaultDays } from '../src/routine'
import { similar } from '../src/similar'
import { backup, parseBackup } from '../src/store'
import { ticks } from '../src/ui/charts'

const items = defaultDays().flatMap((d) => d.items)
const ids = (text: string, only = '') => find(text, only).map((e) => e.id)

describe('library', () => {
  it('has a Spanish text for everything', () => {
    expect(exercises()).toHaveLength(raw.length + own.length)
    for (const e of exercises()) {
      expect(e.name, e.id).not.toBe('')
      for (const m of e.muscles) expect(MUSCLES[m.name], m.name).toBeTruthy()
    }
    const english = new Set(raw.flatMap((e: any) => e.mistakes.map((m: any) => m.label)))
    expect(exercises().flatMap((e) => e.mistakes).filter((m) => english.has(m.label))).toEqual([])
  })
  it('finds with and without accents, in both languages', () => {
    expect(ids('jalon')).toContain('lat-pulldown')
    expect(ids('Jalón al pecho')[0]).toBe('lat-pulldown')
    expect(ids('bench press')).toContain('barbell-bench-press')
    expect(ids('remo polea')).toContain('machine-seated-cable-row')
    expect(find('polea pecho').every((e) => e.gear === 'polea' || /polea/i.test(e.name))).toBe(true)
    expect(ids('mancuernas biceps')).toContain('alternating-hammer-curl')
    expect(ids('xyz')).toEqual([])
    expect(ids('', 'Calves').length).toBeGreaterThan(10)
  })
})

describe('own exercises', () => {
  const read = (path: string) => new Uint8Array(readFileSync(path)).buffer
  it('have their animation and their pictures', () => {
    for (const { id } of own) for (const sex of ['male', 'female']) {
      expect(existsSync(`public/data/clips/${id}-${sex}.bin`)).toBe(true)
      expect(existsSync(`public/minis/${sex}/${id}.webp`)).toBe(true)
    }
  })
  it('walk outdoors with a foot on the ground, without a machine, also in the mistakes', () => {
    for (const sex of ['male', 'female']) {
      const clip = readClip(read(`public/data/clips/outdoor-walk-${sex}.bin`))
      const { rig, pieces, rigid, prop, stationary } = clip.header
      expect([pieces, rigid, prop, stationary]).toEqual([undefined, undefined, undefined, undefined])
      const skin = new Skin(clip, new Asset(JSON.parse(readFileSync(`public/data/rigs/${rig}.json`, 'utf8')), read(`public/data/rigs/${rig}.bin`)))
      for (const mode of ['good', 'stride', 'slouch']) for (let f = 0; f < skin.frames; f++) {
        skin.pose(f, { [mode]: 1 })
        let low = 9
        for (let i = 1; i < skin.points.length; i += 3) low = Math.min(low, skin.points[i])
        expect(Math.abs(low), `${sex} ${mode} ${f}`).toBeLessThan(0.02)
      }
    }
  })
  it('are found with the words people use, and stand in for the treadmill', () => {
    for (const text of ['caminar', 'andar', 'pasear', 'aire libre', 'walk']) expect(ids(text), text).toContain('outdoor-walk')
    expect(similar('incline-treadmill-walk').slice(0, 5).map((e) => e.id)).toContain('outdoor-walk')
    expect(similar('outdoor-walk').slice(0, 8).map((e) => e.id)).toContain('incline-treadmill-walk')
    expect(target(planFor('outdoor-walk'))).toBe('30–60 min')
    expect(swap(items.find((i) => i.unit === 'min')!, 'outdoor-walk')).toMatchObject({ unit: 'min', sets: 1, min: 15, max: 20 })
  })
})

describe('routine', () => {
  it('only uses exercises and stand-ins that exist, with their files', () => {
    for (const i of items) {
      for (const id of [i.ex, ...i.alts!]) expect(exercise(id), id).toBeTruthy()
      for (const sex of ['male', 'female']) expect(existsSync(`public/data/clips/${i.ex}-${sex}.bin`)).toBe(true)
    }
  })
  it('keeps the lower back out of it, stand-ins included', () => {
    expect(items.flatMap((i) => [i.ex, ...i.alts!]).filter((id) => loadsBack(exercise(id)!))).toEqual([])
  })
  it('knows which exercises load the lower back', () => {
    for (const id of ['barbell-deadlift', 'barbell-squat', 'barbell-bent-over-row', 'good-mornings', 'barbell-romanian-deadlift', 'front-squat', 'kettlebell-swing']) expect(loadsBack(exercise(id)!), id).toBe(true)
    for (const id of ['machine-leg-press', 'chest-supported-t-bar-row', 'barbell-bench-press', 'bird-dog', 'lat-pulldown', 'barbell-hip-thrust']) expect(loadsBack(exercise(id)!), id).toBe(false)
  })
  it('offers stand-ins for the same muscles', () => {
    const list = similar('machine-leg-press', ['belt-squat'])
    expect(list[0].id).toBe('belt-squat')
    expect(list.map((e) => e.id)).not.toContain('machine-leg-press')
    expect(list.every((e) => !loadsBack(e))).toBe(true)
  })
  it('knows the movement and the equipment of everything', () => {
    for (const e of exercises()) expect(e.kind && GEAR[e.gear], e.id).toBeTruthy()
  })
  it('has stand-ins for every exercise, of the same kind of movement first', () => {
    const kinds = new Map<string, number>()
    for (const e of exercises()) kinds.set(e.kind, (kinds.get(e.kind) ?? 0) + 1)
    for (const e of exercises()) {
      const list = similar(e.id)
      const same = Math.min(kinds.get(e.kind)! - 1, 16)
      expect(list.length, e.id).toBeGreaterThanOrEqual(e.kind === 'tibial' ? 2 : e.kind === 'cuello' ? 3 : 7)
      expect(list.slice(0, same).every((x) => x.kind === e.kind), e.id).toBe(true)
      expect(new Set(list.map((x) => x.id)).size, e.id).toBe(list.length)
      expect(list, e.id).not.toContain(e)
      if (e.kind !== 'movilidad') expect(list.filter((x) => x.kind === 'movilidad'), e.id).toEqual([])
    }
  })
  it('offers the usual changes near the top', () => {
    const top = (id: string) => similar(id).slice(0, 8).map((e) => e.id)
    expect(top('machine-leg-press')).toContain('machine-hack-squat')
    expect(top('barbell-bench-press')).toEqual(expect.arrayContaining(['dumbbell-bench-press', 'machine-chest-press']))
    expect(top('pull-ups')).toContain('lat-pulldown')
    expect(top('incline-treadmill-walk')).toContain('stair-climber')
    expect(top('barbell-squat')).toContain('machine-hack-squat')
  })
  it('mixes the equipment, for when a machine is taken', () => {
    for (const i of items.filter((i) => i.unit === 'reps')) expect(new Set(similar(i.ex, i.alts).slice(0, 8).map((e) => e.gear)).size, i.ex).toBeGreaterThanOrEqual(2)
  })
  it('swaps and keeps the sets', () => {
    const press = items.find((i) => i.ex === 'barbell-bench-press')!
    expect(swap(press, 'dumbbell-bench-press')).toMatchObject({ sets: 3, min: 6, max: 10, step: 2, unit: 'reps' })
    expect(swap(press, 'dumbbell-bench-press').alts).toContain('barbell-bench-press')
    expect(swap({ ...press, sets: 4, rest: 75 }, 'front-plank-on-elbows')).toMatchObject({ unit: 'seg', sets: 4, rest: 75, min: 20 })
    expect(swap(press, 'elliptical')).toMatchObject({ unit: 'min', sets: 1, rest: 0 })
    expect(swap(items.find((i) => i.ex === 'dead-bug')!, 'front-plank-on-elbows')).toMatchObject({ unit: 'seg', sets: 2 })
  })
  it('plans any exercise', () => {
    for (const e of exercises()) {
      const p = planFor(e.id)
      expect(p.sets > 0 && p.min > 0 && p.max >= p.min, e.id).toBe(true)
    }
    expect(planFor('treadmill-run').unit).toBe('min')
    expect(planFor('front-plank-on-elbows').unit).toBe('seg')
    expect(planFor('push-up').step).toBe(0)
    expect(planFor('barbell-row' as string).unit).toBe('reps')
  })
  it('writes targets', () => {
    expect(target(items[0])).toBe('3 × 8–12 reps')
    expect(target(items[7])).toBe('15–20 min')
    expect(target(items.find((i) => i.ex === 'elbow-side-plank')!)).toBe('2 × 20–40 s por lado')
  })
  it('knows which weights are per hand', () => {
    expect(['dumbbell-incline-bench-press', 'dumbbell-bulgarian-split-squat', 'dumbbell-lateral-raise'].every(perHand)).toBe(true)
    expect(['barbell-bench-press', 'dumbbell-goblet-squat', 'dumbbell-single-arm-row', 'machine-leg-press'].some(perHand)).toBe(false)
  })
})

describe('backup', () => {
  it('comes back as it was', () => expect(parseBackup(backup()).days).toEqual(defaultDays()))
  it('refuses other files', () => {
    for (const text of ['{}', '[]', 'null', '{"app":"gimnasio","version":1}', '{"app":"otra","version":1,"days":[],"sessions":[],"body":[]}', 'hola']) expect(() => parseBackup(text), text).toThrow()
  })
})

describe('axis', () => {
  it('holds all values', () => {
    for (const [low, high] of [[80, 80], [78.2, 81.9], [0, 0], [5, 220], [92, 92.5]]) {
      const t = ticks(low, high)
      expect(t[0]).toBeLessThanOrEqual(low)
      expect(t.at(-1)).toBeGreaterThanOrEqual(high)
      expect(t.length).toBeLessThanOrEqual(6)
    }
  })
})
