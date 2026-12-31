import { useRef, useState } from 'preact/hooks'
import { DATA } from '../catalog'
import { localDay } from '../coach'
import type { State } from '../model'
import type { Sex } from '../player/asset'
import { back } from '../router'
import { backup, parseBackup, restore, update, useStore } from '../store'
import { checkNow } from '../updates'
import { Offline } from './home'
import { Choice, Icon, Logo, Sheet } from './kit'

export function Settings() {
  const { prefs, sessions } = useStore()
  const file = useRef<HTMLInputElement>(null)
  const [incoming, setIncoming] = useState<State | null>(null)
  const [message, setMessage] = useState('')
  const [fresh, setFresh] = useState('')

  async function save() {
    const name = `blood-${localDay(Date.now())}.json`
    const copy = new File([backup()], name, { type: 'application/json' })
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [copy] })) {
      try {
        await navigator.share({ files: [copy] })
        return
      } catch (error) {
        if ((error as Error).name === 'AbortError') return
      }
    }
    const link = document.createElement('a')
    link.href = URL.createObjectURL(copy)
    link.download = name
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
  }

  async function open(input: HTMLInputElement) {
    const chosen = input.files?.[0]
    input.value = ''
    if (!chosen) return
    setMessage('')
    try {
      setIncoming(parseBackup(await chosen.text()))
    } catch {
      setMessage('Ese archivo no es una copia de esta app. No se ha cambiado nada.')
    }
  }

  return (
    <main class="page">
      <header class="top">
        <button class="round glass" onClick={() => back('/')} aria-label="Volver">
          <Icon name="back" />
        </button>
        <h1>Ajustes</h1>
      </header>
      <section class="box">
        <h2>Cuerpo en 3D</h2>
        <Choice<Sex> label="Cuerpo" value={prefs.sex ?? undefined} onChange={(sex) => update('prefs', (p) => void (p.sex = sex))} options={[['male', 'Hombre'], ['female', 'Mujer']]} />
      </section>
      <section class="box">
        <h2>Entreno</h2>
        <label class="tick">
          <input type="checkbox" checked={prefs.careBack} onChange={(e) => update('prefs', (p) => void (p.careBack = e.currentTarget.checked))} />
          Avisar de los ejercicios que exigen a la lumbar
        </label>
        <label class="tick">
          <input type="checkbox" checked={prefs.sound} onChange={(e) => update('prefs', (p) => void (p.sound = e.currentTarget.checked))} />
          Pitido al acabar el descanso
        </label>
      </section>
      <section class="box">
        <h2>Sin conexión</h2>
        <Offline always />
      </section>
      <section class="box">
        <h2>Copia de seguridad</h2>
        <p class="hint">Tus datos solo están en este dispositivo. Guarda una copia de vez en cuando.</p>
        <div class="row">
          <button class="big light" onClick={save}>
            Guardar copia
          </button>
          <button class="big quiet" onClick={() => file.current?.click()}>
            Recuperar copia
          </button>
        </div>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => open(e.currentTarget)} />
        {message && <p class="cue" role="alert">{message}</p>}
      </section>
      <section class="box">
        <h2>Créditos</h2>
        <p class="hint">
          Ejercicios en 3D de <a href="https://github.com/cihataykas/talktofit-3d-exercises">TalktoFit 3D Exercises</a>, de Mustafa Cihat Aykaş (<a href={`${DATA}/LICENSE.txt`}>licencia MIT</a>). Máquinas de{' '}
          <a href="https://github.com/devteamdrew/gym3d">gym3d</a>, de devteamdrew (<a href={`${DATA}/equipment/gym3d-LICENSE.txt`}>licencia MIT</a>). Esta app orienta, pero no sustituye a un médico ni a un fisioterapeuta.
        </p>
      </section>
      <section class="about">
        <Logo />
        <p class="hint">Versión del {new Date(import.meta.env.BUILT).toLocaleString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</p>
        <button
          class="text"
          onClick={async () => {
            setFresh('Buscando…')
            setFresh(await checkNow())
          }}
        >
          Buscar una versión nueva
        </button>
        {fresh && (
          <p class="hint" role="status">
            {fresh}
          </p>
        )}
      </section>
      {incoming && (
        <Sheet title="Recuperar copia" onClose={() => setIncoming(null)}>
          <p>
            La copia tiene {incoming.sessions.length} entrenos. Sustituye a lo que hay ahora en este dispositivo: {sessions.length} entrenos, tu rutina y tus medidas.
          </p>
          <button
            class="big light"
            onClick={() => {
              restore(incoming)
              setIncoming(null)
              setMessage('Copia recuperada.')
            }}
          >
            Sustituir mis datos
          </button>
        </Sheet>
      )}
    </main>
  )
}
