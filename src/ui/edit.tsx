import { useRef, useState } from 'preact/hooks'
import { nameOf, perHand } from '../catalog'
import { amount, localDay, num, onlyCardio } from '../coach'
import type { Back, Draft, Session, SessionItem, SetLog } from '../model'
import { swap, target } from '../plan'
import { back, go, goInstead } from '../router'
import { cleaned, fill, isNew, known, openDraft, saveDraft, startOn, state, unsaved, update, useStore } from '../store'
import { Choice, Icon, longDate, Mini, parse, Sheet } from './kit'
import { Picker } from './picker'
import { SwapSheet } from './swap'

/** Corrects a saved workout, or adds one of a past day. Nothing changes in the history until it is saved. */
export function EditPage({ id }: { id: string }) {
  const { draft } = useStore()
  const [found, setFound] = useState<boolean | null>(() => (draft && draft.key !== id && unsaved() ? null : openDraft(id)))
  // After saving there is no draft, but the page is still on screen for a moment.
  const last = useRef<Draft | null>(null)
  if (state.draft?.key === id) last.current = state.draft

  if (found === null && draft) {
    return (
      <main class="page start">
        <h1>Tienes otro entreno sin guardar</h1>
        <p>
          {draft.session.dayName}, {longDate(draft.session.start).toLowerCase()}. Si abres este, se pierden sus cambios.
        </p>
        <button class="big light" onClick={() => goInstead(`/editar/${draft.key}`)}>
          Seguir con el otro
        </button>
        <button class="big quiet" onClick={() => setFound(openDraft(id))}>
          Descartarlo y abrir este
        </button>
      </main>
    )
  }
  if (!last.current) {
    return (
      <main class="page">
        <p>Ese entreno ya no existe.</p>
        <button class="big" onClick={() => go('/historial')}>
          Ver historial
        </button>
      </main>
    )
  }
  return <Editor draft={last.current} />
}

type Panel = { kind: 'add' | 'close' } | { kind: 'swap'; at: number } | null

const change = (f: (session: Session) => void) =>
  update('draft', (draft) => {
    if (draft) f(draft.session)
  })

function Editor({ draft: { key, session } }: { draft: Draft }) {
  const fresh = isNew(key)
  const [panel, setPanel] = useState<Panel>(fresh && !session.items.length ? { kind: 'add' } : null)
  const minutes = Math.max(1, Math.round((session.end - session.start) / 60_000))
  const sets = cleaned(session).items.reduce((sum, i) => sum + i.sets.length, 0)
  const taken = session.items.map((i) => i.plan.ex)
  const swapping = panel?.kind === 'swap' ? session.items[panel.at] : undefined

  const time = (date: string, length: number) =>
    change((s) => {
      const d = new Date(s.start)
      s.start = date === localDay(s.start) && length === minutes ? s.start : startOn(date, length, `${`${d.getHours()}`.padStart(2, '0')}:${`${d.getMinutes()}`.padStart(2, '0')}`, s.id)
      s.end = s.start + length * 60_000
    })

  function leave() {
    update('draft', () => null)
    back('/historial')
  }

  function save() {
    // The new workout takes the place of the editor. A corrected one was already behind it.
    if (fresh) goInstead(`/sesion/${session.id}`)
    else back(`/sesion/${session.id}`)
    saveDraft()
  }

  return (
    <main class="page start edit">
      <header class="top">
        <button class="round glass" onClick={() => (unsaved() ? setPanel({ kind: 'close' }) : leave())} aria-label="Cerrar sin guardar">
          <Icon name="close" />
        </button>
        <h1>{session.dayName}</h1>
      </header>
      {fresh && session.items.length > 0 && <p class="hint">Está relleno con lo que te tocaba. Corrige lo que hiciste distinto y quita lo que no hiciste.</p>}
      <div class="row">
        <label class="field wide">
          <span>Fecha</span>
          <input
            type="date"
            required
            value={localDay(session.start)}
            max={localDay(Date.now())}
            onChange={(e) => {
              const date = e.currentTarget.value
              if (date && date <= localDay(Date.now())) time(date, minutes)
              else e.currentTarget.value = localDay(session.start)
            }}
          />
        </label>
        {!onlyCardio(session) && (
          <label class="field">
            <span>Minutos</span>
            <Amount value={minutes} onChange={(n) => time(localDay(session.start), Math.min(600, Math.max(1, Math.round(n))))} />
          </label>
        )}
      </div>
      <ol class="blocks">
        {session.items.map((item, at) => (
          <Block key={`${item.plan.ex}${at}`} item={item} at={at} fresh={fresh} onSwap={() => setPanel({ kind: 'swap', at })} />
        ))}
      </ol>
      <button class="big quiet" onClick={() => setPanel({ kind: 'add' })}>
        <Icon name="plus" /> Añadir ejercicio
      </button>
      <p class="ask">¿Cómo acabó la espalda?</p>
      <Choice<Back> label="Espalda" value={session.back} onChange={(value) => change((s) => void (s.back = value))} options={[[0, 'Bien'], [1, 'Cargada'], [2, 'Con dolor']]} />
      <label class="field">
        <span>Nota (opcional)</span>
        <textarea
          rows={2}
          value={session.note ?? ''}
          onChange={(e) => {
            const note = e.currentTarget.value.trim()
            change((s) => {
              if (note) s.note = note
              else delete s.note
            })
          }}
        />
      </label>
      <div class="foot">
        <button class="big light" disabled={!sets} onClick={save}>
          {sets ? `Guardar ${amount(cleaned(session))}` : 'Añade alguna serie para guardar'}
        </button>
      </div>

      {panel?.kind === 'add' && (
        <Sheet title="Añadir ejercicio" onClose={() => setPanel(null)}>
          <Picker
            taken={taken}
            onAdd={(ids) => {
              change((s) => {
                for (const ex of ids) {
                  const plan = structuredClone(known(ex))
                  s.items.push({ plan, sets: fill(plan, s.start) })
                }
              })
              setPanel(null)
            }}
          />
        </Sheet>
      )}
      {panel?.kind === 'swap' && swapping && (
        <SwapSheet
          id={swapping.plan.ex}
          chosen={swapping.plan.alts}
          taken={taken}
          note="Cambia solo este entreno, no tu rutina."
          onChoose={(to) => {
            change((s) => {
              const item = s.items[panel.at]
              const plan = swap(item.plan, to)
              // In a saved workout the numbers are real, so only the name was wrong.
              if (fresh || plan.unit !== item.plan.unit) item.sets = fill(plan, s.start)
              item.plan = plan
            })
            setPanel(null)
          }}
          onClose={() => setPanel(null)}
          foot={
            <button
              class="text danger"
              onClick={() => {
                change((s) => void s.items.splice(panel.at, 1))
                setPanel(null)
              }}
            >
              Quitarlo de este entreno
            </button>
          }
        />
      )}
      {panel?.kind === 'close' && (
        <Sheet title={fresh ? 'Este entreno no está guardado' : 'Tienes cambios sin guardar'} onClose={() => setPanel(null)}>
          <button class="big light" disabled={!sets} onClick={save}>
            Guardar
          </button>
          <button class="big quiet" onClick={leave}>
            {fresh ? 'Salir sin guardarlo' : 'Descartar los cambios'}
          </button>
        </Sheet>
      )}
    </main>
  )
}

/** An exercise with its sets as rows of numbers. */
function Block({ item: { plan, sets }, at, fresh, onSwap }: { item: SessionItem; at: number; fresh: boolean; onSwap: () => void }) {
  const kilos = plan.unit === 'reps'
  const count = plan.unit === 'reps' ? (plan.side ? 'Reps por lado' : 'Reps') : plan.unit === 'seg' ? (plan.side ? 'Segundos por lado' : 'Segundos') : 'Minutos'
  const name = nameOf(plan.ex)
  const edit = (f: (sets: SetLog[]) => void) => change((s) => f(s.items[at].sets))
  return (
    <li class="box" data-kilos={kilos || undefined}>
      <header>
        <button class="what" onClick={() => go(`/ejercicio/${plan.ex}`)}>
          <Mini id={plan.ex} />
          <b>{name}</b>
          <span>{target(plan)}</span>
        </button>
        <button class="round" onClick={onSwap} aria-label={`Cambiar o quitar ${name}`}>
          <Icon name="swap" />
        </button>
      </header>
      {sets.length > 0 && (
        <div class="line heads" aria-hidden="true">
          <span />
          {kilos && <span>{perHand(plan.ex) ? 'Kilos por mano' : 'Kilos'}</span>}
          <span>{count}</span>
          <span />
        </div>
      )}
      {sets.map((set, n) => (
        <div class="line" key={n} role="group" aria-label={`Serie ${n + 1} de ${name}`}>
          <i>{n + 1}</i>
          {kilos && (
            <Amount
              label="Kilos"
              value={set.kg}
              onChange={(kg) =>
                edit((all) => {
                  // The numbers of a new workout are a guess: the sets that had the same weight follow.
                  const old = all[n].kg
                  if (fresh) for (const s of all.slice(n)) if (s.kg === old) s.kg = kg
                  all[n].kg = kg
                })
              }
            />
          )}
          <Amount label={count} value={set.n} onChange={(v) => edit((all) => void (all[n].n = Math.round(v)))} />
          <button class="round" onClick={() => edit((all) => void all.splice(n, 1))} aria-label={`Quitar serie ${n + 1} de ${name}`}>
            <Icon name="minus" />
          </button>
        </div>
      ))}
      {kilos && plan.step > 0 && sets.some((s) => !s.kg && s.n) && <p class="hint missing">Faltan los kilos.</p>}
      <button class="text" onClick={() => edit((all) => void all.push({ ...(all.at(-1) ?? { kg: 0, n: plan.min }) }))} aria-label={`Añadir una serie de ${name}`}>
        <Icon name="plus" /> Serie
      </button>
    </li>
  )
}

/** A number typed with the keyboard. It counts when the field is left. */
function Amount({ label, value, onChange }: { label?: string; value: number; onChange: (value: number) => void }) {
  return (
    <input
      inputMode="decimal"
      enterKeyHint="done"
      autoComplete="off"
      aria-label={label}
      value={num(value, 2).replace(/\./g, '')}
      onFocus={(e) => e.currentTarget.select()}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onChange={(e) => {
        const n = parse(e.currentTarget.value)
        if (n !== null) onChange(n)
        e.currentTarget.value = num(n ?? value, 2).replace(/\./g, '')
      }}
    />
  )
}
