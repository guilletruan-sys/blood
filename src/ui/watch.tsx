import { useState } from 'preact/hooks'
import { nameOf } from '../catalog'
import { num } from '../coach'
import { state, update } from '../store'
import { match, readWatch, type Found, type Match } from '../watch'
import { Icon, longDate, Mini, Sheet } from './kit'

/** Reads what the shortcut copied. Safari shows its own button to paste. */
const pasted = () => navigator.clipboard?.readText?.().catch(() => '') ?? Promise.resolve('')

/** Brings the workouts of the Apple Watch. */
export function WatchButton({ tile }: { tile?: boolean }) {
  const [text, setText] = useState<string | null>(null)
  const read = async () => setText(await pasted())
  return (
    <>
      {tile ? (
        <button class="box tile" onClick={read}>
          <span>Apple Watch</span>
          <b>Traer del reloj</b>
          <Icon name="watch" />
        </button>
      ) : (
        <button class="big quiet" onClick={read}>
          <Icon name="watch" /> Traer del reloj
        </button>
      )}
      {text !== null && (
        <Sheet title="Traer del reloj" onClose={() => setText(null)}>
          <Import key={text} text={text} onText={setText} onClose={() => setText(null)} />
        </Sheet>
      )}
    </>
  )
}

function Import({ text, onText, onClose }: { text: string; onText: (text: string) => void; onClose: () => void }) {
  const [found] = useState(() => readWatch(text))
  if (found) return <Choose found={found} onClose={onClose} />
  return (
    <>
      <p>En el iPhone, ejecuta el atajo «Reloj a Blood». Cuando avise de que ha copiado los entrenos, vuelve aquí y pega.</p>
      {text.trim() && (
        <p class="cue" role="alert">
          Lo que hay copiado no son entrenos del atajo.
        </p>
      )}
      <button class="big light" onClick={async () => onText(await pasted())}>
        Pegar
      </button>
      <label class="field">
        <span>O pégalo aquí</span>
        <textarea rows={2} autoComplete="off" onInput={(e) => readWatch(e.currentTarget.value) && onText(e.currentTarget.value)} />
      </label>
      <p class="hint">
        ¿Es la primera vez? <a href="https://github.com/guilletruan-sys/blood#apple-watch">Cómo instalar el atajo</a>
      </p>
    </>
  )
}

const about = ({ found }: Match) =>
  [`${Math.max(1, Math.round((found.end - found.start) / 60_000))} min`, found.kcal && `${num(found.kcal, 0)} kcal`, found.km && `${num(found.km)} km`].filter(Boolean).join(', ')

function Choose({ found, onClose }: { found: Found[]; onClose: () => void }) {
  const [{ list }] = useState(() => match(found, state.sessions))
  const seen = state.prefs.watch ?? 0
  const fit = list.filter((m) => m.kind === 'new' || m.kind === 'join')
  // One deleted before, or left out, does not come back by itself.
  const [off, setOff] = useState(() => fit.filter((m) => m.kind === 'new' && m.found.start <= seen).map((m) => m.found.start))
  const alone = list.filter((m) => m.kind === 'alone')
  const already = list.filter((m) => m.kind === 'known').length
  const other = [...new Set(list.filter((m) => m.kind === 'other').map((m) => m.found.type))]
  const chosen = fit.filter((m) => !off.includes(m.found.start))

  function save() {
    const { sessions } = match(
      chosen.map((m) => m.found),
      state.sessions,
    )
    update('sessions', () => sessions)
    update('prefs', (p) => void (p.watch = Math.max(seen, ...found.map((f) => f.start))))
    onClose()
  }

  return (
    <>
      {fit.length === 0 && <p>{already ? 'Todo lo del reloj ya está en Blood.' : 'No hay entrenos del reloj para añadir.'}</p>}
      {fit.length > 0 && (
        <ul class="rows">
          {fit.map((m) => {
            const on = !off.includes(m.found.start)
            const { items, dayName } = m.session!
            const cardio = items.length === 1
            return (
              <li key={m.found.start}>
                <button aria-pressed={on} onClick={() => setOff(on ? [...off, m.found.start] : off.filter((s) => s !== m.found.start))}>
                  <Mini id={items[0].plan.ex} />
                  <b>{cardio ? nameOf(items[0].plan.ex) : dayName}</b>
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
      {alone.length > 0 && (
        <p class="hint">
          Pesas sin apuntar en Blood: {alone.map((m) => `${longDate(m.found.start).toLowerCase()} (${about(m)})`).join('; ')}. El reloj no sabe qué ejercicios hiciste: toca ese día en el calendario, apúntalo y vuelve a traerlo.
        </p>
      )}
      {other.length > 0 && <p class="hint">Blood no guarda estos tipos: {other.join(', ')}.</p>}
      {fit.length > 0 && already > 0 && <p class="hint">{already === 1 ? 'Otro ya estaba.' : `Otros ${already} ya estaban.`}</p>}
      {fit.length > 0 && (
        <div class="foot">
          <button class="big light" disabled={!chosen.length} onClick={save}>
            {chosen.length ? `Guardar ${chosen.length} ${chosen.length === 1 ? 'entreno' : 'entrenos'}` : 'Elige alguno'}
          </button>
        </div>
      )}
    </>
  )
}
