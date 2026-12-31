import { useEffect, useState } from 'preact/hooks'
import { amount, DAY, localDay, monday } from '../coach'
import type { Session } from '../model'
import { FREE } from '../routine'
import { back, go } from '../router'
import { state, unsaved, useStore } from '../store'
import { Icon, letterOf, longDate, Sheet, shortDate } from './kit'
import { WatchButton } from './watch'

const WEEK = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

const noon = (date: string) => Date.parse(`${date}T12:00`)
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

export function SessionRows({ sessions }: { sessions: Session[] }) {
  return (
    <ul class="rows">
      {[...sessions].reverse().map((s) => (
        <li key={s.id}>
          <button onClick={() => go(`/sesion/${s.id}`)}>
            <i class="badge">{letterOf(s.dayName)}</i>
            <b>{s.dayName}</b>
            <span>
              {longDate(s.start)}, {amount(s)}
            </span>
            <Icon name="next" />
          </button>
        </li>
      ))}
    </ul>
  )
}

/** Touching a date opens its workout. Without one, or with several, it asks. */
export function useDates() {
  const [picked, setPicked] = useState<string | null>(null)
  return {
    ask: setPicked,
    open: (date: string) => {
      const own = state.sessions.filter((s) => localDay(s.start) === date)
      if (own.length === 1) go(`/sesion/${own[0].id}`)
      else setPicked(date)
    },
    sheet: picked && <DateSheet date={picked} onClose={() => setPicked(null)} />,
  }
}

function DateSheet({ date, onClose }: { date: string; onClose: () => void }) {
  const { sessions } = state
  const own = sessions.filter((s) => localDay(s.start) === date)
  return (
    <Sheet title={longDate(noon(date))} onClose={onClose}>
      {own.length > 0 && <SessionRows sessions={own} />}
      <p>{own.length ? 'Añade otro entreno de ese día:' : '¿Qué entrenaste? Elige un día y corrige lo que hiciste distinto.'}</p>
      <DayRows date={date} />
    </Sheet>
  )
}

/** The days of the routine, to write one down on a date. */
export function DayRows({ date }: { date: string }) {
  return (
    <ul class="rows">
      {[...state.days, FREE].map((d) => (
        <li key={d.id}>
          <button onClick={() => go(`/editar/nuevo/${d.id}/${date}`)}>
            <i class="badge">{letterOf(d.name)}</i>
            <b>{d.name}</b>
            <span>{d.id === FREE.id ? 'Elige tú los ejercicios' : d.focus || plural(d.items.length, 'ejercicio')}</span>
            <Icon name="plus" />
          </button>
        </li>
      ))}
    </ul>
  )
}

/** A date to touch. With a workout it is lit. */
function DateButton({ time, letter, onOpen }: { time: number; letter?: boolean; onOpen: (date: string) => void }) {
  const date = localDay(time)
  const today = localDay(Date.now())
  const own = state.sessions.filter((s) => localDay(s.start) === date)
  const mark = own.length > 0 && letterOf(own.at(-1)!.dayName)
  const day = new Date(time).getDate()
  return (
    <button
      data-done={own.length > 0 || undefined}
      data-today={date === today || undefined}
      disabled={date > today}
      onClick={() => onOpen(date)}
      aria-label={`${longDate(time)}: ${own.map((s) => s.dayName).join(', ') || (date > today ? 'aún no ha llegado' : 'sin entreno, añadir')}`}
    >
      <b>{letter && mark ? mark : day}</b>
      {!letter && <small>{mark}</small>}
    </button>
  )
}

/** The seven days of a week, with the letter of what was trained. It goes back week by week. */
export function Week({ onOpen }: { onOpen: (date: string) => void }) {
  const [ago, setAgo] = useState(0)
  const from = new Date(monday(Date.now()))
  const day = (n: number) => new Date(from.getFullYear(), from.getMonth(), from.getDate() - 7 * ago + n, 12).getTime()
  return (
    <section class="weeks">
      <header>
        <h2 aria-live="polite">{ago === 0 ? 'Esta semana' : ago === 1 ? 'La semana pasada' : `${shortDate(day(0))} – ${shortDate(day(6))}`}</h2>
        <button class="pill" onClick={() => go('/historial')}>
          <Icon name="dates" /> Mes
        </button>
        <button class="round" onClick={() => setAgo(ago + 1)} aria-label="Semana anterior">
          <Icon name="back" />
        </button>
        <button class="round" disabled={ago === 0} onClick={() => setAgo(ago - 1)} aria-label="Semana siguiente">
          <Icon name="next" />
        </button>
      </header>
      <ol class="week">
        {WEEK.map((name, n) => (
          <li key={name}>
            <span aria-hidden="true">{name}</span>
            <DateButton letter time={day(n)} onOpen={onOpen} />
          </li>
        ))}
      </ol>
    </section>
  )
}

/** The workout that was being corrected and was not saved. */
export function Unsaved() {
  const { draft } = useStore()
  if (!draft || !unsaved()) return null
  return (
    <button class="box tile" onClick={() => go(`/editar/${draft.key}`)}>
      <span>Sin guardar, {longDate(draft.session.start).toLowerCase()}</span>
      <b>Seguir con {draft.session.dayName}</b>
      <Icon name="next" />
    </button>
  )
}

const left = { ago: 0, at: 0 }

export function History() {
  const { sessions } = useStore()
  const now = new Date()
  const [ago, setAgo] = useState(() => (left.at && Date.now() - left.at < 600_000 ? left.ago : 0))
  // Coming back from a workout, the month is still the one that was on screen.
  useEffect(() => () => void Object.assign(left, { ago, at: Date.now() }), [ago])
  const { open, ask, sheet } = useDates()
  const first = new Date(now.getFullYear(), now.getMonth() - ago, 1, 12)
  const [year, month] = [first.getFullYear(), first.getMonth()]
  const length = new Date(year, month + 1, 0).getDate()
  const own = sessions.filter((s) => new Date(s.start).getFullYear() === year && new Date(s.start).getMonth() === month)
  return (
    <main class="page">
      <header class="top">
        <button class="round glass" onClick={() => back('/progreso')} aria-label="Volver">
          <Icon name="back" />
        </button>
        <h1>Historial</h1>
      </header>
      <Unsaved />
      <section class="box month">
        <header>
          <h2 aria-live="polite">{first.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase()).replace(' de ', ' ')}</h2>
          <button class="round" onClick={() => setAgo(ago + 1)} aria-label="Mes anterior">
            <Icon name="back" />
          </button>
          <button class="round" disabled={ago === 0} onClick={() => setAgo(ago - 1)} aria-label="Mes siguiente">
            <Icon name="next" />
          </button>
        </header>
        <ol class="week">
          {WEEK.map((name) => (
            <li key={name} aria-hidden="true">
              <span>{name}</span>
            </li>
          ))}
          {Array.from({ length }, (_, n) => (
            <li key={`${month}-${n}`} style={n ? undefined : { gridColumnStart: ((first.getDay() + 6) % 7) + 1 }}>
              <DateButton time={new Date(year, month, n + 1, 12).getTime()} onOpen={open} />
            </li>
          ))}
        </ol>
      </section>
      <p class="hint">{own.length ? `${plural(own.length, 'entreno')} este mes. ` : 'Sin entrenos este mes. '}Toca un día vacío para añadir uno que no apuntaste.</p>
      <button class="big quiet" onClick={() => ask(localDay(now.getTime() - DAY))}>
        <Icon name="plus" /> Añadir el de ayer
      </button>
      <WatchButton />
      {own.length > 0 && <SessionRows sessions={own} />}
      {sheet}
    </main>
  )
}
