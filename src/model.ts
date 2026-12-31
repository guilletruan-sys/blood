import type { Sex } from './player/asset'

export type Unit = 'reps' | 'seg' | 'min'

/** An exercise as planned in a day. */
export interface PlanItem {
  ex: string
  sets: number
  min: number
  max: number
  unit: Unit
  /** Seconds of rest after each set. */
  rest: number
  /** Smallest useful jump in kg. 0: the exercise is done without weight. */
  step: number
  /** The numbers are for each side. */
  side?: boolean
  note?: string
  alts?: string[]
}

export interface Day {
  id: string
  name: string
  focus: string
  items: PlanItem[]
  /** An optional day: outside the turn of the others and of the goals for the week. */
  extra?: boolean
}

export interface SetLog {
  kg: number
  n: number
}

export interface SessionItem {
  plan: PlanItem
  sets: SetLog[]
}

/** 0 fine, 1 loaded, 2 pain. */
export type Back = 0 | 1 | 2

/** What the Apple Watch measured. */
export interface WatchLog {
  start: number
  end: number
  kcal?: number
  km?: number
}

export interface Session {
  id: string
  dayId: string
  dayName: string
  color: number
  start: number
  end: number
  items: SessionItem[]
  back?: Back
  note?: string
  watch?: WatchLog[]
}

export interface Rest {
  from: number
  until: number
}

export interface Active extends Session {
  at: number
  rest: Rest | null
}

/** A saved workout being corrected, or a past one being added, until it is saved. */
export interface Draft {
  /** The address of the editor: the id of the workout, or `nuevo/<day>/<date>`. */
  key: string
  session: Session
}

export interface BodyEntry {
  /** Local date, YYYY-MM-DD. */
  d: string
  kg?: number
  cm?: number
}

export interface Prefs {
  sex: Sex | null
  careBack: boolean
  sound: boolean
  /** Body and exercises whose 3D files were saved for offline use. */
  saved: string
  /** The extra day was put in the routine once. It does not come back when it is deleted. */
  extra: boolean
  /** Starts of the workouts of the watch that were left out or deleted. They do not come back by themselves. */
  skipped?: number[]
}

export interface State {
  prefs: Prefs
  days: Day[]
  sessions: Session[]
  active: Active | null
  draft: Draft | null
  body: BodyEntry[]
  /** Own notes per exercise, such as the height of the seat. */
  notes: Record<string, string>
}
