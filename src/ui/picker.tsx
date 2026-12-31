import { useMemo, useState } from 'preact/hooks'
import { exercise, find, loadsBack, muscle, MUSCLES, WALK } from '../catalog'
import { byNeed } from '../coach'
import { state } from '../store'
import { Icon, Mini } from './kit'

export interface Query {
  text: string
  /** Name of a muscle, or nothing. */
  only: string
}

/** The search field and the row of muscles. */
export function Finder({ query, onChange }: { query: Query; onChange: (part: Partial<Query>) => void }) {
  return (
    <>
      <label class="search">
        <Icon name="search" />
        <input
          type="search"
          placeholder="Nombre, músculo o material"
          aria-label="Buscar ejercicios"
          autoComplete="off"
          enterKeyHint="search"
          value={query.text}
          onInput={(e) => onChange({ text: e.currentTarget.value })}
        />
      </label>
      <div class="slide" role="group" aria-label="Músculo">
        {[['', 'Todo'], ...Object.entries(MUSCLES)].map(([id, name]) => (
          <button key={id} class="pill" aria-pressed={query.only === id} onClick={() => onChange({ only: id })}>
            {name}
          </button>
        ))}
      </div>
    </>
  )
}

const LIMIT = 60

/** Marks one or more exercises for the workout. Without a search it offers the known ones. */
export function Picker({ taken, onAdd }: { taken: string[]; onAdd: (ids: string[]) => void }) {
  const [query, setQuery] = useState<Query>({ text: '', only: '' })
  const [marked, setMarked] = useState<string[]>([])
  const { active, sessions, days, prefs } = state
  const known = useMemo(() => {
    const all = active ? [...sessions, active] : sessions
    const used = [...days, ...sessions].flatMap((from) => from.items.map((i) => ('plan' in i ? i.plan.ex : i.ex)))
    return [WALK, ...byNeed([...new Set(used)].filter((id) => id !== WALK && exercise(id)), all, days, Date.now())]
  }, [])
  const searching = Boolean(query.text.trim() || query.only)
  const list = searching ? find(query.text, query.only) : known.map((id) => exercise(id)!)
  const toggle = (id: string) => setMarked(marked.includes(id) ? marked.filter((m) => m !== id) : [...marked, id])
  return (
    <>
      <Finder query={query} onChange={(part) => setQuery({ ...query, ...part })} />
      <p class="hint" role="status">
        {!searching
          ? 'Caminar y tus ejercicios, empezando por lo que menos has trabajado esta semana.'
          : list.length === 0
            ? 'No hay ejercicios con esa búsqueda. Prueba con el músculo o el material.'
            : list.length > LIMIT
              ? `Los ${LIMIT} primeros de ${list.length}. Escribe algo más para afinar.`
              : `${list.length} ${list.length === 1 ? 'ejercicio' : 'ejercicios'}`}
      </p>
      <ul class="rows">
        {list.slice(0, LIMIT).map((e) => {
          const at = marked.indexOf(e.id)
          return (
            <li key={e.id}>
              <button aria-pressed={at >= 0} disabled={taken.includes(e.id)} onClick={() => toggle(e.id)}>
                <Mini id={e.id} />
                <b>{e.name}</b>
                <span>
                  {taken.includes(e.id) ? 'Ya está en el entreno' : e.muscles.filter((m) => m.share >= 0.5).slice(0, 2).map((m) => muscle(m.name)).join(', ')}
                  {prefs.careBack && loadsBack(e) && <em class="back-tag">Lumbar</em>}
                </span>
                <i class="mark" aria-hidden="true">
                  {at >= 0 ? at + 1 : ''}
                </i>
              </button>
            </li>
          )
        })}
      </ul>
      {marked.length > 0 && (
        <div class="foot">
          <button class="big light" onClick={() => onAdd(marked)}>
            Añadir {marked.length === 1 ? 'ejercicio' : `${marked.length} ejercicios`}
          </button>
        </div>
      )}
    </>
  )
}
