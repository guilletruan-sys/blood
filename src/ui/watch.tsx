import { useState } from 'preact/hooks'
import { nameOf } from '../catalog'
import { num } from '../coach'
import { skip, state as store, update } from '../store'
import { match, readWatch, type Found, type Match } from '../watch'
import { Icon, letterOf, longDate, Mini, Sheet } from './kit'

/** Brings the workouts of the Apple Watch. */
export function WatchButton({ round }: { round?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      {round ? (
        <button class="round glass" onClick={() => setOpen(true)} aria-label="Traer del reloj">
          <Icon name="watch" />
        </button>
      ) : (
        <button class="big quiet" onClick={() => setOpen(true)}>
          <Icon name="watch" /> Traer del reloj
        </button>
      )}
      {open && (
        <Sheet title="Traer del reloj" onClose={() => setOpen(false)}>
          <Import onClose={() => setOpen(false)} />
        </Sheet>
      )}
    </>
  )
}

function Import({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState<string | null>(null)
  const [state, setState] = useState<'' | 'asking' | 'refused'>('')
  const found = text === null ? null : readWatch(text)
  if (found?.length) return <Choose found={found} onClose={onClose} />

  // Safari does not give what is copied until its own small button is touched.
  async function paste() {
    setState('asking')
    try {
      setText(await navigator.clipboard.readText())
      setState('')
    } catch {
      setState('refused')
    }
  }
  const lines = text?.trim().split('\n').length ?? 0
  return (
    <>
      <ol class="steps">
        <li>Ejecuta el atajo «Reloj a Blood» en el iPhone.</li>
        <li>Vuelve aquí y toca Pegar. El iPhone saca otro «Pegar» pequeño: tócalo también.</li>
      </ol>
      <div role="alert">
        {state === 'refused' && <p class="cue">El iPhone no ha dejado leer lo copiado. Mantén pulsado el recuadro de abajo y elige Pegar.</p>}
        {text !== null && !state && (
          <p class="cue">
            {!text.trim()
              ? 'No hay nada copiado. Ejecuta antes el atajo.'
              : !found
                ? 'Lo que hay copiado no son entrenos del atajo. Ejecútalo y vuelve sin copiar otra cosa.'
                : lines < 2
                  ? 'El atajo no ha encontrado ningún entreno. Mira en la app Salud, en tu perfil, Apps, que Actions pueda leer los entrenos.'
                  : 'Blood no entiende lo que ha copiado el atajo:'}
          </p>
        )}
        {found && lines > 1 && <pre class="cue copied">{text!.trim().slice(0, 600)}</pre>}
      </div>
      <button class="big light" onClick={paste}>
        {state === 'asking' ? 'Toca el «Pegar» pequeño' : 'Pegar'}
      </button>
      <label class="field">
        <span>O pégalo aquí</span>
        <textarea
          rows={2}
          autoComplete="off"
          onInput={(e) => {
            setState('')
            setText(e.currentTarget.value)
          }}
        />
      </label>
      <p class="hint">
        ¿Es la primera vez? <a href="https://github.com/guilletruan-sys/blood#apple-watch">Cómo instalar el atajo</a>
      </p>
    </>
  )
}

const fullDate = (time: number) => new Date(time).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })

const about = ({ found }: Match) =>
  [`${Math.max(1, Math.round((found.end - found.start) / 60_000))} min`, found.kcal && `${num(found.kcal, 0)} kcal`, found.km && `${num(found.km)} km`].filter(Boolean).join(', ')

function Choose({ found, onClose }: { found: Found[]; onClose: () => void }) {
  const [{ list }] = useState(() => match(found, store.sessions))
  const fit = list.filter((m) => m.kind === 'new' || m.kind === 'join')
  const [off, setOff] = useState(() => (store.prefs.skipped ?? []).filter((start) => fit.some((m) => m.found.start === start)))
  const already = list.length - fit.length - list.filter((m) => m.kind === 'other').length
  const other = [...new Set(list.filter((m) => m.kind === 'other').map((m) => m.found.type))]
  const chosen = fit.filter((m) => !off.includes(m.found.start))
  const bare = fit.some((m) => !m.session!.items.length)

  function save() {
    const { sessions } = match(
      chosen.map((m) => m.found),
      store.sessions,
    )
    update('sessions', () => sessions)
    skip(off)
    onClose()
  }

  return (
    <>
      <p class="hint">
        {found.length === 1 ? 'El atajo ha traído un entreno' : `El atajo ha traído ${found.length} entrenos`}, {found.length === 1 ? 'del' : 'desde el'} {fullDate(found[0].start)}.
        {already > 0 && ` ${already === 1 ? 'Uno ya estaba' : `${already} ya estaban`} en Blood.`}
      </p>
      {bare && <p class="hint">El reloj no sabe qué ejercicios hiciste en las pesas. Se guardan con su tiempo y sus calorías, y puedes añadir los ejercicios después.</p>}
      {fit.length > 0 && (
        <ul class="rows">
          {fit.map((m) => {
            const on = !off.includes(m.found.start)
            const { items, dayName } = m.session!
            return (
              <li key={m.found.start}>
                <button aria-pressed={on} onClick={() => setOff(on ? [...off, m.found.start] : off.filter((s) => s !== m.found.start))}>
                  {items.length ? <Mini id={items[0].plan.ex} /> : <i class="badge">{letterOf(dayName)}</i>}
                  <b>{items.length === 1 ? nameOf(items[0].plan.ex) : dayName}</b>
                  <span>
                    {longDate(m.found.start)}, {about(m)}
                    {m.kind === 'join' && '. Completa el que ya apuntaste'}
                  </span>
                  <i class="mark" aria-hidden="true">
                    {on && <Icon name="check" />}
                  </i>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {other.length > 0 && <p class="hint">Blood no guarda estos tipos: {other.join(', ')}.</p>}
      {fit.length > 0 ? (
        <div class="foot">
          <button class="big light" onClick={save}>
            {chosen.length ? `Guardar ${chosen.length} ${chosen.length === 1 ? 'entreno' : 'entrenos'}` : 'No guardar ninguno'}
          </button>
        </div>
      ) : (
        <p>{already ? 'No hay ninguno nuevo.' : 'No hay ninguno que añadir.'}</p>
      )}
    </>
  )
}
