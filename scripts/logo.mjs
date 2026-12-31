// Draws the logo: public/logo.svg (the name), public/icon.svg (the mark) and the icons of the app.
// It needs Google Chrome:  npm run logo
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const n = (v) => +v.toFixed(1)
const circle = (cx, cy, r) => `M${n(cx)} ${n(cy - r)}a${r} ${r} 0 1 0 0 ${2 * r}a${r} ${r} 0 1 0 0 ${-2 * r}Z`

/**
 * A b that is also a drop of blood, with the bore of a weight plate. `turn` is where the curve from the tip
 * meets the circle; it arrives with the curvature of the circle, so that no corner shows. `side` -1 makes a d.
 */
function drop({ cx, cy, R, bore, up, turn = 30, sag = 0.95, side = 1 }) {
  const x = (v) => n(cx + side * v)
  const c = Math.cos((turn * Math.PI) / 180)
  const s = Math.sin((turn * Math.PI) / 180)
  const end = [R * s, -R * c]
  const first = [-R * 0.91, -R - up + up * sag]
  const len = Math.sqrt((2 / 3) * R * (c * (first[1] - end[1]) - s * (first[0] - end[0])))
  return `M${x(-R)} ${n(cy - R - up)}C${x(first[0])} ${n(cy + first[1])} ${x(end[0] - c * len)} ${n(cy + end[1] - s * len)} ${x(end[0])} ${n(cy + end[1])}A${R} ${R} 0 1 ${side > 0 ? 1 : 0} ${x(-R)} ${n(cy)}Z${circle(cx, cy, bore)}`
}

const stem = (x, w, base) =>
  `M${x} 0C${n(x + w * 0.1)} ${n(w * 0.72)} ${x + w} ${n(w * 0.62)} ${x + w} ${n(w * 1.5)}V${base - w / 2}A${w / 2} ${w / 2} 0 0 1 ${x} ${base - w / 2}Z`

const blood = (x1, y1, x2, y2) =>
  `<linearGradient id="b" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop stop-color="#ff7a55"/><stop offset=".45" stop-color="#f0343a"/><stop offset="1" stop-color="#ba102d"/></linearGradient>`

function name() {
  const R = 100
  const letter = { cy: 184, R, bore: 44, up: 84 }
  const [b, l, o1, o2, d] = [100, 220, 394, 604, 818]
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 918 284" role="img" aria-label="Blood"><defs>${blood(10, 0, 160, 284)}</defs><path fill="url(#b)" fill-rule="evenodd" d="${drop({ ...letter, cx: b })}"/><path fill="#eef4fb" fill-rule="evenodd" d="${stem(l, 54, 284)}${[o1, o2].map((x) => circle(x, 184, R) + circle(x, 184, 44)).join('')}${drop({ ...letter, cx: d, side: -1 })}"/></svg>\n`
}

/** `corner` rounds the tile, for the places that do not do it themselves. `size` shrinks the mark, for Android's masks. */
const mark = ({ corner = 0, size = 1 } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${blood(126, 66, 330, 450)}<radialGradient id="t" cx=".5" cy=".2" r=".85"><stop stop-color="#34465a"/><stop offset=".6" stop-color="#18212b"/><stop offset="1" stop-color="#0e141b"/></radialGradient></defs><rect width="512" height="512" rx="${corner}" fill="url(#t)"/><path fill="url(#b)" fill-rule="evenodd" transform="translate(256 256) scale(${size}) translate(-256 -256)" d="${drop({ cx: 260, cy: 310, R: 126, bore: 47, up: 114 })}"/></svg>\n`

writeFileSync('public/logo.svg', name())
writeFileSync('public/icon.svg', mark({ corner: 115 }))
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
for (const [file, size, options] of [['icon-512', 512], ['icon-192', 192], ['icon-180', 180], ['icon-mask-512', 512, { size: 0.84 }]]) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw}</style>${mark(options)}`)
  await page.screenshot({ path: `public/${file}.png` })
}
await browser.close()
