// three.js geometry for the dice page. It reuses the flat-face shapes from diceGeometry.js (so numbering, "opposite faces add up",
// and every die kind stay exactly as before) and turns them into one BufferGeometry per die with UVs into a number atlas.
// Pure maths, no DOM, so it runs in Node tests.
import { BufferGeometry, Float32BufferAttribute, Vector3, Matrix4, Quaternion, Euler } from 'three'
import { buildDie } from './diceGeometry.js'

export const COLS = 5, ROWS = 4 // the atlas holds up to 20 numbered cells
export const CELL = 256

// How big each kind's number is, as a share of the face's own square (tuned per shape).
export const FONT = { d4: 0.3, d6: 0.5, d8: 0.32, d10: 0.28, d12: 0.3, d20: 0.34 }
// A die lands facing straight at the camera, upright: no tilt. (Per-kind [x, y] tilts in radians can be added here.)
export const TILT = {}
export const DEFAULT_TILT = [0, 0]

// Builds a die. Returns the geometry plus, per face, the frame the viewer would see it in:
//   n = outward normal, up = the way the number reads upward, right = up x n (so it reads left to right), num, S, k.
// `k` is how many atlas pixels one unit of face length takes, so numbers have the same size on every face.
export function buildDie3D(kind) {
  const faces = buildDie(kind, 1.1)
  const pos = [], nor = [], uv = [], out = []
  for (const f of faces) {
    const c = new Vector3(...f.c), u = new Vector3(...f.u), v = new Vector3(...f.v), n = new Vector3(...f.n)
    // diceGeometry works in CSS space (y down). Seen from outside, the number reads along -u (right) and -v (up).
    const up = v.clone().negate(), right = u.clone().negate()
    const pts = f.local.map(([lx, ly]) => c.clone().addScaledVector(u, lx).addScaledVector(v, ly))
    const half = f.S / 2, k = (CELL * 0.92) / f.S
    const i = f.num - 1, cx = ((i % COLS) + 0.5) * CELL, cy = (Math.floor(i / COLS) + 0.5) * CELL
    const uvOf = (lx, ly) => [(cx + -lx * k) / (COLS * CELL), 1 - (cy + ly * k) / (ROWS * CELL)] // viewer X = -lx, viewer Y = -ly, canvas y points down
    // A convex polygon in cyclic order becomes a fan of triangles, each wound so it faces outward.
    for (let t = 1; t < pts.length - 1; t++) {
      let a = 0, b = t, d = t + 1
      if (pts[b].clone().sub(pts[a]).cross(pts[d].clone().sub(pts[a])).dot(n) < 0) [b, d] = [d, b]
      for (const idx of [a, b, d]) {
        pos.push(pts[idx].x, pts[idx].y, pts[idx].z); nor.push(n.x, n.y, n.z)
        uv.push(...uvOf(f.local[idx][0], f.local[idx][1]))
      }
    }
    out.push({ num: f.num, n, up, right, c, S: f.S, half, k })
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  return { geometry, faces: out }
}

// The rotation that shows face `num` to the camera, upright, with a slight tilt. This is the same maths the handoff uses for the 20:
// build the basis from the face's normal, its "up" and right = up x n, then invert it.
export function faceQuaternion(faces, num, kind = 'd20') {
  const f = faces.find(x => x.num === num)
  if (!f) throw new Error(`no face numbered ${num}`)
  const qFace = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(f.right, f.up, f.n)).invert()
  const [tx, ty] = TILT[kind] || DEFAULT_TILT
  return new Quaternion().setFromEuler(new Euler(tx, ty, 0)).multiply(qFace)
}

// Where on the tray and how tall: keyframes (in pixels from the tray's centre) for a throw that is tossed up, slams the wall,
// rebounds and settles with two small hops. `offset` is 0..1 through the throw; `ease` shapes the segment that starts there.
// With `drop` the die starts above the tray (a first throw: it was not on the board) and simply falls in.
export function throwPath(from, target, extent, { drop = false } = {}) {
  const bx = -Math.sign(target.x || 1) * Math.min(46, Math.abs(target.x)), by = -Math.sign(target.y || 1) * Math.min(34, Math.abs(target.y))
  const at = (k, hop = 0) => ({ x: target.x + bx * k, y: target.y + by * k - hop })
  const start = drop
    ? [{ o: 0, ...from, ease: 'in' }]
    : [{ o: 0, ...from, ease: 'out' }, { o: 0.2, x: from.x + (target.x - from.x) * 0.2, y: Math.min(from.y, target.y) - extent * 0.55, ease: 'in' }]
  return [
    ...start,
    { o: 0.52, ...at(0), ease: 'out' },
    { o: 0.68, ...at(0.6, 46), ease: 'in' },
    { o: 0.8, ...at(1), ease: 'out' },
    { o: 0.9, ...at(1.12, 16), ease: 'in' },
    { o: 1, ...at(1.2) },
  ]
}

const EASE = { in: p => p * p, out: p => 1 - Math.pow(1 - p, 3), lin: p => p }
export function samplePath(keys, u) {
  if (u <= 0) return { x: keys[0].x, y: keys[0].y }
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1]
    if (u <= b.o) {
      const e = (EASE[a.ease] || EASE.lin)((u - a.o) / (b.o - a.o))
      return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e }
    }
  }
  const l = keys[keys.length - 1]
  return { x: l.x, y: l.y }
}

// A tumble through random orientations that settles on `final`. Returns a function u (0..1) -> quaternion.
export function tumble(start, final, random = Math.random, spins = 5) {
  const qs = [start.clone()]
  for (let i = 0; i < spins; i++) {
    const axis = new Vector3(random() - 0.5, random() - 0.5, random() - 0.5)
    if (axis.lengthSq() < 1e-6) axis.set(0, 1, 0)
    qs.push(new Quaternion().setFromAxisAngle(axis.normalize(), random() * Math.PI * 2))
  }
  qs.push(final.clone())
  const out = new Quaternion()
  return (u) => {
    const e = 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 2.2) // fast and forceful, then settling
    const seg = Math.min(qs.length - 2, Math.floor(e * (qs.length - 1)))
    return out.slerpQuaternions(qs[seg], qs[seg + 1], e * (qs.length - 1) - seg)
  }
}
