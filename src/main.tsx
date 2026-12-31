import '@fontsource-variable/mona-sans/standard.css'
import './style.css'
import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { loadCatalog } from './catalog'
import { go, useRoute } from './router'
import { beep } from './sound'
import { failed, update, useStore } from './store'
import { EditPage } from './ui/edit'
import { History } from './ui/history'
import { Home } from './ui/home'
import { Icon } from './ui/kit'
import { ExercisePage, Library } from './ui/library'
import { Progress, SessionPage } from './ui/progress'
import { DayPage, Routine } from './ui/routine'
import { Settings } from './ui/settings'
import { Workout } from './ui/workout'
import { keepFresh, useReady } from './updates'

const TABS = [
  ['', 'today', 'Hoy'],
  ['ejercicios', 'body', 'Ejercicios'],
  ['progreso', 'chart', 'Progreso'],
  ['rutina', 'plan', 'Rutina'],
] as const

const PARENT: Record<string, string> = { ejercicio: 'ejercicios', sesion: 'progreso', historial: 'progreso', ajustes: '' }

function App() {
  const route = useRoute()
  const [page = '', id, more] = route
  const rest = route.slice(1).join('/')
  const { active } = useStore()
  const ready = useReady()
  const [loaded, setLoaded] = useState<'wait' | 'yes' | 'no'>('wait')

  const load = () => {
    setLoaded('wait')
    loadCatalog().then(
      () => setLoaded('yes'),
      (error) => {
        console.error(error)
        setLoaded('no')
      },
    )
  }
  useEffect(load, [])

  // The rest ends here, so that it also ends while looking at another screen.
  const until = active?.rest?.until
  useEffect(() => {
    if (!until) return
    const id = setTimeout(() => {
      if (Date.now() - until < 3000) beep()
      update('active', (a) => {
        if (a) a.rest = null
      })
    }, Math.max(0, until - Date.now()))
    return () => clearTimeout(id)
  }, [until])

  if (loaded === 'no') {
    return (
      <main class="page">
        <h1>No se han podido cargar los ejercicios</h1>
        <p>Tus datos siguen guardados. Comprueba la conexión y vuelve a intentarlo.</p>
        <button class="big" onClick={load}>
          Reintentar
        </button>
      </main>
    )
  }
  if (loaded === 'wait') return <main class="page" aria-busy="true" />

  const tab = PARENT[page] ?? page
  return (
    <>
      {failed && (
        <p class="alarm" role="alert">
          No se puede guardar en este dispositivo. Libera espacio o sal del modo privado.
        </p>
      )}
      {ready && page !== 'entreno' && page !== 'editar' && (
        <button class="fresh" onClick={() => location.reload()}>
          Hay una versión nueva <b>Actualizar</b>
        </button>
      )}
      {page === '' && <Home />}
      {page === 'entreno' && <Workout />}
      {page === 'ejercicios' && <Library key={id} day={id} />}
      {page === 'ejercicio' && id && <ExercisePage key={id} id={id} day={more} />}
      {page === 'progreso' && <Progress />}
      {page === 'sesion' && id && <SessionPage key={id} id={id} />}
      {page === 'historial' && <History />}
      {page === 'editar' && id && <EditPage key={rest} id={rest} />}
      {page === 'rutina' && (id ? <DayPage key={id} id={id} /> : <Routine />)}
      {page === 'ajustes' && <Settings />}
      {page !== 'entreno' && page !== 'editar' && (
        <nav class="tabs glass" aria-label="Secciones">
          {TABS.map(([path, icon, text]) => (
            <button key={path} aria-current={tab === path ? 'page' : undefined} onClick={() => go(`/${path}`)}>
              <Icon name={icon} />
              <span>{text}</span>
            </button>
          ))}
        </nav>
      )}
    </>
  )
}

render(<App />, document.getElementById('app')!)

void keepFresh()
