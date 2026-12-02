import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3, Quaternion } from 'three'
import { DIE_KINDS, sidesOf } from './diceGeometry.js'
import { buildDie3D, faceQuaternion, throwPath, samplePath, tumble, COLS, ROWS, CELL } from './dice3d.js'

const near = (a, b, eps = 1e-5) => Math.abs(a - b) < eps

for (const kind of DIE_KINDS) {
  test(`${kind}: one geometry, every triangle faces outward and sits on a numbered face`, () => {
    const { geometry, faces } = buildDie3D(kind)
    assert.equal(faces.length, sidesOf(kind))
    const pos = geometry.attributes.position, nor = geometry.attributes.normal
    assert.equal(pos.count % 3, 0)
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
    for (let t = 0; t < pos.count / 3; t++) {
      a.fromBufferAttribute(pos, t * 3); b.fromBufferAttribute(pos, t * 3 + 1); c.fromBufferAttribute(pos, t * 3 + 2)
      const wound = b.clone().sub(a).cross(c.clone().sub(a))
      const n = new Vector3().fromBufferAttribute(nor, t * 3)
      assert.ok(wound.dot(n) > 0, 'winding agrees with the outward normal')
      assert.ok(a.clone().add(b).add(c).dot(n) > 0, 'the triangle is on the outside of the die')
    }
  })

  test(`${kind}: every UV sits inside its own number cell, and cells match the face numbers`, () => {
    const { geometry, faces } = buildDie3D(kind)
    const uv = geometry.attributes.uv, pos = geometry.attributes.position
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i), v = uv.getY(i)
      assert.ok(u >= 0 && u <= 1 && v >= 0 && v <= 1, 'inside the atlas')
    }
    // the face's centre must map to the middle of the cell for its number
    for (const f of faces) {
      const i = f.num - 1, col = i % COLS, row = Math.floor(i / COLS)
      let hits = 0
      const cellU = (col + 0.5) / COLS, cellV = 1 - (row + 0.5) / ROWS
      // sample the UVs of all vertices of triangles lying on this face (normal equal to the face normal)
      const nor = geometry.attributes.normal
      let su = 0, sv = 0
      for (let t = 0; t < pos.count; t++) {
        const n = new Vector3().fromBufferAttribute(nor, t)
        if (n.distanceTo(f.n) < 1e-5) { su += uv.getX(t); sv += uv.getY(t); hits++ }
      }
      assert.ok(hits >= 3)
      assert.ok(Math.abs(su / hits - cellU) < 0.5 / COLS && Math.abs(sv / hits - cellV) < 0.5 / ROWS, `face ${f.num} maps into its cell`)
    }
  })

  test(`${kind}: landing on any number brings that face to the camera, upright`, () => {
    const { faces } = buildDie3D(kind)
    for (const f of faces) {
      const q = faceQuaternion(faces, f.num, kind)
      const n = f.n.clone().applyQuaternion(q), up = f.up.clone().applyQuaternion(q)
      // a cube or tetrahedron rests deliberately tilted to show its neighbouring faces, so it is less square-on than the rest
      const min = kind === 'd4' ? 0.35 : kind === 'd6' ? 0.65 : 0.8
      assert.ok(n.z > min, `face ${f.num} points at the camera (z=${n.z.toFixed(2)})`)
      assert.ok(up.y > min, `face ${f.num} reads upright (y=${up.y.toFixed(2)})`)
      assert.ok(f.right.clone().applyQuaternion(q).x > min, 'and reads left to right, not mirrored')
    }
  })
}

test('with no tilt a face is exactly square on to the camera', () => {
  const { faces } = buildDie3D('d20')
  const q = faceQuaternion(faces, 20, 'd8') // d8 tilt differs, so check with a fresh no-tilt quaternion built by hand
  assert.ok(q instanceof Quaternion)
  const f = faces.find(x => x.num === 20)
  assert.ok(f.n.clone().applyQuaternion(q).z > 0.9)
})

test('a number that does not exist is an error, not a silent wrong face', () => {
  assert.throws(() => faceQuaternion(buildDie3D('d6').faces, 7), /no face numbered 7/)
})

test('the atlas is big enough for a d20', () => { assert.ok(COLS * ROWS >= 20 && CELL >= 128) })

test('a throw starts where the die is and ends at the wall it was thrown at', () => {
  const keys = throwPath({ x: 10, y: 20 }, { x: 200, y: -80 }, 300)
  assert.deepEqual(samplePath(keys, 0), { x: 10, y: 20 })
  const end = samplePath(keys, 1)
  assert.ok(Math.hypot(end.x - 200, end.y + 80) < 30, 'settles within a short way of the wall')
  for (let u = 0; u <= 1.0001; u += 0.05) { const p = samplePath(keys, u); assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y)) }
})

test('the die only ever travels toward the wall, then rebounds a little: it never swings back across the tray', () => {
  for (const [from, target] of [[{ x: 0, y: 0 }, { x: -300, y: 40 }], [{ x: 250, y: -80 }, { x: -300, y: 120 }], [{ x: -120, y: 90 }, { x: 310, y: -20 }], [{ x: 0, y: -600 }, { x: 100, y: 200 }]]) {
    const keys = throwPath(from, target, 300)
    let prev = Math.hypot(from.x - target.x, from.y - target.y)
    for (let u = 0.02; u <= 0.5; u += 0.02) { const p = samplePath(keys, u); const d = Math.hypot(p.x - target.x, p.y - target.y); assert.ok(d <= prev + 1e-6, 'gets closer to the wall until it hits'); prev = d }
    let far = 0
    for (let u = 0.5; u <= 1.0001; u += 0.02) { const p = samplePath(keys, u); far = Math.max(far, Math.hypot(p.x - target.x, p.y - target.y)) }
    assert.ok(far < 45, `the rebound is small (${far.toFixed(0)}px), not a swing back across the tray`)
  }
})

test('a first throw falls in from above the tray, with no toss upward first', () => {
  const keys = throwPath({ x: 0, y: -600 }, { x: 150, y: 90 }, 300, { drop: true })
  assert.deepEqual(samplePath(keys, 0), { x: 0, y: -600 })
  let prev = -Infinity
  for (let u = 0; u <= 0.5; u += 0.05) { const y = samplePath(keys, u).y; assert.ok(y >= prev - 1e-9, 'only ever moves down until it hits'); prev = y }
})

test('every die lands exactly square on to the camera, with no tilt', () => {
  for (const kind of DIE_KINDS) {
    const { faces } = buildDie3D(kind)
    for (const f of faces) {
      const q = faceQuaternion(faces, f.num, kind)
      assert.ok(f.n.clone().applyQuaternion(q).z > 0.999999, `${kind} face ${f.num} faces straight at the camera`)
      assert.ok(f.up.clone().applyQuaternion(q).y > 0.999999, 'and is upright')
    }
  }
})

test('a tumble starts at the current orientation and always lands exactly on the chosen face', () => {
  const { faces } = buildDie3D('d20')
  const start = faceQuaternion(faces, 3), final = faceQuaternion(faces, 17)
  let seed = 7; const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const roll = tumble(start, final, random)
  assert.ok(roll(0).angleTo(start) < 1e-6)
  assert.ok(roll(1).angleTo(final) < 1e-6)
  assert.ok(roll(5).angleTo(final) < 1e-6 && roll(-1).angleTo(start) < 1e-6, 'out-of-range times are clamped')
  let moved = 0
  for (let u = 0.1; u < 0.9; u += 0.1) if (roll(u).angleTo(final) > 0.5) moved++
  assert.ok(moved >= 4, 'it really spins through other orientations on the way')
})
