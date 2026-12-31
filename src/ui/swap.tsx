import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { GEAR, loadsBack, muscle, nameOf } from '../catalog'
import { lastSets } from '../coach'
import { planFor } from '../plan'
import { similar } from '../similar'
import { state } from '../store'
import { Mini, setsText, Sheet } from './kit'

interface Props {
  id: string
  /** The stand-ins written in the routine. They go first. */
  chosen?: string[]
  /** Exercises that are already there. */
  taken: string[]
  /** What choosing one changes. */
  note?: string
  onChoose: (id: string) => void
  onClose: () => void
  children?: ComponentChildren
  /** Goes after the list. */
  foot?: ComponentChildren
}

/** Equivalent exercises, with a filter for the equipment that is free. */
export function SwapSheet({ id, chosen, taken, note, onChoose, onClose, children, foot }: Props) {
  const [gear, setGear] = useState('')
  const list = similar(id, chosen, state.prefs.careBack).filter((e) => !taken.includes(e.id))
  const gears = Object.keys(GEAR).filter((g) => list.some((e) => e.gear === g))
  return (
    <Sheet title={`En lugar de ${nameOf(id).replace(/^./, (c) => c.toLowerCase())}`} onClose={onClose}>
      {note && <p class="hint">{note}</p>}
      {children}
      {gears.length > 1 && (
        <div class="slide" role="group" aria-label="Material">
          {['', ...gears].map((g) => (
            <button key={g} class="pill" aria-pressed={gear === g} onClick={() => setGear(g)}>
              {g ? GEAR[g] : 'Todo'}
            </button>
          ))}
        </div>
      )}
      <ul class="rows">
        {list
          .filter((e) => !gear || e.gear === gear)
          .map((e) => {
            const last = lastSets(state.sessions, e.id)
            return (
              <li key={e.id}>
                <button onClick={() => onChoose(e.id)}>
                  <Mini id={e.id} />
                  <b>{e.name}</b>
                  <span>
                    {GEAR[e.gear]} · {last ? `antes ${setsText(planFor(e.id), last)}` : e.muscles.filter((m) => m.share >= 0.5).slice(0, 2).map((m) => muscle(m.name).toLowerCase()).join(', ')}
                    {state.prefs.careBack && loadsBack(e) && <em class="back-tag">Lumbar</em>}
                  </span>
                </button>
              </li>
            )
          })}
      </ul>
      {!list.length && <p class="hint">Todos sus equivalentes ya están aquí.</p>}
      {foot}
    </Sheet>
  )
}
