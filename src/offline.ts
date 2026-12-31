import { DATA, exercise, WALK } from './catalog'
import layers from './data/cuerpo.json'
import type { Day } from './model'
import { readClip, type Sex } from './player/asset'
import { similar } from './similar'

/** The exercises of a routine, and the body, as one text. It changes when something new has to be saved. */
export const wanted = (days: Day[], sex: Sex) => [sex, ...new Set(days.flatMap((d) => d.items.map((i) => i.ex)))].sort().join(' ')

export const canSave = () => 'serviceWorker' in navigator && navigator.serviceWorker.controller !== null

/** Asks for every file the exercises need. The service worker keeps what passes through it. */
export async function saveOffline(days: Day[], sex: Sex, careBack: boolean, progress: (part: number) => void) {
  const ids = [...new Set([...days.flatMap((d) => d.items.map((i) => i.ex)), WALK])].filter(exercise)
  const seen = new Set<string>()
  const get = async (path: string) => {
    if (seen.has(path)) return null
    seen.add(path)
    const response = await fetch(`${DATA}/${path}`)
    if (!response.ok) throw new Error(`${response.status}: ${path}`)
    return response.arrayBuffer()
  }
  await get(`skins/${sex}.jpg`)
  // Pictures: those of the routine, those that can stand in for them, and the whole muscle map.
  const seenToo = [WALK, ...days.flatMap((d) => d.items.flatMap((i) => [i.ex, ...similar(i.ex, i.alts, careBack).map((e) => e.id)]))]
  const base = import.meta.env.BASE_URL
  const pictures = [...[...new Set(seenToo)].filter(exercise).map((id) => `minis/${sex}/${id}`), `cuerpo/${sex}-front`, `cuerpo/${sex}-back`, ...layers.filter((l) => l.startsWith(`${sex}-`)).map((l) => `cuerpo/${l}`)]
  await Promise.all(pictures.map((name) => fetch(`${base}${name}.webp`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(name))))))
  let done = 0
  const queue = [...ids]
  const work = async () => {
    for (let id = queue.pop(); id; id = queue.pop()) {
      const bytes = await get(`clips/${id}-${sex}.bin`)
      const { rig, prop, stationary, pieces = [], rigid = [] } = readClip(bytes!).header
      const gear = [prop, stationary, ...pieces.map(([name]) => name), ...rigid].filter((n): n is string => Boolean(n))
      for (const path of [`rigs/${rig}`, ...gear.map((n) => `equipment/${n}`)]) {
        await get(`${path}.json`)
        await get(`${path}.bin`)
      }
      progress(++done / ids.length)
    }
  }
  await Promise.all([work(), work(), work(), work()])
}
