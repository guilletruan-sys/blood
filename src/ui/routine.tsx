import { useState } from 'preact/hooks'
import { nameOf } from '../catalog'
import { core, estimate } from '../coach'
import type { Day, PlanItem } from '../model'
import { target } from '../plan'
import { go } from '../router'
import { defaultDays } from '../routine'
import { addExtra, swapInRoutine, update, useStore } from '../store'
import { Icon, letterOf, Mini, Sheet, Stepper } from './kit'
import { SwapSheet } from './swap'

export function Routine() {
  const { days } = useStore()
  const [sure, setSure] = useState(false)
  const add = () => {
    const id = Date.now().toString(36)
    update('days', (all) => [...core(all), { id, name: `Día ${String.fromCharCode(65 + core(all).length)}`, focus: '', items: [] }, ...all.filter((d) => d.extra)])
    go(`/rutina/${id}`)
  }
  return (
    <main class="page">
      <header class="top">
        <h1>Rutina</h1>
      </header>
      <p class="hint">Los días se siguen por orden, sin fecha fija. Si te saltas uno, la app te espera. El día extra es opcional y no cambia el turno.</p>
      <ul class="days">
        {days.map((d) => (
          <li key={d.id}>
            <button onClick={() => go(`/rutina/${d.id}`)}>
              <i class="ghost" aria-hidden="true">
                {letterOf(d.name)}
              </i>
              <b>
                {d.name}
                {d.extra && <em class="tag">Opcional</em>}
              </b>
              <span>{d.focus || 'Sin descripción'}</span>
              <div class="stack" aria-hidden="true">
                {d.items.slice(0, 5).map((i, n) => (
                  <Mini key={n} id={i.ex} />
                ))}
                {d.items.length > 5 && <em>+{d.items.length - 5}</em>}
              </div>
              <small>
                {d.items.length} ejercicios, unos {Math.round(estimate(d) / 300) * 5} min
              </small>
            </button>
          </li>
        ))}
      </ul>
      {days.length < 7 && (
        <button class="big quiet" onClick={add}>
          Añadir un día
        </button>
      )}
      {!days.some((d) => d.extra) && (
        <button class="big quiet" onClick={addExtra}>
          Añadir el día extra
        </button>
      )}
      <section class="box">
        <h2>Cómo subir de peso</h2>
        <p>Acaba cada serie pudiendo hacer 1 o 2 repeticiones más. Cuando llegues al máximo de repeticiones en todas las series, la app te propone subir.</p>
      </section>
      <button
        class="text danger"
        onClick={() => {
          if (!sure) return setSure(true)
          update('days', defaultDays)
          setSure(false)
        }}
      >
        {sure ? 'Sí, borrar mis cambios' : 'Volver a la rutina original'}
      </button>
    </main>
  )
}

export function DayPage({ id }: { id: string }) {
  const { days } = useStore()
  const [open, setOpen] = useState<number | null>(null)
  const [swapping, setSwapping] = useState<number | null>(null)
  const [sure, setSure] = useState(false)
  const day = days.find((d) => d.id === id)
  if (!day) {
    return (
      <main class="page">
        <p>Ese día ya no está en tu rutina.</p>
        <button class="big" onClick={() => go('/rutina')}>
          Ver rutina
        </button>
      </main>
    )
  }
  const edit = (f: (d: Day) => void) => update('days', (all) => f(all.find((d) => d.id === id)!))
  const move = (from: number, by: number) => edit((d) => void d.items.splice(from + by, 0, ...d.items.splice(from, 1)))
  return (
    <main class="page">
      <header class="top">
        <button class="round glass" onClick={() => go('/rutina')} aria-label="Volver a la rutina">
          <Icon name="back" />
        </button>
        <h1>{day.name}</h1>
      </header>
      <div class="row">
        <label class="field">
          <span>Nombre</span>
          <input
            value={day.name}
            maxLength={24}
            onChange={(e) => {
              const name = e.currentTarget.value.trim()
              if (name) edit((d) => void (d.name = name))
              else e.currentTarget.value = day.name
            }}
          />
        </label>
        <label class="field wide">
          <span>Descripción</span>
          <input value={day.focus} maxLength={60} onChange={(e) => edit((d) => void (d.focus = e.currentTarget.value.trim()))} />
        </label>
      </div>
      <ol class="order">
        {day.items.map((i, n) => (
          <li key={`${i.ex}${n}`}>
            <button class="what" onClick={() => setOpen(n)}>
              <Mini id={i.ex} />
              <b>{nameOf(i.ex)}</b>
              <span>{target(i)}</span>
            </button>
            <button class="round" disabled={n === 0} onClick={() => move(n, -1)} aria-label={`Subir ${nameOf(i.ex)}`}>
              <Icon name="up" />
            </button>
            <button class="round" disabled={n === day.items.length - 1} onClick={() => move(n, 1)} aria-label={`Bajar ${nameOf(i.ex)}`}>
              <Icon name="down" />
            </button>
          </li>
        ))}
      </ol>
      {day.items.length === 0 && <p class="hint">Este día está vacío. Añade el primer ejercicio.</p>}
      <button class="big light" onClick={() => go(`/ejercicios/${id}`)}>
        Añadir ejercicio
      </button>
      {(day.extra || core(days).length > 1) && (
        <button
          class="text danger"
          onClick={() => {
            if (!sure) return setSure(true)
            update('days', (all) => all.filter((d) => d.id !== id))
            go('/rutina')
          }}
        >
          {sure ? `Sí, borrar ${day.name}` : 'Borrar día'}
        </button>
      )}
      {open !== null && day.items[open] && (
        <EditItem
          item={day.items[open]}
          onClose={() => setOpen(null)}
          onChange={(part) => edit((d) => void Object.assign(d.items[open], part))}
          onSwap={() => {
            setSwapping(open)
            setOpen(null)
          }}
          onRemove={() => {
            edit((d) => void d.items.splice(open, 1))
            setOpen(null)
          }}
        />
      )}
      {swapping !== null && day.items[swapping] && (
        <SwapSheet
          id={day.items[swapping].ex}
          chosen={day.items[swapping].alts}
          taken={day.items.map((i) => i.ex)}
          note="Mantiene las series y el descanso."
          onChoose={(to) => {
            swapInRoutine(day.items[swapping].ex, to, id)
            setSwapping(null)
          }}
          onClose={() => setSwapping(null)}
        />
      )}
    </main>
  )
}

function EditItem(props: { item: PlanItem; onClose: () => void; onChange: (part: Partial<PlanItem>) => void; onSwap: () => void; onRemove: () => void }) {
  const { item, onClose, onChange, onSwap, onRemove } = props
  const unit = { reps: 'Repeticiones', seg: 'Segundos', min: 'Minutos' }[item.unit]
  const step = item.unit === 'seg' ? 5 : 1
  const whole = (n: number) => Math.max(1, Math.round(n))
  return (
    <Sheet title={nameOf(item.ex)} onClose={onClose}>
      <button class="big quiet" onClick={onSwap}>
        <Icon name="swap" /> Sustituir por otro equivalente
      </button>
      <div class="steppers">
        <Stepper label="Series" value={item.sets} min={1} step={1} onChange={(n) => onChange({ sets: Math.min(10, whole(n)) })} />
        <Stepper label="Descanso (s)" value={item.rest} step={15} onChange={(n) => onChange({ rest: Math.min(600, Math.round(n)) })} />
        <Stepper label={`${unit}, mínimo`} value={item.min} min={1} step={step} onChange={(n) => onChange({ min: whole(n), max: Math.max(item.max, whole(n)) })} />
        <Stepper label={`${unit}, máximo`} value={item.max} min={1} step={step} onChange={(n) => onChange({ max: whole(n), min: Math.min(item.min, whole(n)) })} />
      </div>
      {item.unit === 'reps' && (
        <Stepper label="Subida de peso (kg)" value={item.step} step={0.5} onChange={(n) => onChange({ step: n })} hint="El salto más pequeño que permite tu máquina o tus mancuernas. Con 0, sin peso." />
      )}
      <div class="row">
        <button class="big quiet" onClick={() => go(`/ejercicio/${item.ex}`)}>
          Ver en 3D
        </button>
        <button class="big quiet" onClick={onRemove}>
          Quitar
        </button>
      </div>
    </Sheet>
  )
}
