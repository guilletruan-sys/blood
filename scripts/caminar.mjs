// Makes the walk outdoors (public/data/clips/outdoor-walk-*.bin) from the walk on the inclined treadmill:
// the same steps on level ground, without the machine.  npm run caminar
import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
const { Skin } = await server.ssrLoadModule('/src/player/skin.ts')
const { Asset, readClip } = await server.ssrLoadModule('/src/player/asset.ts')
const bytes = (path) => new Uint8Array(readFileSync(`public/data/${path}`)).buffer
const round = (v) => +v.toFixed(3)

/** The file of a clip: "TTF1", where the numbers start, the header, the numbers. */
function pack(header, sections) {
  const layout = {}
  let size = 0
  for (const [name, data] of Object.entries(sections)) {
    layout[name] = [size, data.byteLength]
    size += Math.ceil(data.byteLength / 4) * 4
  }
  const text = new TextEncoder().encode(JSON.stringify({ ...header, layout }))
  const start = Math.ceil((8 + text.length) / 16) * 16
  const out = new Uint8Array(start + size)
  out.fill(32, 8, start)
  out.set(new TextEncoder().encode('TTF1'))
  new DataView(out.buffer).setUint32(4, start, true)
  out.set(text, 8)
  for (const [name, data] of Object.entries(sections)) out.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), start + layout[name][0])
  return out
}

function lowest(points) {
  let at = 0
  for (let i = 3; i < points.length; i += 3) if (points[i + 1] < points[at + 1]) at = i
  return [points[at + 1], points[at + 2]]
}

for (const sex of ['male', 'female']) {
  const clip = readClip(bytes(`clips/incline-treadmill-walk-${sex}.bin`))
  const { pieces, rigid, layout, ...rest } = clip.header
  const rig = new Asset(JSON.parse(readFileSync(`public/data/rigs/${rest.rig}.json`, 'utf8')), bytes(`rigs/${rest.rig}.bin`))
  const joints = rig.header.joints.length
  const sections = Object.fromEntries(Object.keys(layout).filter((k) => !k.endsWith('Rigid')).map((k) => [k, clip.array(k, Uint8Array).slice()]))
  const paths = Object.fromEntries(Object.values(rest.paths).map((k) => [k, clip.floats(k).slice()]))
  const keys = paths.good.length / 12 / joints
  // The body in every stored pose, not in every frame.
  const poses = () => {
    const depth = Float32Array.from({ length: keys }, (_, i) => i / (keys - 1))
    return new Skin(readClip(pack(rest, { ...sections, ...paths, depth }).buffer), rig)
  }
  const feet = (skin, mode) => Array.from({ length: keys }, (_, k) => (skin.pose(k, { [mode]: 1 }), lowest(skin.points)))

  // The belt goes up. The legs turn about the hips until it is level, and the trunk stays upright.
  const [, , , x, , , w] = clip.floats('goodRigid')
  const slope = -2 * Math.atan2(x, w)
  const [c, s] = [Math.cos(slope), Math.sin(slope)]
  const legs = (i) => /^(thigh|shin|foot)/.test(rig.header.joints[i])
  const pelvis = rig.header.joints.indexOf('pelvis')
  const hip = 0.52 * (sex === 'male' ? 1.82 : 1.71)
  const change = (m, k, f) => {
    for (let i = 0; i < joints; i++) f(m, 12 * (joints * k + i), i)
  }
  for (const m of Object.values(paths)) {
    for (let k = 0; k < keys; k++) {
      const at = 12 * (joints * k + pelvis)
      const [y, z] = [m[at + 5] * hip + m[at + 7], m[at + 9] * hip + m[at + 11]]
      change(m, k, (m, at, i) => {
        if (!legs(i)) return
        for (let col = 0; col < 4; col++) {
          const [a, b] = [m[at + 4 + col], m[at + 8 + col]]
          m[at + 4 + col] = c * a - s * b
          m[at + 8 + col] = s * a + c * b
        }
        m[at + 7] += y - c * y + s * z
        m[at + 11] += z - s * y - c * z
      })
    }
  }
  // When walking there is always a foot on the ground.
  const level = poses()
  const low = feet(level, 'good').map(([y]) => y)
  for (const [mode, name] of Object.entries(rest.paths)) feet(level, mode).forEach(([low], k) => change(paths[name], k, (m, at) => void (m[at + 7] -= low)))

  const skin = poses()
  const box = [[9, 9, 9], [-9, -9, -9]]
  for (let k = 0; k < keys; k++) {
    skin.pose(k)
    skin.points.forEach((v, i) => ((box[0][i % 3] = Math.min(box[0][i % 3], v)), (box[1][i % 3] = Math.max(box[1][i % 3], v))))
  }
  const middle = (box[0][2] + box[1][2]) / 2
  for (const m of Object.values(paths)) for (let at = 0; at < m.length; at += 12) m[at + 11] -= middle
  const [tall, wide] = [box[1][1], box[1][2] - box[0][2]]
  const spots = [-0.12, 0, 0.12].flatMap((x) => [-0.24, -0.12, 0, 0.12, 0.24].map((z) => [x, z, 0.16, 0.05]))
  const close = (guide) => ({ ...guide, center: [guide.center[0], round(guide.center[1] - (rest.camera.center[1] * 2 - tall) / 2), 0], height: 1.389, width: 0.9 })
  const header = {
    ...rest,
    bounds: [[round(box[0][0]), 0, round(-wide / 2)], [round(box[1][0]), round(tall), round(wide / 2)]],
    camera: { center: [0, round(tall / 2), 0], from: rest.camera.from, height: round(tall * 1.17), width: round(wide * 1.35) },
    guides: Object.fromEntries(Object.entries(rest.guides).map(([id, guide]) => [id, close(guide)])),
    shadows: spots,
  }
  const file = pack(header, { ...sections, ...paths })
  writeFileSync(`public/data/clips/outdoor-walk-${sex}.bin`, file)
  console.log(`${sex}: pendiente ${((slope * 180) / Math.PI).toFixed(1)}°, los pies suben y bajan ${Math.round(1000 * (Math.max(...low) - Math.min(...low)))} mm, altura ${round(tall)} m, ${Math.round(file.length / 1024)} kB`)
}
await server.close()
