import errors from './data/errores.txt?raw'
import groups from './data/grupos.txt?raw'
import names from './data/nombres.txt?raw'
import own from './data/propios.json'

export interface Exercise {
  id: string
  /** Spanish name. */
  name: string
  /** English name and other words, for the search. */
  en: string
  muscles: { name: string; share: number }[]
  mistakes: { id: string; region: string; label: string }[]
  /** Kind of movement, such as `press` or `remo`. */
  kind: string
  /** What it is done with, a key of GEAR. */
  gear: string
}

type Raw = Omit<Exercise, 'en' | 'kind' | 'gear'> & { also?: string }

export const DATA = `${import.meta.env.BASE_URL}data`

const table = (text: string) => new Map(text.trim().split('\n').map((line) => line.split('|') as [string, string]))
const NAMES = table(names)
const ERRORS = table(errors)
const GROUPS = new Map(groups.trim().split('\n').map((line) => line.split('|')).map(([id, kind, gear]) => [id, { kind, gear }]))

export const GEAR: Record<string, string> = {
  maquina: 'Máquina',
  polea: 'Polea',
  mancuernas: 'Mancuernas',
  barra: 'Barra',
  'barra-z': 'Barra Z',
  hexagonal: 'Barra hexagonal',
  multipower: 'Multipower',
  landmine: 'Landmine',
  kettlebell: 'Kettlebell',
  disco: 'Disco',
  fija: 'Barra fija',
  paralelas: 'Paralelas',
  banco: 'Banco',
  trx: 'TRX',
  goma: 'Goma',
  accesorio: 'Accesorio',
  piscina: 'Piscina',
  nada: 'Sin material',
}

export const MUSCLES: Record<string, string> = {
  Chest: 'Pecho',
  Lats: 'Dorsales',
  'Upper Back': 'Espalda alta',
  Traps: 'Trapecio',
  'Front Delts': 'Hombro frontal',
  'Side Delts': 'Hombro lateral',
  'Rear Delts': 'Hombro posterior',
  Biceps: 'Bíceps',
  Triceps: 'Tríceps',
  Forearms: 'Antebrazo',
  Quads: 'Cuádriceps',
  Hamstrings: 'Isquios',
  Glutes: 'Glúteos',
  Adductors: 'Aductores',
  Abductors: 'Abductores',
  Calves: 'Gemelos',
  Tibialis: 'Tibial',
  'Hip Flexors': 'Flexores de cadera',
  Core: 'Abdomen',
  Obliques: 'Oblicuos',
  'Lower Back': 'Lumbar',
  Neck: 'Cuello',
}

export const muscle = (name: string) => MUSCLES[name] ?? name

let all: Exercise[] = []
let byId = new Map<string, Exercise>()

/** The walk outdoors needs no gym, so it is offered apart from the routine. */
export const WALK = 'outdoor-walk'

export function setCatalog(raw: Raw[]) {
  // Those of TalktoFit, and the ones made for this app.
  all = [...raw, ...(own as Raw[])].map((e) => ({
    id: e.id,
    name: NAMES.get(e.id) ?? e.name,
    en: [e.name, e.also].filter(Boolean).join(' '),
    muscles: e.muscles,
    kind: GROUPS.get(e.id)?.kind ?? '',
    gear: GROUPS.get(e.id)?.gear ?? 'nada',
    mistakes: e.mistakes.map((m) => ({ ...m, label: ERRORS.get(m.label) ?? m.label })),
  }))
  byId = new Map(all.map((e) => [e.id, e]))
}

export async function loadCatalog() {
  const response = await fetch(`${DATA}/catalog.json`)
  if (!response.ok) throw new Error(`catalog: ${response.status}`)
  setCatalog((await response.json()) as Raw[])
}

export const exercises = () => all
export const exercise = (id: string) => byId.get(id)
export const nameOf = (id: string) => byId.get(id)?.name ?? id

/** Weights are written per hand for exercises with two loose weights. */
export const perHand = (id: string) =>
  /dumbbell|kettlebell/.test(id) && !/goblet|single-arm|single-leg|sumo|pullover|halo|swing|seated-overhead-tricep|suitcase|lateral-lunge|cossack|curtsy|side-bend|russian|situp|crunch|side-plank|turkish|windmill|hip-thrust|bridge|concentration|unilateral|row-single|back-extension|preacher|calf|tibialis|leg-curl|good-morning/.test(id)

export const share = (e: Exercise, name: string) => Math.max(0, ...e.muscles.filter((m) => m.name === name).map((m) => m.share))

// The catalogue gives every row the same share for the lower back, also when the chest is supported.
const EASY =
  /chest-supported|hammer-strength|machine-neutral-row|seated-cable-row|cable-seated|straight-bar-bench|bird-dog|cat-camel|pelvic-tilt|thoracic|prone-press-up|hip-hinge-drill|squat-to-stand|leg-curl|nordic|bodyweight-deadlift|suspension|swim|hamstring-sweeps/
const HARD =
  /front-squat|zercher|barbell.*(squat|lunge|thruster|step-up)|smith-machine-squat|standing-calf-raise-machine|toes-to-bar|sit-?up|v-up|russian-twist|dragon-flag|hanging-leg-raise|straight-leg-raise/

/** Exercises that ask a lot of the lower back. */
export const loadsBack = (e: Exercise) => !EASY.test(e.id) && (share(e, 'Lower Back') >= 0.4 || HARD.test(e.id))

/** Exercises where pain in the lower back is a reason not to add weight. */
export const nearBack = (e: Exercise) =>
  loadsBack(e) || ['Glutes', 'Hamstrings', 'Quads', 'Lower Back'].some((m) => share(e, m) >= 0.7)

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function find(text: string, only = ''): Exercise[] {
  const words = plain(text).split(/\s+/).filter(Boolean)
  const named = (e: Exercise, w: string) => plain(e.name).includes(w) || plain(e.en).includes(w)
  const works = (e: Exercise, w: string) => plain(GEAR[e.gear]).includes(w) || e.muscles.some((m) => m.share >= 0.5 && plain(muscle(m.name)).includes(w))
  const hits = all.filter((e) => (!only || share(e, only) >= 0.5) && words.every((w) => named(e, w) || works(e, w)))
  const rank = (e: Exercise) => (words.length && words.every((w) => named(e, w)) ? 2 : 0) + (only ? share(e, only) : 0)
  return hits.sort((a, b) => rank(b) - rank(a))
}
