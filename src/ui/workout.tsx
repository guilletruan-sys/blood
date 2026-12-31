import { useEffect, useRef, useState } from 'preact/hooks'
import { exercise, nameOf, perHand } from '../catalog'
import { effort, lastSets, records } from '../coach'
import type { Active, Back, PlanItem, SetLog } from '../model'
import { swap, target } from '../plan'
import { asked, go } from '../router'
import { beep, unlock } from '../sound'
import { FREE } from '../routine'
import { addToday, adviceFor, dropToday, finish, finished, state, swapInRoutine, update, useStore } from '../store'
import { BodyMap, Choice, clock, Icon, Mini, setsText, setText, Sheet, Stepper, useNow } from './kit'
import { Picker } from './picker'
import { Stage } from './stage'
import { SwapSheet } from './swap'

const change = (f: (active: Active) => void) =>
  update('active', (active) => {
    if (active) f(active)
  })

/** Where to go after the last set of an exercise: the next one with sets left, or null. */
function following(active: Active) {
  const n = active.items.length
  for (let i = 1; i <= n; i++) {
    const at = (active.at + i) % n
    if (active.items[at].sets.length < active.items[at].plan.sets) return at
  }
  return null
}

/** All exercises of the day as small pictures, each with a dash per set. Touch one to go there. */
function Strip({ active, onPick, onAdd }: { active: Active; onPick: (at: number) => void; onAdd: () => void }) {
  const row = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const box = row.current!
    const now = box.children[active.at] as HTMLElement
    box.scrollTo({ left: now.offsetLeft - (box.clientWidth - now.clientWidth) / 2, behavior: 'smooth' })
  }, [active.at])
  return (
    <ol class="strip" ref={row} aria-label="Ejercicios de hoy">
      {active.items.map(({ plan, sets }, i) => (
        <li key={i}>
          <button
            aria-current={i === active.at ? 'step' : undefined}
            data-done={sets.length >= plan.sets || undefined}
            onClick={() => onPick(i)}
            aria-label={`${i + 1}. ${nameOf(plan.ex)}, ${sets.length} de ${plan.sets} series`}
          >
            <Mini id={plan.ex} />
            <span>
              {Array.from({ length: Math.max(plan.sets, sets.length) }, (_, n) => (
                <i key={n} data-done={n < sets.length || undefined} />
              ))}
            </span>
          </button>
        </li>
      ))}
      <li>
        <button class="more" onClick={onAdd} aria-label="Añadir ejercicio">
          <Icon name="plus" />
        </button>
      </li>
    </ol>
  )
}

export function Workout() {
  const { active } = useStore()
  useWakeLock()
  useEffect(() => {
    if (!active && asked() === 'entreno') go('/')
  }, [!active])
  if (!active) return null
  return active.items.length ? <Running active={active} /> : <Start active={active} />
}

/** A workout without exercises yet. */
function Start({ active }: { active: Active }) {
  const time = useNow(true, 1000)
  return (
    <main class="page start">
      <header class="bar">
        <button class="round glass" onClick={() => go('/')} aria-label="Volver a Hoy sin terminar">
          <Icon name="down" />
        </button>
        <p class="glass">{clock((time - active.start) / 1000)}</p>
        <button
          class="pill glass"
          onClick={() => {
            update('active', () => null)
            go('/')
          }}
        >
          Salir
        </button>
      </header>
      <h1>¿Por dónde empiezas?</h1>
      <p class="hint">Marca uno o varios. Luego puedes añadir más con el botón + de abajo.</p>
      <Picker taken={[]} onAdd={addToday} />
    </main>
  )
}

type Panel = 'swap' | 'form' | 'add' | 'end' | null

function Running({ active }: { active: Active }) {
  const [panel, setPanel] = useState<Panel>(null)
  const [mistake, setMistake] = useState(-1)
  const [edit, setEdit] = useState<number | null>(null)
  const [draft, setDraft] = useState<Partial<SetLog> & { key: string }>({ key: '' })

  const item = active.items[active.at]
  const { plan } = item
  const e = exercise(plan.ex)
  const advice = adviceFor(plan)
  const last = lastSets(state.sessions, plan.ex)
  const at = edit ?? item.sets.length
  const key = `${active.at}:${plan.ex}:${at}`
  const base: SetLog =
    edit !== null
      ? item.sets[edit]
      : { kg: item.sets.at(-1)?.kg ?? advice.kg, n: (advice.tone === 'new' ? item.sets.at(-1)?.n : undefined) ?? advice.goal[at] ?? item.sets.at(-1)?.n ?? plan.min }
  const own = draft.key === key ? draft : null
  const value: SetLog = { kg: own?.kg ?? base.kg, n: own?.n ?? base.n }
  const put = (part: Partial<SetLog>) => setDraft({ ...(own ?? {}), ...part, key })
  const free = active.dayId === FREE.id
  const left = active.items.reduce((sum, i) => sum + Math.max(0, i.plan.sets - i.sets.length), 0)

  useEffect(() => {
    setEdit(null)
    setMistake(-1)
  }, [active.at, plan.ex])

  const move = (to: number) => change((a) => void (a.at = Math.max(0, Math.min(a.items.length - 1, to))))

  function done() {
    unlock()
    if (value.n <= 0) return
    if (edit !== null) {
      change((a) => void (a.items[a.at].sets[edit] = value))
      setEdit(null)
      return
    }
    change((a) => {
      const now = a.items[a.at]
      now.sets.push(value)
      const full = now.sets.length >= now.plan.sets
      const next = full ? following(a) : a.at
      const from = Date.now()
      // In a free workout there is always something after this, so it rests too.
      a.rest = now.plan.rest && (next !== null || free) ? { from, until: from + now.plan.rest * 1000 } : null
      if (next !== null) a.at = next
    })
    if (left === 1) setPanel(free ? 'add' : 'end')
  }

  function removeSet() {
    change((a) => void a.items[a.at].sets.splice(edit!, 1))
    setEdit(null)
  }

  const resting = active.rest && edit === null
  const time = useNow(true, 1000)
  return (
    <main class="workout" data-rest={resting ? true : undefined}>
      <header class="bar">
        <button class="round glass" onClick={() => go('/')} aria-label="Volver a Hoy sin terminar">
          <Icon name="down" />
        </button>
        <p class="glass">{clock((time - active.start) / 1000)}</p>
        <button class="pill glass" onClick={() => setPanel('end')}>
          Terminar
        </button>
      </header>

      <Stage id={plan.ex} mistake={e?.mistakes[mistake] ?? null} wrong={mistake >= 0}>
        <button class="pill glass" onClick={() => setPanel('form')}>
          Técnica
        </button>
        <button class="pill glass" onClick={() => setPanel('swap')}>
          Cambiar
        </button>
      </Stage>

      <section class="now">
        <h1>{nameOf(plan.ex)}</h1>
        <p class="target">
          {target(plan)}
          {last && <span> · antes {setsText(plan, last)}</span>}
        </p>
        <p class={`advice ${advice.tone}`}>
          {advice.tone === 'up' && <Icon name="up" />}
          {advice.tone === 'down' && <Icon name="down" />}
          {advice.text}
        </p>
        {(plan.note || state.notes[plan.ex]) && <p class="note">{[plan.note, state.notes[plan.ex]].filter(Boolean).join(' ')}</p>}
        <ol class="sets" aria-label="Series">
          {Array.from({ length: Math.max(plan.sets, item.sets.length + (item.sets.length >= plan.sets ? 1 : 0)) }, (_, i) => {
            const set = item.sets[i]
            const extra = !set && i >= plan.sets
            return (
              <li key={i}>
                <button
                  data-done={set ? true : undefined}
                  aria-current={i === at && !resting ? 'step' : undefined}
                  disabled={!set && i !== item.sets.length}
                  onClick={() => {
                    setEdit(set ? i : null)
                    if (!set) change((a) => void (a.rest = null))
                  }}
                  aria-label={set ? `Serie ${i + 1}: ${setText(plan, set)}. Corregir` : extra ? 'Añadir una serie' : `Serie ${i + 1}`}
                >
                  {set ? setText(plan, set) : extra ? <Icon name="plus" /> : i + 1}
                </button>
              </li>
            )
          })}
        </ol>
      </section>

      {resting ? (
        <RestPanel active={active} next={value} plan={plan} set={at + 1} />
      ) : (
        <section class="panel">
          <div class="steppers">
            {plan.unit === 'reps' && (
              <Stepper label={perHand(plan.ex) ? 'Kilos por mano' : 'Kilos'} value={value.kg} step={plan.step || 2.5} onChange={(kg) => put({ kg })} />
            )}
            <Stepper
              label={plan.unit === 'reps' ? (plan.side ? 'Reps por lado' : 'Repeticiones') : plan.unit === 'seg' ? 'Segundos' : 'Minutos'}
              value={value.n}
              step={plan.unit === 'seg' ? 5 : 1}
              onChange={(n) => put({ n: Math.round(n) })}
            />
          </div>
          {edit !== null ? (
            <div class="row">
              <button class="big quiet" onClick={removeSet}>
                Borrar
              </button>
              <button class="big" onClick={done} disabled={value.n <= 0}>
                Guardar serie {edit + 1}
              </button>
            </div>
          ) : plan.unit === 'seg' ? (
            <Hold key={key} seconds={value.n} sides={plan.side ? 2 : 1} onDone={done} />
          ) : (
            <button class="big" onClick={done} disabled={value.n <= 0}>
              <Icon name="check" /> {plan.sets === 1 ? 'Hecho' : `Serie ${at + 1} hecha`}
              {plan.unit === 'reps' && plan.step > 0 && !value.kg && ', sin peso'}
            </button>
          )}
        </section>
      )}

      <Strip active={active} onPick={move} onAdd={() => setPanel('add')} />

      {panel === 'form' && e && (
        <Sheet title="Técnica" onClose={() => setPanel(null)}>
          {plan.note && <p class="cue">{plan.note}</p>}
          <p class="hint">Toca un error para verlo en el cuerpo.</p>
          <ul class="lines">
            {e.mistakes.map((m, i) => (
              <li key={m.id}>
                <button
                  aria-current={i === mistake ? 'true' : undefined}
                  onClick={() => {
                    setMistake(i === mistake ? -1 : i)
                    setPanel(null)
                  }}
                >
                  <b>{m.label}</b>
                  {i === mistake && <span>Viéndolo ahora. Toca para volver a la técnica correcta.</span>}
                </button>
              </li>
            ))}
          </ul>
          <Note ex={plan.ex} />
        </Sheet>
      )}
      {panel === 'swap' && <Swap active={active} onClose={() => setPanel(null)} />}
      {panel === 'add' && (
        <Sheet title={left ? 'Añadir ejercicio' : '¿Qué más haces?'} onClose={() => setPanel(null)}>
          {!left && (
            <button class="big quiet" onClick={() => setPanel('end')}>
              Nada más, terminar
            </button>
          )}
          <Picker
            taken={active.items.map((i) => i.plan.ex)}
            onAdd={(ids) => {
              addToday(ids)
              setPanel(null)
            }}
          />
        </Sheet>
      )}
      {panel === 'end' && <End active={active} left={left} onClose={() => setPanel(null)} />}
    </main>
  )
}

/** Notes such as the height of the seat. They show up every time the exercise comes back. */
export function Note({ ex }: { ex: string }) {
  return (
    <label class="field">
      <span>Tus notas (asiento, agarre…)</span>
      <textarea
        rows={2}
        value={state.notes[ex] ?? ''}
        onChange={(e) => {
          const text = e.currentTarget.value.trim()
          update('notes', (notes) => {
            if (text) notes[ex] = text
            else delete notes[ex]
          })
        }}
      />
    </label>
  )
}

function RestPanel({ active, plan, next, set }: { active: Active; plan: PlanItem; next: SetLog; set: number }) {
  const now = useNow(true)
  const { from, until } = active.rest!
  const shift = (seconds: number) =>
    change((a) => {
      if (a.rest) a.rest.until = Math.max(Date.now(), a.rest.until + seconds * 1000)
    })
  const part = Math.max(0, Math.min(1, (until - now) / Math.max(1, until - from)))
  return (
    <section class="panel rest">
      <Dial part={part} text={clock((until - now) / 1000)} />
      <p class="rest-next">
        Luego {nameOf(plan.ex).replace(/^./, (c) => c.toLowerCase())}, {plan.sets > 1 ? `serie ${set}, ` : ''}
        {setText(plan, next)}
        {plan.unit === 'reps' && !next.kg && ' repeticiones'}
      </p>
      <div class="row">
        <button class="glass" onClick={() => shift(-15)}>−15 s</button>
        <button class="glass" onClick={() => shift(15)}>+15 s</button>
        <button class="skip" onClick={() => change((a) => void (a.rest = null))}>
          Seguir ya
        </button>
      </div>
    </section>
  )
}

const TICKS = 61

/** Half a clock. The marks go out as the rest runs. */
function Dial({ part, text }: { part: number; text: string }) {
  return (
    <div class="dial">
      <svg viewBox="0 0 300 158" aria-hidden="true">
        {Array.from({ length: TICKS }, (_, i) => {
          const angle = Math.PI * (1 - i / (TICKS - 1))
          const [c, s] = [Math.cos(angle), Math.sin(angle)]
          const inner = i % 10 ? 126 : 118
          return <line key={i} data-on={i / (TICKS - 1) < part || undefined} x1={150 + inner * c} y1={150 - inner * s} x2={150 + 144 * c} y2={150 - 144 * s} />
        })}
      </svg>
      <p>Descanso</p>
      <p class="rest-time" role="timer">
        {text}
      </p>
    </div>
  )
}

/** Counts a held position down, one side after the other. */
function Hold({ seconds, sides, onDone }: { seconds: number; sides: number; onDone: () => void }) {
  const [side, setSide] = useState(1)
  const [until, setUntil] = useState(0)
  const now = useNow(until > 0)
  useEffect(() => {
    if (!until) return
    const id = setTimeout(() => {
      beep(side === sides ? 2 : 1)
      setUntil(0)
      if (side === sides) onDone()
      else setSide(side + 1)
    }, until - Date.now())
    return () => clearTimeout(id)
  }, [until])
  const which = sides > 1 ? ` lado ${side}` : ''
  return (
    <div class="row">
      <button class="big quiet" onClick={onDone} disabled={seconds <= 0}>
        Hecha
      </button>
      <button
        class="big"
        disabled={seconds <= 0}
        onClick={() => {
          unlock()
          setUntil(until ? 0 : Date.now() + seconds * 1000)
        }}
      >
        {until ? `${clock((until - now) / 1000)} Parar` : `Empezar${which}`}
      </button>
    </div>
  )
}

function Swap({ active, onClose }: { active: Active; onClose: () => void }) {
  const [always, setAlways] = useState(false)
  const { plan, sets } = active.items[active.at]
  const own = state.days.some((d) => d.id === active.dayId && d.items.some((i) => i.ex === plan.ex))
  function choose(id: string) {
    const next = swap(plan, id)
    change((a) => {
      // Sets that are done stay with the exercise they were done with.
      if (sets.length) {
        a.items[a.at].plan.sets = sets.length
        a.items.splice(++a.at, 0, { plan: { ...next, sets: Math.max(1, plan.sets - sets.length) }, sets: [] })
      } else a.items[a.at].plan = next
      a.rest = null
    })
    if (always) swapInRoutine(plan.ex, id, active.dayId)
    onClose()
  }
  return (
    <SwapSheet
      id={plan.ex}
      chosen={plan.alts}
      taken={active.items.map((i) => i.plan.ex)}
      onChoose={choose}
      onClose={onClose}
      foot={
        !sets.length && (
          <button
            class="text danger"
            onClick={() => {
              onClose()
              dropToday(active.at)
            }}
          >
            Quitarlo del entreno de hoy
          </button>
        )
      }
    >
      {own && (
        <label class="tick">
          <input type="checkbox" checked={always} onChange={(e) => setAlways(e.currentTarget.checked)} />
          Cambiarlo también en mi rutina
        </label>
      )}
    </SwapSheet>
  )
}

function End({ active, left, onClose }: { active: Active; left: number; onClose: () => void }) {
  const [back, setBack] = useState<Back>()
  const [note, setNote] = useState('')
  const [sure, setSure] = useState(false)
  const session = finished(active)
  const sets = session.items.reduce((sum, i) => sum + i.sets.length, 0)
  const best = records(state.sessions, session)
  const discard = () => {
    update('active', () => null)
    go('/')
  }
  return (
    <Sheet title={active.dayId === FREE.id ? 'Entreno libre' : left ? 'Terminar antes' : 'Entreno completo'} onClose={onClose}>
      {sets === 0 ? (
        <>
          <p>No has apuntado ninguna serie, así que no hay nada que guardar.</p>
          <button class="big" onClick={discard}>
            Salir sin guardar
          </button>
        </>
      ) : (
        <>
          <BodyMap levels={effort({ sessions: [session] })} label="Músculos trabajados" />
          <dl class="stats">
            <div>
              <dt>Duración</dt>
              <dd>{Math.max(1, Math.round((session.end - session.start) / 60_000))} min</dd>
            </div>
            <div>
              <dt>Series</dt>
              <dd>{sets}</dd>
            </div>
            <div>
              <dt>Récords</dt>
              <dd>{best.length}</dd>
            </div>
          </dl>
          {left > 0 && active.dayId !== FREE.id && <p class="hint">Quedan {left} {left === 1 ? 'serie' : 'series'} sin hacer.</p>}
          {best.length > 0 && (
            <ul class="records">
              {best.map(({ ex, set }) => (
                <li key={ex}>
                  <Mini id={ex} />
                  <b>{nameOf(ex)}</b>
                  <span>Récord: {setText(session.items.find((i) => i.plan.ex === ex)!.plan, set)}</span>
                </li>
              ))}
            </ul>
          )}
          <p class="ask">¿Cómo está la espalda?</p>
          <Choice<Back> label="Espalda" value={back} onChange={setBack} options={[[0, 'Bien'], [1, 'Cargada'], [2, 'Con dolor']]} />
          {back === 2 && (
            <p class="cue">
              La próxima vez la app no te propondrá subir peso en pierna ni glúteo. Si el dolor baja por la pierna, notas hormigueo o pierdes fuerza, para y ve a un médico.
            </p>
          )}
          <label class="field">
            <span>Nota (opcional)</span>
            <textarea rows={2} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
          </label>
          <button
            class="big light"
            onClick={() => {
              finish({ ...session, back, note: note.trim() || undefined })
              go(`/sesion/${session.id}`)
            }}
          >
            Guardar entreno
          </button>
          <button class="text danger" onClick={() => (sure ? discard() : setSure(true))}>
            {sure ? `Sí, borrar ${sets} ${sets === 1 ? 'serie' : 'series'}` : 'Descartar entreno'}
          </button>
        </>
      )}
    </Sheet>
  )
}

/** Keeps the screen on, where the browser can. */
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    let gone = false
    const ask = async () => {
      if (document.visibilityState !== 'visible' || !navigator.wakeLock) return
      try {
        lock = await navigator.wakeLock.request('screen')
        if (gone) void lock.release()
      } catch {
        // The phone may refuse, for example with little battery.
      }
    }
    void ask()
    document.addEventListener('visibilitychange', ask)
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', ask)
      void lock?.release()
    }
  }, [])
}
