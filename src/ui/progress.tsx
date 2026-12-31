import { useState } from 'preact/hooks'
import { muscle, nameOf } from '../catalog'
import { change, covered, curve, DAY, effort, lasted, localDay, MAIN, muscleSets, num, onlyCardio, plannedSets, records, strength } from '../coach'
import { back, go } from '../router'
import { removeSession, useStore } from '../store'
import { Bars, LineChart } from './charts'
import { DayRows, SessionRows } from './history'
import { BodyMap, Icon, longDate, Mini, setsText } from './kit'
import { Weigh } from './home'
import { measured } from '../watch'

const signed = (n: number, unit: string) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${num(Math.abs(n))} ${unit}`

export function Progress() {
  const { sessions, body, days } = useStore()
  const [picked, setPicked] = useState<string>()
  const [weighing, setWeighing] = useState(false)
  const now = Date.now()

  const counts = new Map<string, number>()
  for (const s of sessions) for (const i of s.items) if (i.plan.unit !== 'min') counts.set(i.plan.ex, (counts.get(i.plan.ex) ?? 0) + 1)
  const trained = [...counts.keys()].sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'es'))
  const ex = picked && counts.has(picked) ? picked : [...counts].sort((a, b) => b[1] - a[1])[0]?.[0]
  const line = ex ? curve(sessions, ex) : null
  const sets = muscleSets(sessions, now - 7 * DAY)
  const planned = plannedSets(days)
  const series = (key: 'kg' | 'cm') => body.flatMap((e) => (e[key] === undefined ? [] : [{ t: Date.parse(`${e.d}T12:00`), v: e[key]! }]))
  const [weight, waist] = [series('kg'), series('cm')]
  const [dKg, dCm, dStrength] = [change(body, 'kg', now), change(body, 'cm', now), strength(sessions, now)]

  return (
    <main class="page">
      <header class="top">
        <h1>Progreso</h1>
      </header>
      <section class="box work">
        <h2>Últimos 7 días</h2>
        <BodyMap levels={covered(sessions, days, now - 7 * DAY)} label="Parte de la rutina hecha con cada músculo" />
        <p class="scale">
          <span>Sin trabajar</span>
          <i />
          <span>Rutina completa</span>
        </p>
        <details>
          <summary>Series por músculo</summary>
          <Bars rows={MAIN.map((m) => ({ name: muscle(m), v: sets.get(m)!, goal: planned.get(m)! }))} />
        </details>
      </section>
      <section>
        <h2 class="head">Entrenos</h2>
        {sessions.length > 0 && <SessionRows sessions={sessions.slice(-3)} />}
        <button class="big quiet" onClick={() => go('/historial')}>
          <Icon name="dates" /> {sessions.length ? 'Ver historial' : 'Añadir un entreno pasado'}
        </button>
      </section>
      <section>
        <h2 class="head">Últimas 4 semanas</h2>
        <dl class="stats">
          <div>
            <dt>Peso</dt>
            <dd>{dKg === null ? '–' : signed(dKg, 'kg')}</dd>
          </div>
          <div>
            <dt>Cintura</dt>
            <dd>{dCm === null ? '–' : signed(dCm, 'cm')}</dd>
          </div>
          <div>
            <dt>Fuerza</dt>
            <dd>{dStrength === null ? '–' : signed(dStrength * 100, '%')}</dd>
          </div>
        </dl>
        <p class="hint">Ganas músculo y pierdes grasa cuando la cintura baja y la fuerza se mantiene o sube, aunque el peso casi no cambie.</p>
      </section>

      <section>
        <h2 class="head">Cuerpo</h2>
        {weight.length > 0 && <LineChart label="Peso" unit="kg" points={weight} />}
        {waist.length > 0 && <LineChart label="Cintura" unit="cm" points={waist} />}
        <button class="big quiet" onClick={() => setWeighing(true)}>
          Apuntar peso y cintura
        </button>
      </section>

      <section>
        <h2 class="head">Fuerza por ejercicio</h2>
        {line && ex ? (
          <>
            <select aria-label="Ejercicio" value={ex} onChange={(e) => setPicked(e.currentTarget.value)}>
              {trained.map((id) => (
                <option key={id} value={id}>
                  {nameOf(id)}
                </option>
              ))}
            </select>
            {line.points.length > 0 && (
              <LineChart
                key={ex}
                label={line.metric === 'kg' ? 'Máximo estimado a una repetición' : 'Mejor serie'}
                unit={line.metric === 'kg' ? 'kg' : ''}
                points={line.points.map((p) => ({ t: p.t, v: p.v, detail: line.metric === 'kg' ? `${num(p.set.kg, 2)} × ${p.set.n}` : undefined }))}
              />
            )}
          </>
        ) : (
          <p class="hint">Aquí verás cómo sube tu fuerza en cuanto guardes el primer entreno.</p>
        )}
      </section>

      {weighing && <Weigh onClose={() => setWeighing(false)} />}
    </main>
  )
}

export function SessionPage({ id }: { id: string }) {
  const { sessions } = useStore()
  const [sure, setSure] = useState(false)
  const at = sessions.findIndex((s) => s.id === id)
  const s = sessions[at]
  if (!s) {
    return (
      <main class="page">
        <p>Ese entreno ya no existe.</p>
        <button class="big" onClick={() => go('/historial')}>
          Ver historial
        </button>
      </main>
    )
  }
  const best = new Set(records(sessions.slice(0, at), s).map((r) => r.ex))
  const { kcal, km } = measured(s)
  return (
    <main class="page">
      <header class="top">
        <button class="round glass" onClick={() => back('/historial')} aria-label="Volver">
          <Icon name="back" />
        </button>
        <h1>{s.dayName}</h1>
        <button class="pill glass" onClick={() => go(`/editar/${s.id}`)}>
          Editar
        </button>
      </header>
      <p class="hint">
        {longDate(s.start)}, {lasted(s)} min
        {s.back !== undefined && `, espalda ${['bien', 'cargada', 'con dolor'][s.back]}`}
      </p>
      {s.note && <p class="cue">{s.note}</p>}
      {(kcal > 0 || km > 0) && (
        <dl class="stats" aria-label="Medido por el Apple Watch">
          <div>
            <dt>Tiempo</dt>
            <dd>{lasted(s)} min</dd>
          </div>
          {kcal > 0 && (
            <div>
              <dt>Calorías</dt>
              <dd>{num(kcal, 0)}</dd>
            </div>
          )}
          {km > 0 && (
            <div>
              <dt>Distancia</dt>
              <dd>{num(km)} km</dd>
            </div>
          )}
        </dl>
      )}
      {!s.items.length && (
        <>
          <p>El reloj no sabe qué ejercicios hiciste. Si te acuerdas, elige qué fue y se completa con este tiempo.</p>
          <DayRows date={localDay(s.start)} />
        </>
      )}
      {s.items.length > 0 && !onlyCardio(s) && (
        <section class="box work">
          <h2>Lo que has trabajado</h2>
          <BodyMap levels={effort({ sessions: [s] })} label="Músculos trabajados" />
        </section>
      )}
      <ul class="rows">
        {s.items.map((i, n) => (
          <li key={n}>
            <button onClick={() => go(`/ejercicio/${i.plan.ex}`)}>
              <Mini id={i.plan.ex} />
              <b>{nameOf(i.plan.ex)}</b>
              <span>
                {setsText(i.plan, i.sets)}
                {best.has(i.plan.ex) && <em class="best">Récord</em>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button class="big light" onClick={() => go('/')}>
        Ir a Hoy
      </button>
      <button
        class="text danger"
        onClick={() => {
          if (!sure) return setSure(true)
          removeSession(id)
          go('/historial')
        }}
      >
        {sure ? 'Sí, borrar este entreno' : 'Borrar entreno'}
      </button>
    </main>
  )
}
