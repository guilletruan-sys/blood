import { useRef, useState } from 'preact/hooks'
import { num } from '../coach'
import { shortDate } from './kit'

export interface Point {
  t: number
  v: number
  detail?: string
}

const W = 340
const H = 168
const BOX = { left: 34, right: 44, top: 14, bottom: 24 }

/** Round numbers for the axis that hold all values. */
export function ticks(low: number, high: number) {
  const span = Math.max(high - low, Math.abs(high) * 0.04, 1)
  const raw = span / 3
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((s) => s >= raw)!
  const first = Math.floor(low / step) * step
  const list = [first]
  while (list[list.length - 1] < high - 1e-9 || list.length < 3) list.push(first + list.length * step)
  return list
}

/** One line over time. Touch it to read any point. */
export function LineChart({ label, unit, points }: { label: string; unit: string; points: Point[] }) {
  const svg = useRef<SVGSVGElement>(null)
  const [at, setAt] = useState<number | null>(null)
  const axis = ticks(Math.min(...points.map((p) => p.v)), Math.max(...points.map((p) => p.v)))
  const [low, high] = [axis[0], axis[axis.length - 1]]
  const [from, to] = [points[0].t, points[points.length - 1].t]
  const x = (t: number) => (to === from ? (BOX.left + W - BOX.right) / 2 : BOX.left + ((t - from) / (to - from)) * (W - BOX.left - BOX.right))
  const y = (v: number) => H - BOX.bottom - ((v - low) / (high - low)) * (H - BOX.top - BOX.bottom)
  const value = (p: Point) => `${num(p.v)}${unit && ` ${unit}`}`
  const last = points[points.length - 1]
  const shown = at === null ? null : points[Math.min(at, points.length - 1)]

  const seek = (e: PointerEvent) => {
    const box = svg.current!.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * W
    setAt(points.reduce((best, p, i) => (Math.abs(x(p.t) - px) < Math.abs(x(points[best].t) - px) ? i : best), 0))
  }
  return (
    <figure class="chart">
      <figcaption>
        {label}
        <output>{shown ? `${value(shown)}${shown.detail ? ` (${shown.detail})` : ''}, ${shortDate(shown.t)}` : ''}</output>
      </figcaption>
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        tabIndex={0}
        aria-label={`${label}: de ${value(points[0])} el ${shortDate(from)} a ${value(last)} el ${shortDate(to)}`}
        onPointerDown={seek}
        onPointerMove={seek}
        onPointerLeave={() => setAt(null)}
        onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
          if (!by) return
          e.preventDefault()
          setAt(Math.max(0, Math.min(points.length - 1, (at ?? points.length - 1) + by)))
        }}
      >
        <linearGradient id="wash" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--ember)" stop-opacity="0.26" />
          <stop offset="1" stop-color="var(--ember)" stop-opacity="0" />
        </linearGradient>
        {axis.map((v) => (
          <g key={v}>
            <line class="grid" x1={BOX.left} x2={W - BOX.right} y1={y(v)} y2={y(v)} />
            <text class="tick" x={BOX.left - 6} y={y(v) + 3.5} text-anchor="end">
              {num(v)}
            </text>
          </g>
        ))}
        <text class="tick" x={x(from)} y={H - 6} text-anchor={to === from ? 'middle' : 'start'}>
          {shortDate(from)}
        </text>
        {to !== from && (
          <text class="tick" x={x(to)} y={H - 6} text-anchor="end">
            {shortDate(to)}
          </text>
        )}
        <path class="wash" d={`M${x(from)},${y(low)}${points.map((p) => `L${x(p.t)},${y(p.v)}`).join('')}L${x(to)},${y(low)}Z`} />
        {shown && <line class="cross" x1={x(shown.t)} x2={x(shown.t)} y1={BOX.top} y2={H - BOX.bottom} />}
        <polyline class="series" points={points.map((p) => `${x(p.t)},${y(p.v)}`).join(' ')} />
        <circle class="dot" cx={x(last.t)} cy={y(last.v)} r="4.5" />
        {shown && <circle class="dot" cx={x(shown.t)} cy={y(shown.v)} r="5.5" />}
        <text class="end" x={x(last.t) + 9} y={y(last.v) + 4}>
          {num(last.v)}
        </text>
      </svg>
      {points.length > 1 && (
        <details>
          <summary>Ver como tabla</summary>
          <table>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.t}>
                  <th scope="row">{shortDate(p.t)}</th>
                  <td>{value(p)}</td>
                  {p.detail && <td>{p.detail}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </figure>
  )
}

/** Bars, each with its own goal. Every bar carries its number, so no axis is needed. */
export function Bars({ rows }: { rows: { name: string; v: number; goal: number }[] }) {
  const most = Math.max(1, ...rows.map((r) => Math.max(r.v, r.goal))) * 1.04
  return (
    <div class="bars">
      <table>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name}>
              <th scope="row">{r.name}</th>
              <td>
                <span class="track">
                  <i class="fill" style={{ width: `${(100 * r.v) / most}%` }} />
                  {r.goal > 0 && <i class="goal" style={{ left: `${(100 * r.goal) / most}%` }} />}
                </span>
              </td>
              <td class="n">
                {num(r.v)}
                <span> de {num(r.goal)}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p class="hint">
        <i class="goal-key" /> Lo que marca tu rutina en una vuelta completa. Un músculo que ayuda cuenta media serie.
      </p>
    </div>
  )
}

/** The shape of a trend, for a tile that already says the number. */
export function Spark({ values }: { values: number[] }) {
  const [low, high] = [Math.min(...values), Math.max(...values)]
  const at = values.map((v, i) => [4 + (i / (values.length - 1)) * 88, 6 + (1 - (v - low) / (high - low || 1)) * 28])
  return (
    <svg class="spark" viewBox="0 0 100 40" aria-hidden="true">
      <polyline points={at.map((p) => p.join(',')).join(' ')} />
      <circle cx={at.at(-1)![0]} cy={at.at(-1)![1]} r="4" />
    </svg>
  )
}
