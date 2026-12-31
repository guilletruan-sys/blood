import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { DATA, exercise } from '../catalog'
import type { ExercisePlayer, Mistake } from '../player'
import { state } from '../store'
import { EMBER, Icon, Mini } from './kit'

/** The body stops by itself after a while: a workout is long and drawing it uses the battery. */
const LOOP = 25_000

let shared: Promise<{ player: ExercisePlayer; canvas: HTMLCanvasElement }> | null = null
let onMuscle: (muscle: number) => void = () => {}

/** One player for the whole app. A phone allows few drawing contexts. */
function getPlayer() {
  shared ??= import('../player').then(({ ExercisePlayer }) => {
    const canvas = document.createElement('canvas')
    const player = new ExercisePlayer(canvas, { data: DATA, accent: EMBER, rim: 0xa9c4e6, onMuscle: (m) => onMuscle(m) })
    return { player, canvas }
  })
  shared.catch(() => (shared = null))
  return shared
}

interface Props {
  id: string
  /** 0 shows the whole machine, 1 only the body. */
  focus?: number
  /** Only the picture, without buttons or turning. */
  still?: boolean
  mistake?: Mistake | null
  wrong?: boolean
  muscle?: number
  onMuscle?: (muscle: number) => void
  children?: ComponentChildren
}

export function Stage({ id, focus = 0.55, still = false, mistake = null, wrong = false, muscle = 0, onMuscle: pick, children }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const [player, setPlayer] = useState<ExercisePlayer | null>(null)
  const [ready, setReady] = useState('')
  const [error, setError] = useState(false)
  const [playing, setPlaying] = useState(true)
  const [slow, setSlow] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const sex = state.prefs.sex ?? 'male'
  const e = exercise(id)

  useEffect(() => {
    onMuscle = pick ?? (() => {})
  }, [pick])

  useEffect(() => {
    let gone = false
    let canvas: HTMLCanvasElement | undefined
    let owner: ExercisePlayer | undefined
    const again = () => setAttempt((n) => n + 1)
    getPlayer().then(
      (it) => {
        if (gone) return
        canvas = it.canvas
        owner = it.player
        canvas.setAttribute('aria-label', 'Ejercicio en 3D. Arrastra para girar el cuerpo.')
        canvas.setAttribute('role', 'img')
        canvas.addEventListener('webglcontextrestored', again)
        host.current?.prepend(canvas)
        setPlayer(owner)
      },
      () => !gone && setError(true),
    )
    return () => {
      gone = true
      owner?.pause()
      canvas?.removeEventListener('webglcontextrestored', again)
      if (canvas?.parentElement === host.current) canvas?.remove()
    }
  }, [])

  useEffect(() => {
    if (!player || !e) return
    let gone = false
    setReady('')
    setError(false)
    player.focus = focus
    player.load(id, sex, e.muscles.map((m) => m.share)).then(
      (done) => {
        if (gone || !done) return
        setReady(id)
        setPlaying(true)
      },
      (reason) => {
        if (gone || (reason instanceof DOMException && reason.name === 'AbortError')) return
        console.error(reason)
        setError(true)
      },
    )
    return () => {
      gone = true
    }
  }, [player, id, sex, attempt])

  useEffect(() => {
    if (player && ready) player.compare(mistake, wrong)
  }, [player, ready, mistake?.id, wrong])

  useEffect(() => {
    if (player && ready) player.select(muscle)
  }, [player, ready, muscle])

  useEffect(() => {
    if (player) player.speed = slow ? 0.4 : 1
  }, [player, slow])

  useEffect(() => {
    if (!player || !ready) return
    if (!playing) return player.pause()
    player.play()
    const id = setTimeout(() => setPlaying(false), LOOP)
    return () => clearTimeout(id)
  }, [player, ready, playing, mistake?.id, wrong, slow])

  return (
    <div class="stage" ref={host} data-ready={ready === id || undefined} data-still={still || undefined}>
      {error ? (
        <p class="stage-note" role="alert">
          No se ha podido cargar el 3D. Sin conexión solo se ven los ejercicios guardados.
          <button class="text" onClick={() => location.reload()}>
            Reintentar
          </button>
        </p>
      ) : (
        <Mini id={id} />
      )}
      {!still && (
      <div class="stage-tools">
        <button class="round glass" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pausar' : 'Reproducir'}>
          <Icon name={playing ? 'pause' : 'play'} />
        </button>
        <button class="pill glass" aria-pressed={slow} onClick={() => (setSlow(!slow), setPlaying(true))}>
          Lento
        </button>
        {children}
      </div>
      )}
    </div>
  )
}
