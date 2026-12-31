// The page that scripts/render.mjs drives. It draws thumbnails and the muscle map with the real player.
import * as THREE from 'three'
import { ExercisePlayer, Skin, type Sex } from '../src/player'

export const LIGHT = 0xa9c4e6
const canvas = document.getElementById('c') as HTMLCanvasElement
const player = new ExercisePlayer(canvas, { data: '/data', accent: 0xf4603f, rim: LIGHT }) as any
player.controls.autoRotate = false
player.renderer.setPixelRatio(1)

const encode = (source: HTMLCanvasElement, quality: number) =>
  new Promise<string>((done) => {
    const reader = new FileReader()
    reader.onload = () => done((reader.result as string).split(',')[1])
    source.toBlob((blob) => reader.readAsDataURL(blob!), 'image/webp', quality)
  })

async function open(id: string, sex: Sex, shares: number[]) {
  await player.load(id, sex, shares)
  player.controls.autoRotate = false
  player.pause()
}

function size(width: number, height: number) {
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  player.resize()
}

const draw = () => player.renderer.render(player.scene, player.camera)

async function thumbnail(id: string, sex: Sex, shares: number[]) {
  await open(id, sex, shares)
  // The far end of the movement says the most: a squat at the bottom, a press half way.
  player.seek(Math.round(player.frames * 0.42))
  // Mostly the body: a big machine would leave a tiny body.
  player.look(player.near(player.view(player.loaded.skin.clip.header.camera), [player.frame], 0.75))
  player.camera.updateMatrixWorld()
  draw()
  return encode(canvas, 0.8)
}

const lights = player.scene.children.filter((o: any) => o.isDirectionalLight).map((o: any) => [o, o.position.clone()])

/** Shows only the body, from the front or from behind, with the light on the side that is seen. */
function stand(back: boolean) {
  for (const [light, at] of lights) light.position.set(back ? -at.x : at.x, at.y, back ? -at.z : at.z)
  const { group, skin } = player.loaded
  group.children.forEach((o: THREE.Object3D, i: number) => (o.visible = i === 0))
  const box = new THREE.Box3().setFromArray(skin.points)
  const center = box.getCenter(new THREE.Vector3())
  const tall = box.max.y - box.min.y
  player.look({ target: center, from: new THREE.Vector3(0, 0.02, back ? -1 : 1).normalize(), distance: (tall * 1.03) / (2 * Math.tan((3 * Math.PI) / 180)) })
  player.camera.updateMatrixWorld()
}

async function body(id: string, frame: number, sex: Sex, back: boolean) {
  await open(id, sex, [])
  player.seek(frame)
  stand(back)
  draw()
  return encode(canvas, 0.86)
}

/** White where the muscle is, transparent everywhere else. Null when it is not seen from this side. */
async function mask(id: string, frame: number, sex: Sex, back: boolean, donor: string, group: number) {
  await open(id, sex, [])
  player.seek(frame)
  stand(back)
  const { skin, group: scene } = player.loaded
  const clip = await player.library.clip(donor, sex)
  const other = new Skin(clip, await player.library.rig(clip.header.rig))
  if (other.points.length !== skin.points.length) throw new Error(`${donor}: other skin`)
  const start = clip.header.counts.slice(0, group).reduce((a: number, b: number) => a + b, 0)
  const own = other.triangles.subarray(start, start + clip.header.counts[group])
  const count = skin.points.length / 3
  let weights = new Float32Array(count)
  for (const i of own) weights[i] = 1
  for (let pass = 0; pass < 5; pass++) {
    const next = new Float32Array(count)
    const n = new Float32Array(count)
    for (let i = 0; i < skin.triangles.length; i += 3) {
      const t = skin.triangles.subarray(i, i + 3)
      const mean = (weights[t[0]] + weights[t[1]] + weights[t[2]]) / 3
      for (const j of t) (next[j] += mean), n[j]++
    }
    weights = next.map((v, i) => v / Math.max(1, n[i]))
  }
  const figure = scene.children[0] as THREE.Mesh
  const colors = new Float32Array(skin.weld.length * 3)
  skin.weld.forEach((id: number, i: number) => colors.fill(THREE.MathUtils.smoothstep(weights[id], 0.25, 0.75), 3 * i, 3 * i + 3))
  figure.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const before = figure.material
  figure.material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false })
  player.renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  draw()
  const flat = document.createElement('canvas')
  flat.width = canvas.width
  flat.height = canvas.height
  const ctx = flat.getContext('2d')!
  ctx.drawImage(canvas, 0, 0)
  const image = ctx.getImageData(0, 0, flat.width, flat.height)
  let seen = 0
  for (let i = 0; i < image.data.length; i += 4) {
    const v = image.data[i]
    if (v > 128) seen++
    image.data[i] = image.data[i + 1] = image.data[i + 2] = 255
    image.data[i + 3] = v
  }
  ctx.putImageData(image, 0, 0)
  figure.material = before
  player.renderer.outputColorSpace = THREE.SRGBColorSpace
  return seen > 40 ? encode(flat, 0.8) : null
}

Object.assign(window, { studio: { size, thumbnail, body, mask } })
