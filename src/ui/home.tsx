import { useEffect, useRef, useState } from 'preact/hooks'
import { nameOf } from '../catalog'
import { core, covered, DAY, effort, estimate, localDay, monday, nextDay, num, weekDone } from '../coach'
import type { Day } from '../model'
import { canSave, saveOffline, wanted } from '../offline'
import { target } from '../plan'
import { FREE } from '../routine'
import { go } from '../router'
import { unlock } from '../sound'
import { start, state, swapInRoutine, update, useStore } from '../store'
import { Spark } from './charts'
import { ago, BodyMap, clock, Icon, letterOf, longDate, Mini, parse, Sheet, useNow } from './kit'
import { Stage } from './stage'
import { SwapSheet } from './swap'

const WEEK = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

export function Home() {
  const { days, sessions, active, prefs, body } = useStore()
  const next = nextDay(days, sessions)
  const now = Date.now()
  // With the week done, the extra day comes first, unless it is done too.
  const full = weekDone(days, sessions, now)
  const extra = full ? days.find((d) => d.extra && !sessions.some((s) => s.dayId === d.id && s.start >= monday(now))) : undefined
  const [chosen, setChosen] = useState(active?.dayId ?? extra?.id ?? next?.id ?? FREE.id)
  const [weighing, setWeighing] = useState(false)
  const [swapping, setSwapping] = useState<string | null>(null)
  const deck = [...core(days), ...days.filter((d) => d.extra), FREE]
  const front = deck.find((d) => d.id === chosen) ?? next ?? FREE
  const day: Day = active ? { ...front, name: active.dayName, items: active.items.map((i) => i.plan) } : front
  const trained = sessions.some((s) => localDay(s.start) === localDay(now))
  const weights = body.filter((e) => e.kg !== undefined)
  const weight = weights.at(-1)
  const shown = active ? deck.filter((d) => d.id === active.dayId) : deck

  return (
    <main class="page home">
      <header class="top">
        <div>
          <p>{longDate(now)}</p>
          <h1>
            {active
              ? 'Entreno en marcha'
              : trained
                ? 'Ya has cumplido'
                : full
                  ? 'Semana completa'
                  : next
                    ? `Hoy toca ${next.name.toLowerCase().replace(/ (\S)$/, (t) => t.toUpperCase())}`
                    : 'Entrena a tu aire'}
          </h1>
          {full && !active && !trained && <p>{extra ? 'Descansa o haz el día extra.' : 'Descansa, o entrena libre si te apetece.'}</p>}
        </div>
        <button class="round glass" onClick={() => go('/ajustes')} aria-label="Ajustes">
          <Icon name="gear" />
        </button>
      </header>

      <Week />

      {active && !shown.length && (
        <button class="big light" onClick={() => go('/entreno')}>
          Continuar {active.dayName}
        </button>
      )}
      {shown.length > 0 && <Deck days={shown} at={front.id} onChange={setChosen} />}

      {day.items.length > 0 && (
        <section class="box work">
          <h2>Lo que trabajas</h2>
          <BodyMap levels={effort({ days: [day] })} label={`Músculos de ${day.name}`} />
        </section>
      )}

      {day.items.length > 0 && (
        <section>
          <h2 class="head">
            {day.items.length} {day.items.length === 1 ? 'ejercicio' : 'ejercicios'}
          </h2>
          <ol class="rows">
            {day.items.map((i, n) => (
              <li key={n}>
                <button onClick={() => go(`/ejercicio/${i.ex}`)}>
                  <Mini id={i.ex} />
                  <b>{nameOf(i.ex)}</b>
                  <span>{target(i)}</span>
                </button>
                {!active && (
                  <button class="round" onClick={() => setSwapping(i.ex)} aria-label={`Sustituir ${nameOf(i.ex)}`}>
                    <Icon name="swap" />
                  </button>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      <button class="box tile" onClick={() => setWeighing(true)}>
        <span>{weight ? `Peso, ${ago(Date.parse(`${weight.d}T12:00`))}` : 'Peso y cintura'}</span>
        <b>{weight ? <>{num(weight.kg!)} <small>kg</small></> : 'Apuntar'}</b>
        {weights.length > 1 ? <Spark values={weights.slice(-10).map((e) => e.kg!)} /> : <Icon name="plus" />}
      </button>
      <Offline />

      {swapping && (
        <SwapSheet
          id={swapping}
          chosen={day.items.find((i) => i.ex === swapping)?.alts}
          taken={day.items.map((i) => i.ex)}
          note="Cambia tu rutina. Para cambiarlo solo hoy, hazlo dentro del entreno."
          onChoose={(to) => {
            swapInRoutine(swapping, to, day.id)
            setSwapping(null)
          }}
          onClose={() => setSwapping(null)}
        />
      )}
      {weighing && <Weigh onClose={() => setWeighing(false)} />}
      {!prefs.sex && <Welcome />}
    </main>
  )
}

/** The seven days of this week, with the letter of what was trained. */
function Week() {
  const { sessions, days } = useStore()
  const from = monday(Date.now())
  const date = (n: number) => new Date(new Date(from).setDate(new Date(from).getDate() + n)).getTime()
  const week = sessions.filter((s) => s.start >= from)
  return (
    <ol class="week" aria-label={`Esta semana: ${week.length} ${week.length === 1 ? 'entreno' : 'entrenos'}. Tu rutina tiene ${core(days).length} días`}>
      {WEEK.map((name, n) => {
        const s = week.find((x) => localDay(x.start) === localDay(date(n)))
        return (
          <li key={name} data-done={s ? true : undefined} data-today={localDay(date(n)) === localDay(Date.now()) || undefined}>
            <span>{name}</span>
            <b>{s ? letterOf(s.dayName) : new Date(date(n)).getDate()}</b>
          </li>
        )
      })}
    </ol>
  )
}

/** The days as big cards. The one in front is alive. */
function Deck({ days, at, onChange }: { days: Day[]; at: string; onChange: (id: string) => void }) {
  const { active, sessions } = useStore()
  const row = useRef<HTMLDivElement>(null)
  const wait = useRef(0)
  const now = useNow(Boolean(active), 1000)

  useEffect(() => {
    const card = row.current?.children[days.findIndex((d) => d.id === at)] as HTMLElement | undefined
    if (card) row.current!.scrollLeft = card.offsetLeft - (row.current!.clientWidth - card.clientWidth) / 2
    return () => clearTimeout(wait.current)
  }, [])

  const settle = () => {
    clearTimeout(wait.current)
    wait.current = window.setTimeout(() => {
      const box = row.current
      if (!box) return
      const middle = box.scrollLeft + box.clientWidth / 2
      const cards = [...box.children] as HTMLElement[]
      const far = cards.map((c) => Math.abs(c.offsetLeft + c.clientWidth / 2 - middle))
      onChange(days[far.indexOf(Math.min(...far))].id)
    }, 90)
  }

  const show = (n: number) => {
    onChange(days[n].id)
    row.current!.children[n].scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', inline: 'start', block: 'nearest' })
  }

  return (
    <>
      {days.length > 1 && (
        <div class="choice" role="group" aria-label="Entreno">
          {days.map((d, n) => (
            <button key={d.id} class={d.extra || d.id === FREE.id ? 'word' : undefined} aria-pressed={d.id === at} aria-label={d.name} onClick={() => show(n)}>
              {d.extra ? 'Extra' : d.id === FREE.id ? 'Libre' : letterOf(d.name)}
            </button>
          ))}
        </div>
      )}
      <div class="deck" ref={row} onScroll={settle} data-one={days.length === 1 || undefined}>
        {days.map((day, n) => {
          const front = day.id === at
          const lead = active ? active.items[active.at]?.plan.ex : day.items[0]?.ex
          const free = day.id === FREE.id
          return (
            <article
              key={day.id}
              class="card"
              data-front={front || undefined}
              onClick={() => !front && show(n)}
            >
              {!free && (
                <i class="ghost" aria-hidden="true">
                  {letterOf(day.name)}
                </i>
              )}
              {lead && <div class="figure">{front && prefsReady() ? <Stage id={lead} focus={0.85} still /> : <Mini id={lead} />}</div>}
              {free && !lead && (
                <div class="figure">
                  <BodyMap levels={covered(active ? [...sessions, active] : sessions, state.days, now - 7 * DAY)} label="Lo que has trabajado en los últimos 7 días" />
                </div>
              )}
              <div class="card-text">
                <h2>{active?.dayName ?? day.name}</h2>
                <p>{day.focus}</p>
                <p class="facts">
                  {active ? (
                    <span>Llevas {clock((now - active.start) / 1000)}</span>
                  ) : free ? (
                    <span>En gris, sin trabajar en 7 días</span>
                  ) : (
                    <>
                      {day.extra && <span>Opcional</span>}
                      <span>{Math.round(estimate(day) / 300) * 5} min</span>
                      <span>{day.items.reduce((n, i) => n + (i.unit === 'min' ? 0 : i.sets), 0)} series</span>
                    </>
                  )}
                </p>
                <button
                  class="big light"
                  aria-label={`${active ? 'Continuar' : 'Empezar'} ${active?.dayName ?? day.name}`}
                  disabled={!active && !free && !day.items.length}
                  onClick={(e) => {
                    if (!front) return
                    e.stopPropagation()
                    unlock()
                    if (!active) start(day)
                    go('/entreno')
                  }}
                >
                  <Icon name="play" /> {active ? 'Continuar' : 'Empezar'}
                </button>
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}

// Until a body is chosen there is nothing to draw.
const prefsReady = () => state.prefs.sex !== null

function Welcome() {
  return (
    <Sheet title="Antes de empezar" logo onClose={() => update('prefs', (p) => void (p.sex ??= 'male'))}>
      <p>Elige el cuerpo que quieres ver en los ejercicios. Puedes cambiarlo en Ajustes.</p>
      <div class="row bodies">
        {([['male', 'Hombre'], ['female', 'Mujer']] as const).map(([sex, name]) => (
          <button key={sex} onClick={() => update('prefs', (p) => void (p.sex = sex))}>
            <img src={`${import.meta.env.BASE_URL}cuerpo/${sex}-front.webp`} alt="" width="300" height="640" />
            {name}
          </button>
        ))}
      </div>
    </Sheet>
  )
}

export function Offline({ always = false }: { always?: boolean }) {
  const [part, setPart] = useState<number | null>(null)
  const [error, setError] = useState(false)
  const sex = state.prefs.sex
  if (!sex || !canSave()) return always ? <p class="hint">Los ejercicios en 3D se pueden guardar cuando la app está publicada e instalada.</p> : null
  const key = wanted(state.days, sex)
  if (state.prefs.saved === key) return always ? <p class="hint">Los ejercicios de tu rutina están guardados en este móvil.</p> : null
  const save = async () => {
    setError(false)
    setPart(0)
    try {
      await navigator.storage?.persist?.()
      await saveOffline(state.days, sex, state.prefs.careBack, setPart)
      update('prefs', (p) => void (p.saved = key))
    } catch (reason) {
      console.error(reason)
      setError(true)
    }
    setPart(null)
  }
  return (
    <button class="box tile" onClick={save} disabled={part !== null} style={{ '--part': part ?? 0 }}>
      <span>{error ? 'Se ha cortado. Toca para seguir donde estaba.' : 'Para entrenar sin cobertura (unos 25 MB)'}</span>
      <b>{part === null ? 'Guardar los ejercicios' : `Guardando, ${Math.round(part * 100)} %`}</b>
      <Icon name="save" />
    </button>
  )
}

export function Weigh({ onClose }: { onClose: () => void }) {
  const today = localDay(Date.now())
  const old = state.body.find((e) => e.d === today)
  const text = (n?: number) => (n === undefined ? '' : num(n, 1).replace(/\./g, ''))
  const [kg, setKg] = useState(text(old?.kg))
  const [cm, setCm] = useState(text(old?.cm))
  const values = { kg: parse(kg), cm: parse(cm) }
  const bad = (kg.trim() && !(values.kg! >= 30 && values.kg! <= 300)) || (cm.trim() && !(values.cm! >= 40 && values.cm! <= 200))
  const recent = state.body.filter((e) => Date.parse(e.d) > Date.now() - 60 * DAY && e.d !== today).at(-1)
  const save = (event: Event) => {
    event.preventDefault()
    if (bad || (values.kg === null && values.cm === null)) return
    update('body', (all) =>
      [...all.filter((e) => e.d !== today), { d: today, kg: values.kg ?? undefined, cm: values.cm ?? undefined }].sort((a, b) => a.d.localeCompare(b.d)),
    )
    onClose()
  }
  return (
    <Sheet title="Peso y cintura" onClose={onClose}>
      <form onSubmit={save}>
        <div class="row">
          <label class="field">
            <span>Peso (kg)</span>
            <input inputMode="decimal" autoComplete="off" value={kg} placeholder={text(recent?.kg)} onInput={(e) => setKg(e.currentTarget.value)} />
          </label>
          <label class="field">
            <span>Cintura (cm)</span>
            <input inputMode="decimal" autoComplete="off" value={cm} placeholder={text(recent?.cm)} onInput={(e) => setCm(e.currentTarget.value)} />
          </label>
        </div>
        <p class="hint">{bad ? 'Revisa los números: el peso va de 30 a 300 kg y la cintura de 40 a 200 cm.' : 'Mídete siempre igual: en ayunas y con la cinta a la altura del ombligo.'}</p>
        <button class="big" disabled={Boolean(bad) || (values.kg === null && values.cm === null)}>
          Guardar
        </button>
      </form>
    </Sheet>
  )
}
