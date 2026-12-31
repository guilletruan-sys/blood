import { useState } from 'preact/hooks'
import { exercise, find, GEAR, loadsBack, muscle } from '../catalog'
import { curve, num } from '../coach'
import { planFor } from '../plan'
import { back, go } from '../router'
import { similar } from '../similar'
import { state, swapInRoutine, update, useStore } from '../store'
import { LineChart } from './charts'
import { Choice, Icon, letterOf, Mini, Sheet } from './kit'
import { Finder, type Query } from './picker'
import { Stage } from './stage'
import { SwapSheet } from './swap'
import { Note } from './workout'

// The search stays when an exercise is closed.
let kept: Query = { text: '', only: '' }

export function Library({ day }: { day?: string }) {
  const { days, prefs } = useStore()
  const [query, setQuery] = useState(kept)
  const [limit, setLimit] = useState(60)
  const target = days.find((d) => d.id === day)
  const list = find(query.text, query.only)
  const change = (part: Partial<Query>) => {
    kept = { ...query, ...part }
    setQuery(kept)
    setLimit(60)
  }
  return (
    <main class="page">
      <header class="top">
        {target && (
          <button class="round glass" onClick={() => go(`/rutina/${target.id}`)} aria-label="Volver a la rutina">
            <Icon name="back" />
          </button>
        )}
        <h1>{target ? `Añadir a ${target.name}` : 'Ejercicios'}</h1>
      </header>
      <Finder query={query} onChange={change} />
      <p class="hint" role="status">
        {list.length === 0 ? 'No hay ejercicios con esa búsqueda. Prueba con el músculo o el material.' : `${list.length} ${list.length === 1 ? 'ejercicio' : 'ejercicios'}`}
      </p>
      <ul class="grid">
        {list.slice(0, limit).map((e) => (
          <li key={e.id}>
            <button onClick={() => go(target ? `/ejercicio/${e.id}/${target.id}` : `/ejercicio/${e.id}`)}>
              <Mini id={e.id} />
              <b>{e.name}</b>
              <span>{e.muscles.filter((m) => m.share >= 0.5).slice(0, 2).map((m) => muscle(m.name)).join(', ')}</span>
              {prefs.careBack && loadsBack(e) && <em class="back-tag">Lumbar</em>}
            </button>
          </li>
        ))}
      </ul>
      {list.length > limit && (
        <button class="big quiet" onClick={() => setLimit(limit + 100)}>
          Ver más
        </button>
      )}
    </main>
  )
}

export function ExercisePage({ id, day }: { id: string; day?: string }) {
  const { days, sessions, prefs } = useStore()
  const [muscleAt, setMuscle] = useState(0)
  const [mistake, setMistake] = useState(0)
  const [form, setForm] = useState<'all' | 'good' | 'wrong'>('all')
  const [adding, setAdding] = useState(false)
  const [swapping, setSwapping] = useState(false)
  const e = exercise(id)
  if (!e) {
    return (
      <main class="page">
        <p>Ese ejercicio no existe.</p>
        <button class="big" onClick={() => go('/ejercicios')}>
          Ver ejercicios
        </button>
      </main>
    )
  }
  const { metric, points } = curve(sessions, id)
  const target = days.find((d) => d.id === day)
  const inDays = days.filter((d) => d.items.some((i) => i.ex === id))
  const add = (to: string) => {
    update('days', (all) => void all.find((d) => d.id === to)?.items.push(planFor(id)))
    go(`/rutina/${to}`)
  }
  const pick = (n: number) => {
    setMuscle(n === muscleAt ? 0 : n)
    setForm('all')
  }
  return (
    <main class="page exercise">
      <div class="hero">
        <Stage id={id} muscle={muscleAt} mistake={form === 'all' ? null : e.mistakes[mistake]} wrong={form === 'wrong'} onMuscle={pick} />
        <button class="round glass" onClick={() => back('/ejercicios')} aria-label="Volver">
          <Icon name="back" />
        </button>
      </div>
      <h1>{e.name}</h1>
      {prefs.careBack && loadsBack(e) && <p class="cue warn"><Icon name="alert" /> Exige bastante a la zona lumbar. Hay opciones más suaves para los mismos músculos.</p>}
      <h2 class="head">Músculos</h2>
      <div class="chips">
        {e.muscles.map((m, i) => (
          <button key={i} class="pill" aria-pressed={muscleAt === i + 1} onClick={() => pick(i + 1)}>
            {muscle(m.name)}
          </button>
        ))}
      </div>
      {e.mistakes.length > 0 && (
        <>
          <h2 class="head">Errores habituales</h2>
          <ul class="lines">
            {e.mistakes.map((m, i) => (
              <li key={m.id}>
                <button
                  aria-current={form !== 'all' && i === mistake ? 'true' : undefined}
                  onClick={() => {
                    const same = form !== 'all' && i === mistake
                    setMistake(i)
                    setForm(same ? 'all' : 'wrong')
                  }}
                >
                  <b>{m.label}</b>
                </button>
              </li>
            ))}
          </ul>
          {form !== 'all' && <Choice label="Técnica" value={form} onChange={setForm} options={[['wrong', 'Mal hecho'], ['good', 'Bien hecho']]} />}
        </>
      )}
      <h2 class="head">Equivalentes</h2>
      <ul class="cards">
        {similar(id, inDays[0]?.items.find((i) => i.ex === id)?.alts, prefs.careBack).slice(0, 10).map((x) => (
          <li key={x.id}>
            <button onClick={() => go(target ? `/ejercicio/${x.id}/${target.id}` : `/ejercicio/${x.id}`)}>
              <Mini id={x.id} />
              <b>{x.name}</b>
              <span>{GEAR[x.gear]}</span>
              {prefs.careBack && loadsBack(x) && <em class="back-tag">Lumbar</em>}
            </button>
          </li>
        ))}
      </ul>
      {inDays.length > 0 && !target && (
        <button class="big quiet" onClick={() => setSwapping(true)}>
          <Icon name="swap" /> Sustituir en mi rutina
        </button>
      )}
      {points.length > 0 && (
        <>
          <h2 class="head">Tu progreso</h2>
          <LineChart
            label={metric === 'kg' ? 'Máximo estimado a una repetición' : 'Mejor serie'}
            unit={metric === 'kg' ? 'kg' : ''}
            points={points.map((p) => ({ t: p.t, v: p.v, detail: metric === 'kg' ? `${num(p.set.kg, 2)} × ${p.set.n}` : undefined }))}
          />
        </>
      )}
      <Note ex={id} />
      <button class="big light" onClick={() => (target ? add(target.id) : setAdding(true))}>
        Añadir a {target ? target.name : 'mi rutina'}
      </button>
      {swapping && (
        <SwapSheet
          id={id}
          chosen={inDays[0]?.items.find((i) => i.ex === id)?.alts}
          taken={inDays.flatMap((d) => d.items.map((i) => i.ex))}
          note={`Se cambia en ${inDays.map((d) => d.name).join(' y ')}, con las mismas series y descanso.`}
          onChoose={(to) => {
            swapInRoutine(id, to)
            go(`/ejercicio/${to}`)
          }}
          onClose={() => setSwapping(false)}
        />
      )}
      {adding && (
        <Sheet title="¿A qué día?" onClose={() => setAdding(false)}>
          <ul class="rows">
            {state.days.map((d) => (
              <li key={d.id}>
                <button onClick={() => add(d.id)}>
                  <i class="badge">{letterOf(d.name)}</i>
                  <b>{d.name}</b>
                  <span>{d.focus}</span>
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </main>
  )
}
