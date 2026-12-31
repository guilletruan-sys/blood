import type { Day, PlanItem, Unit } from './model'

const item = (
  ex: string,
  sets: number,
  [min, max]: [number, number],
  rest: number,
  step: number,
  alts: string[] = [],
  more: { note?: string; side?: boolean; unit?: Unit } = {},
): PlanItem => ({ ex, sets, min, max, rest, step, alts, unit: 'reps', ...more })

const walk = (min = 15, max = 20) =>
  item('incline-treadmill-walk', 1, [min, max], 0, 0, ['outdoor-walk', 'elliptical', 'upright-stationary-bike', 'stair-climber'], {
    unit: 'min',
    note: 'A un ritmo en el que puedas hablar. No te cuelgues de los agarres.',
  })

/** A free workout: it starts empty and the exercises are added on the way. */
export const FREE: Day = { id: 'libre', name: 'Libre', focus: 'Añade ejercicios sobre la marcha', items: [] }

/** An optional fourth day. Only small muscles and cardio, so that the next real day does not suffer. */
export const extraDay = (): Day => ({
  id: 'extra',
  name: 'Día extra',
  focus: 'Hombro, brazos, gemelo y cardio',
  extra: true,
  items: [
    item('machine-lateral-raise', 3, [12, 20], 60, 2.5, ['dumbbell-lateral-raise', 'cable-low-single-arm-lateral-raise']),
    item('cable-seated-rope-face-pull', 3, [12, 20], 60, 2.5, ['cable-crossover-rear-delt-fly', 'reverse-pec-deck']),
    item('machine-preacher-curl', 3, [10, 15], 60, 2.5, ['cable-bar-curl', 'dumbbell-hammer-preacher-curl']),
    item('machine-tricep-extension', 3, [10, 15], 60, 2.5, ['cable-overhead-straight-bar-extensions', 'cable-bar-pushdown']),
    item('machine-seated-calf-raise', 3, [10, 15], 60, 5, ['calf-press', 'dumbbell-single-leg-calf-raise']),
    item('front-plank-on-elbows', 2, [20, 40], 45, 0, ['dead-bug', 'cable-pallof-press'], {
      unit: 'seg',
      note: 'Aprieta glúteos y abdomen. Para si la lumbar se hunde.',
    }),
    walk(20, 30),
  ],
})

/**
 * Three full-body days to gain muscle while losing fat, in a full gym.
 * It leaves out what loads the lower back most: deadlifts from the floor, bar on the back and unsupported rows.
 */
export const defaultDays = (): Day[] => [
  {
    id: 'a',
    name: 'Día A',
    focus: 'Prensa, press banca y remo',
    items: [
      item('machine-leg-press', 3, [8, 12], 150, 5, ['machine-hack-squat', 'belt-squat', 'pendulum-squat-v-squat'], {
        note: 'Baja solo hasta donde la zona lumbar siga pegada al respaldo.',
      }),
      item('barbell-bench-press', 3, [6, 10], 150, 2.5, ['dumbbell-bench-press', 'machine-chest-press', 'smith-machine-bench-press'], {
        note: 'Glúteos en el banco y pies firmes, sin forzar el arco.',
      }),
      item('chest-supported-t-bar-row', 3, [8, 12], 120, 2.5, ['hammer-strength-iso-lateral-row', 'chest-supported-dumbbell-row', 'machine-neutral-row'], {
        note: 'El pecho no se despega del apoyo en ninguna repetición.',
      }),
      item('seated-leg-curl', 3, [10, 15], 90, 2.5, ['seated-single-leg-curl', 'lying-leg-curl']),
      item('dumbbell-lateral-raise', 3, [12, 20], 60, 1, ['machine-lateral-raise', 'cable-low-single-arm-lateral-raise']),
      item('cable-rope-pushdown', 3, [10, 15], 60, 2.5, ['cable-bar-pushdown', 'machine-cable-v-bar-push-downs', 'machine-tricep-extension']),
      item('cable-pallof-press', 2, [10, 12], 45, 2.5, ['pallof-press', 'bird-dog'], {
        side: true,
        note: 'El tronco no gira: ese es el ejercicio.',
      }),
      walk(),
    ],
  },
  {
    id: 'b',
    name: 'Día B',
    focus: 'Hip thrust, jalón y press inclinado',
    items: [
      item('machine-hip-thrust', 3, [8, 12], 120, 5, ['barbell-hip-thrust', 'glute-kickback-machine', 'cable-kickback'], {
        note: 'Acaba apretando el glúteo y con las costillas abajo, sin arquear la lumbar.',
      }),
      item('lat-pulldown', 3, [8, 12], 120, 2.5, ['neutral-grip-lat-pulldown', 'machine-assisted-pull-up', 'pull-ups']),
      item('dumbbell-incline-bench-press', 3, [8, 12], 120, 2, ['incline-machine-chest-press', 'smith-machine-incline-bench-press', 'cable-incline-bench-press']),
      item('machine-leg-extension', 3, [10, 15], 90, 2.5, ['machine-single-leg-extension', 'machine-plate-loaded-leg-extension']),
      item('reverse-pec-deck', 3, [12, 20], 60, 2.5, ['cable-crossover-rear-delt-fly', 'cable-seated-rope-face-pull']),
      item('dumbbell-incline-curl', 3, [10, 15], 60, 1, ['bayesian-curl', 'machine-preacher-curl', 'cable-bar-curl']),
      item('calf-press', 3, [10, 15], 60, 5, ['machine-seated-calf-raise', 'dumbbell-single-leg-calf-raise']),
      item('dead-bug', 2, [8, 12], 45, 0, ['bird-dog', 'front-plank-on-elbows'], {
        side: true,
        note: 'La zona lumbar pegada al suelo todo el rato.',
      }),
      walk(),
    ],
  },
  {
    id: 'c',
    name: 'Día C',
    focus: 'Búlgara, remo y hombro',
    items: [
      item('dumbbell-bulgarian-split-squat', 3, [8, 12], 120, 2, ['machine-45-degree-single-leg-press', 'dumbbell-reverse-lunge', 'machine-leg-press'], {
        side: true,
        note: 'Carga la pierna sin cargar la columna. Empieza por la pierna débil.',
      }),
      item('hammer-strength-iso-lateral-row', 3, [8, 12], 120, 2.5, ['chest-supported-t-bar-row', 'machine-neutral-row', 'cable-single-arm-high-row-bench-supported']),
      item('selectorized-overhead-press-machine', 3, [8, 12], 120, 2.5, ['dumbbell-seated-overhead-press', 'smith-machine-seated-overhead-press'], {
        note: 'Espalda pegada al respaldo. Si se arquea, baja peso.',
      }),
      item('seated-leg-curl', 3, [10, 15], 90, 2.5, ['seated-single-leg-curl', 'lying-leg-curl']),
      item('machine-pec-fly', 3, [10, 15], 90, 2.5, ['cable-pec-fly', 'cable-low-to-high-fly']),
      item('cable-low-single-arm-lateral-raise', 2, [12, 20], 45, 1, ['machine-lateral-raise', 'dumbbell-lateral-raise'], { side: true }),
      item('cable-rope-overhead-tricep-extension', 2, [10, 15], 60, 2.5, ['cable-rope-pushdown', 'cable-overhead-straight-bar-extensions']),
      item('dumbbell-hammer-curl', 2, [10, 15], 60, 1, ['cable-rope-hammer-curl', 'dumbbell-hammer-preacher-curl']),
      item('elbow-side-plank', 2, [20, 40], 45, 0, ['front-plank-on-elbows', 'cable-pallof-press'], { side: true, unit: 'seg' }),
      walk(),
    ],
  },
  extraDay(),
]
