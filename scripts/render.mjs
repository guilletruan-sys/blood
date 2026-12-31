// Draws the thumbnail of every exercise, the muscle map and the app icon, with the models in public/data.
// It needs Google Chrome:  npm run imagenes  (only the icon:  npm run imagenes icono)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const POSE = ['bodyweight-squat', 0]
const catalog = JSON.parse(readFileSync('public/data/catalog.json', 'utf8'))
const server = await createServer({ server: { port: 5199 }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] })
const save = (path, data) => writeFileSync(path, Buffer.from(data, 'base64'))
for (const sex of ['male', 'female']) mkdirSync(`public/minis/${sex}`, { recursive: true })
mkdirSync('public/cuerpo', { recursive: true })

async function studio() {
  const page = await browser.newPage({ viewport: { width: 800, height: 900 } })
  await page.goto('http://localhost:5199/scripts/estudio.html')
  await page.waitForFunction(() => window.studio)
  return page
}

const jobs = ['male', 'female'].flatMap((sex) => catalog.map((e) => ({ sex, e })))
const failed = []
async function thumbnails() {
  const page = await studio()
  for (let job = jobs.pop(); job; job = jobs.pop()) {
    const { sex, e } = job
    try {
      save(`public/minis/${sex}/${e.id}.webp`, await page.evaluate(([id, s, shares]) => studio.thumbnail(id, s, shares), [e.id, sex, e.muscles.map((m) => m.share)]))
    } catch (error) {
      failed.push(`${e.id} ${sex}: ${error.message}`)
    }
  }
  await page.close()
}

async function map() {
  const page = await studio()
  await page.evaluate(() => studio.size(300, 640))
  const seen = []
  const names = [...new Set(catalog.flatMap((e) => e.muscles.map((m) => m.name)))]
  for (const sex of ['male', 'female']) {
    for (const back of [false, true]) {
      const side = `${sex}-${back ? 'back' : 'front'}`
      save(`public/cuerpo/${side}.webp`, await page.evaluate(([p, s, b]) => studio.body(p[0], p[1], s, b), [POSE, sex, back]))
      for (const name of names) {
        const donor = catalog.filter((e) => e.muscles.some((m) => m.name === name)).sort((a, b) => a.muscles.length - b.muscles.length)[0]
        const group = donor.muscles.findIndex((m) => m.name === name) + 1
        const data = await page.evaluate(([p, s, b, d, g]) => studio.mask(p[0], p[1], s, b, d, g), [POSE, sex, back, donor.id, group])
        if (!data) continue
        const file = `${side}-${name.toLowerCase().replace(/ /g, '-')}`
        save(`public/cuerpo/${file}.webp`, data)
        seen.push(file)
      }
    }
  }
  writeFileSync('src/data/cuerpo.json', JSON.stringify(seen, null, 1) + '\n')
  await page.close()
}

/** The app icon: the chest at work. */
async function icon() {
  const page = await studio()
  await page.evaluate(() => studio.size(1500, 3200))
  const donor = catalog.find((e) => e.muscles[0].name === 'Chest')
  const url = (data) => `url(data:image/webp;base64,${data})`
  const body = url(await page.evaluate(([p]) => studio.body(p[0], p[1], 'male', false), [POSE]))
  const chest = url(await page.evaluate(([p, d]) => studio.mask(p[0], p[1], 'male', false, d, 1), [POSE, donor.id]))
  const flat = await browser.newPage({ viewport: { width: 512, height: 512 } })
  await flat.setContent(`<style>
    body { margin: 0; height: 512px; overflow: hidden; background: radial-gradient(circle at 50% 38%, #4b5e73, #1b2530 62%, #0d1319) }
    div, i { position: absolute; background-size: 100% 100%; -webkit-mask-size: 100% 100% }
    div { width: 760px; height: 1621px; left: -124px; top: -168px; isolation: isolate; background-image: ${body}; -webkit-mask-image: ${body} }
    i { inset: 0; background: #ff4a20; mix-blend-mode: color; -webkit-mask-image: ${chest} }
  </style><div><i></i></div>`)
  for (const size of [512, 192, 180]) {
    await flat.setViewportSize({ width: size, height: size })
    await flat.evaluate((n) => (document.documentElement.style.zoom = n / 512), size)
    await flat.waitForTimeout(100)
    await flat.screenshot({ path: `public/icon-${size}.png` })
  }
  await flat.close()
  await page.close()
}

const start = Date.now()
if (process.argv.includes('icono')) await icon()
else await Promise.all([map(), icon(), thumbnails(), thumbnails(), thumbnails(), thumbnails()])
await browser.close()
await server.close()
console.log(`${process.argv.includes('icono') ? 0 : catalog.length * 2 - failed.length} miniaturas en ${Math.round((Date.now() - start) / 1000)} s`)
if (failed.length) {
  console.error(failed.join('\n'))
  process.exit(1)
}
