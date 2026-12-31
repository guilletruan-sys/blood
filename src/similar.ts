import { type Exercise, exercise, exercises, loadsBack, share } from './catalog'
import { planFor } from './plan'

// Movements that can stand in when there are few of the same kind.
const NEAR: Record<string, string[]> = {
  prensa: ['sentadilla'],
  sentadilla: ['prensa', 'zancada'],
  zancada: ['prensa', 'sentadilla'],
  'extension-pierna': ['prensa', 'sentadilla'],
  'curl-pierna': ['bisagra'],
  bisagra: ['curl-pierna', 'gluteo'],
  lumbar: ['bisagra'],
  gluteo: ['patada-gluteo', 'bisagra'],
  'patada-gluteo': ['gluteo'],
  abductor: ['patada-gluteo'],
  aductor: ['zancada'],
  press: ['press-inclinado', 'fondos'],
  'press-inclinado': ['press'],
  fondos: ['press', 'triceps'],
  apertura: ['press'],
  'press-hombro': ['press-inclinado'],
  frontal: ['press-hombro'],
  lateral: ['remo-menton'],
  'remo-menton': ['lateral', 'trapecio'],
  posterior: ['remo'],
  rotadores: ['posterior'],
  trapecio: ['remo-menton', 'paseo'],
  paseo: ['trapecio'],
  jalon: ['pullover', 'remo'],
  pullover: ['jalon'],
  remo: ['jalon'],
  triceps: ['fondos'],
  antebrazo: ['curl'],
  plancha: ['abdomen', 'rotacion-tronco'],
  abdomen: ['piernas-colgado', 'plancha'],
  'piernas-colgado': ['abdomen'],
  'plancha-lateral': ['rotacion-tronco', 'plancha'],
  'rotacion-tronco': ['plancha-lateral', 'plancha'],
  cardio: ['natacion', 'sprint'],
  natacion: ['cardio'],
  sprint: ['cardio'],
  salto: ['olimpico'],
  olimpico: ['salto'],
  levantada: ['plancha-lateral'],
}

const UNLOADED = new Set(['nada', 'trx', 'goma', 'fija', 'paralelas', 'banco', 'accesorio'])
/** The weight moves on a fixed path or on a cable, which is easier on the back. */
const GUIDED = new Set(['maquina', 'multipower', 'polea'])
/** Versions with a special purpose. They are offered after the usual ones. */
const ODD = /isometric|hold|plyometric|eccentric|tempo|test|speed|banded|deficit|warmup|cooldown/

const MOST = 16
const ENOUGH = 10

/**
 * Exercises that can stand in for another. First the chosen ones, then the same kind of movement,
 * the closest muscles first and with different equipment mixed, because a machine is often taken.
 */
export function similar(id: string, chosen: string[] = [], careBack = true): Exercise[] {
  const base = exercise(id)
  if (!base) return []
  const plan = planFor(id)
  const names = [...new Set(exercises().flatMap((e) => e.muscles.map((m) => m.name)))]
  const far = (e: Exercise) => {
    const other = planFor(e.id)
    let sum = names.reduce((n, m) => n + (share(e, m) - share(base, m)) ** 2, 0)
    // For cardio it does not matter whether there is a machine.
    if (plan.unit !== 'min' && UNLOADED.has(e.gear) !== UNLOADED.has(base.gear)) sum += UNLOADED.has(e.gear) ? 1.1 : 0.25
    if (plan.unit !== 'min' && GUIDED.has(base.gear) && !GUIDED.has(e.gear)) sum += 0.2
    if (other.unit !== plan.unit) sum += 0.5
    if (Boolean(other.side) !== Boolean(plan.side)) sum += 0.15
    if (ODD.test(e.id) && !ODD.test(id)) sum += 0.4
    if (careBack && loadsBack(e)) sum += loadsBack(base) ? 1 : 2
    return sum
  }
  const list = chosen.flatMap((c) => exercise(c) ?? []).filter((e) => e.id !== id)
  const add = (kinds: string[], most: number) => {
    const rest = exercises()
      .filter((e) => kinds.includes(e.kind) && e.id !== id && !list.includes(e))
      .map((e) => ({ e, d: far(e) }))
    while (rest.length && list.length < most) {
      const cost = ({ e, d }: { e: Exercise; d: number }) => d + 0.12 * Math.min(2, list.filter((l) => l.gear === e.gear).length)
      const best = rest.reduce((a, b) => (cost(b) < cost(a) ? b : a))
      rest.splice(rest.indexOf(best), 1)
      list.push(best.e)
    }
  }
  add([base.kind], MOST)
  add(NEAR[base.kind] ?? [], ENOUGH)
  return list
}
