import { exercise } from './catalog'
import type { PlanItem, Unit } from './model'

const CARDIO = /treadmill|outdoor-walk|-run$|^long-run|running|hiking|cycling|bike|steady-state|elliptical|arc-trainer|stair-climber|versaclimber|rowing|ski-erg|jump-rope|swim|shadow-boxing/
const TIMED = /plank|hold|dead-hang|towel-hang|wall-sit|stretch|balance|carry|bear-crawl|battle-ropes|mountain-climber|90-90|test/
const FREE = /bodyweight|push-up|suspension|band|bird-dog|dead-bug$|crunches|sit-up$|plank|bridge$|frog|hydrant|clamshell|nordic|pogo|jump|hop|bound|burpee|knee-raise|leg-raise$|inverted-row|circles|drill|cat-camel|stretch|rotation$|superman|walks|v-up|toes-to-bar|muscle-up/
const SIDES = /single-arm|single-leg|unilateral|bulgarian|split-squat|side-plank|pallof|bird-dog|dead-bug|suitcase|copenhagen|chop|side-bend|kickback$|pistol/
const SMALL = /raise|curl|fly|kickback|extension|skullcrusher|pushdown|push-downs|face-pull|shrug|pec-deck|calf|abduction|adduction|rotation/

export function unitOf(id: string): Unit {
  if (CARDIO.test(id)) return 'min'
  return TIMED.test(id) ? 'seg' : 'reps'
}

/** A sensible plan for any exercise of the library. */
export function planFor(id: string): PlanItem {
  const unit = unitOf(id)
  const side = SIDES.test(id) || undefined
  if (unit === 'min') return { ex: id, sets: 1, ...(id === 'outdoor-walk' ? { min: 30, max: 60 } : { min: 15, max: 20 }), unit, rest: 0, step: 0 }
  if (unit === 'seg') return { ex: id, sets: 2, min: 20, max: 40, unit, rest: 45, step: 0, side }
  const small = SMALL.test(id)
  const step = FREE.test(id) ? 0 : /dumbbell|kettlebell/.test(id) ? (small ? 1 : 2) : /leg-press|hip-thrust|calf-press|hack|squat/.test(id) ? 5 : 2.5
  return { ex: id, sets: 3, min: small ? 10 : 8, max: small ? 15 : 12, unit, rest: small ? 60 : 120, step, side }
}

/** Another exercise in the place of a planned one. It keeps the sets and the rest, and the range when both are counted the same way. */
export function swap(plan: PlanItem, id: string): PlanItem {
  const own = planFor(id)
  const alts = [plan.ex, ...(plan.alts ?? [])].filter((a) => a !== id)
  // Cardio is one long set, so nothing of it fits elsewhere.
  if (own.unit !== plan.unit) return own.unit === 'min' || plan.unit === 'min' ? { ...own, alts } : { ...own, sets: plan.sets, rest: plan.rest, alts }
  return { ...own, sets: plan.sets, min: plan.min, max: plan.max, rest: plan.rest, alts }
}

const UNITS: Record<Unit, string> = { reps: 'reps', seg: 's', min: 'min' }

export function target(plan: PlanItem) {
  const range = plan.min === plan.max ? `${plan.min}` : `${plan.min}–${plan.max}`
  const sets = plan.sets > 1 || plan.unit !== 'min' ? `${plan.sets} × ` : ''
  return `${sets}${range} ${UNITS[plan.unit]}${plan.side ? ' por lado' : ''}`
}

export const main = (id: string) => exercise(id)?.muscles.filter((m) => m.share >= 0.7).map((m) => m.name) ?? []
