import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { num } from '../coach'
import layers from '../data/cuerpo.json'
import type { PlanItem, SetLog } from '../model'
import { state } from '../store'

/** The only strong colour. It marks effort: muscles, sets that are done, progress. */
export const EMBER = '#f4603f'

const PATHS = {
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  minus: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  play: 'M8 5l11 7-11 7z',
  pause: 'M8 5v14M16 5v14',
  swap: 'M4 8h14l-3-3M20 16H6l3 3',
  list: 'M4 7h16M4 12h16M4 17h10',
  gear: 'M4 8h8M18 8h2M4 16h2M12 16h8M15 5.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM9 13.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z',
  search: 'M10.5 4a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM15.5 15.5L20 20',
  spark: 'M12 3l1.9 6.1L20 11l-6.1 1.9L12 19l-1.9-6.1L4 11l6.1-1.9z',
  alert: 'M12 4l9 16H3zM12 10v4M12 17v.2',
  save: 'M12 4v11M7.5 11L12 15.5 16.5 11M5 20h14',
  up: 'M6 14l6-6 6 6',
  down: 'M6 10l6 6 6-6',
  close: 'M6 6l12 12M18 6L6 18',
  dates: 'M5 6h14v14H5zM5 10.5h14M9 3.5v4M15 3.5v4',
  today: 'M2.5 12h2M19.5 12h2M5 8v8M8 5.5v13M16 5.5v13M19 8v8M8 12h8',
  body: 'M12 7.5a2.2 2.2 0 100-4.4 2.2 2.2 0 000 4.4zM5 10l7-.5 7 .5M12 9.5V14M12 14l-3 7M12 14l3 7',
  chart: 'M4 19h16M5 15l5-5 4 3 5-7',
  plan: 'M5 4h14v16H5zM9 9h6M9 13h6',
  watch: 'M7 7.5h10v9H7zM9 7.5L9.8 3h4.4l.8 4.5M9 16.5l.8 4.5h4.4l.8-4.5M12 10v2.5h2',
} as const

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}

export const Logo = () => <img class="logo" src={`${import.meta.env.BASE_URL}logo.svg`} alt="Blood" width="918" height="284" />

/** A panel from the bottom. The browser handles focus, Escape and the backdrop.
    With `logo`, the logo takes the place of the title, which is still read aloud. */
export function Sheet({ title, logo, onClose, children }: { title: string; logo?: boolean; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    // The title takes the focus, not the close button.
    dialog.querySelector('h2')?.focus()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      class="sheet"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div class="sheet-in">
        <i class="grab" aria-hidden="true" />
        <header>
          <h2 tabIndex={-1}>{logo ? <Logo /> : title}</h2>
          <button class="round glass" onClick={onClose} aria-label="Cerrar">
            <Icon name="close" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

export const parse = (text: string) => {
  const value = Number(text.trim().replace(',', '.'))
  return text.trim() && Number.isFinite(value) && value >= 0 ? value : null
}

/** A number with big buttons. The number itself opens the keyboard. */
export function Stepper(props: { label: string; value: number; step: number; min?: number; onChange: (value: number) => void; hint?: string }) {
  const { label, value, step, min = 0, onChange, hint } = props
  const [text, setText] = useState<string | null>(null)
  const by = (n: number) => {
    setText(null)
    // Goes to the next multiple, so that 61 with steps of 2.5 becomes 62.5.
    const at = value / step
    const next = n > 0 ? Math.floor(at + 1 + 1e-6) : Math.ceil(at - 1 - 1e-6)
    onChange(Math.max(min, Math.round(next * step * 100) / 100))
  }
  return (
    <div class="stepper">
      <label>
        <span>{label}</span>
        <input
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          value={text ?? num(value, 2).replace(/\./g, '')}
          onFocus={(e) => e.currentTarget.select()}
          onInput={(e) => {
            setText(e.currentTarget.value)
            const n = parse(e.currentTarget.value)
            if (n !== null) onChange(Math.max(min, n))
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          onBlur={() => setText(null)}
        />
      </label>
      <div class="pair">
        <button onClick={() => by(-1)} disabled={value <= min} aria-label={`Menos ${label.toLowerCase()}`}>
          <Icon name="minus" />
        </button>
        <button onClick={() => by(1)} aria-label={`Más ${label.toLowerCase()}`}>
          <Icon name="plus" />
        </button>
      </div>
      {hint && <small>{hint}</small>}
    </div>
  )
}

export function Choice<T extends string | number>(props: { label: string; value: T | undefined; options: [T, string][]; onChange: (value: T) => void }) {
  return (
    <div class="choice" role="group" aria-label={props.label}>
      {props.options.map(([value, text]) => (
        <button key={value} aria-pressed={value === props.value} onClick={() => props.onChange(value)}>
          {text}
        </button>
      ))}
    </div>
  )
}

export const clock = (seconds: number) => {
  const s = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Draws again a few times each second while something is counting. */
export function useNow(on: boolean, every = 200) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!on) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), every)
    return () => clearInterval(id)
  }, [on, every])
  return now
}

export const shortDate = (time: number) => new Date(time).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
export const longDate = (time: number) =>
  new Date(time).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase())

export function ago(time: number, now = Date.now()) {
  const day = (t: number) => new Date(t).setHours(12, 0, 0, 0)
  const days = Math.round((day(now) - day(time)) / 86_400_000)
  return days <= 0 ? 'hoy' : days === 1 ? 'ayer' : `hace ${days} días`
}

export const letterOf = (name: string) => name.trim().split(/\s+/).at(-1)!.slice(0, 1).toUpperCase()

export const setText = (plan: PlanItem, { kg, n }: SetLog) => {
  const count = plan.unit === 'reps' ? `${n}` : `${n} ${plan.unit === 'seg' ? 's' : 'min'}`
  return kg > 0 ? `${num(kg, 2)} × ${count}` : count
}

/** All sets in one line. The weight is written once when it does not change. */
export function setsText(plan: PlanItem, sets: SetLog[]) {
  const same = sets.length > 1 && sets.every((s) => s.kg === sets[0].kg)
  if (!same) return sets.map((s) => setText(plan, s)).join(', ')
  return [setText(plan, sets[0]), ...sets.slice(1).map((s) => setText(plan, { kg: 0, n: s.n }))].join(', ')
}

/** Picture of an exercise, drawn before with scripts/render.mjs. */
export function Mini({ id }: { id: string }) {
  return <img class="mini" src={`${import.meta.env.BASE_URL}minis/${state.prefs.sex ?? 'male'}/${id}.webp`} alt="" loading="lazy" decoding="async" width="400" height="400" />
}

const LAYERS = new Set<string>(layers)

/** The body from the front and from behind. Each muscle takes colour with its level, from 0 to 1. */
export function BodyMap({ levels, label }: { levels: Record<string, number>; label: string }) {
  const path = `${import.meta.env.BASE_URL}cuerpo/${state.prefs.sex ?? 'male'}`
  const sex = state.prefs.sex ?? 'male'
  return (
    <div class="map" role="img" aria-label={label}>
      {['front', 'back'].map((side) => (
        // Cut to the outline, so that the colour never leaves the body.
        <div key={side} style={{ maskImage: `url("${path}-${side}.webp")`, WebkitMaskImage: `url("${path}-${side}.webp")` }}>
          <img src={`${path}-${side}.webp`} alt="" width="300" height="640" />
          {Object.entries(levels).map(([name, level]) => {
            const file = name.toLowerCase().replace(/ /g, '-')
            if (level < 0.04 || !LAYERS.has(`${sex}-${side}-${file}`)) return null
            const mask = `url("${path}-${side}-${file}.webp")`
            return <i key={name} style={{ maskImage: mask, WebkitMaskImage: mask, opacity: 0.1 + 0.9 * level ** 1.4 }} />
          })}
        </div>
      ))}
    </div>
  )
}
