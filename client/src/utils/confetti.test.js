import test from 'node:test'
import assert from 'node:assert/strict'
import { makePieces, stepPieces } from './confetti.js'

const seeded = () => { let s = 11; return () => ((s = (s * 16807) % 2147483647) / 2147483647) }
const COLORS = ['#d4b15a', '#ffffff', '#e05030']

test('a burst makes the pieces asked for, in the colours given, all starting at the die', () => {
  const ps = makePieces({ x: 100, y: 200, colors: COLORS, count: 50, random: seeded() })
  assert.equal(ps.length, 50)
  assert.ok(ps.every(p => p.x === 100 && p.y === 200 && COLORS.includes(p.color)))
  assert.ok(new Set(ps.map(p => p.color)).size === COLORS.length, 'every colour is used')
  assert.ok(ps.every(p => p.vy < 0), 'it shoots upward out of the die')
  assert.ok(ps.some(p => p.round) && ps.some(p => !p.round && p.h > 14), 'dots, rectangles and streamers')
})

test('pieces rise, then gravity brings them down, and they all end', () => {
  const ps = makePieces({ x: 0, y: 0, colors: COLORS, count: 40, random: seeded() })
  let minY = 0, t = 0
  while (stepPieces(ps, 1 / 60) > 0 && t < 10) { t += 1 / 60; minY = Math.min(minY, ...ps.filter(p => p.age >= 0 && p.age < p.life).map(p => p.y)) }
  assert.ok(minY < -150, 'they fly up first')
  assert.ok(t > 2 && t < 4.5, `the celebration lasts a few seconds (${t.toFixed(1)}s)`)
  assert.ok(ps.every(p => p.y > minY), 'and come back down')
})

test('a delayed burst waits, then starts', () => {
  const ps = makePieces({ x: 0, y: 0, colors: COLORS, count: 5, delay: 0.5, random: seeded() })
  stepPieces(ps, 0.2)
  assert.ok(ps.every(p => p.y === 0 && p.age < 0), 'still waiting')
  assert.ok(stepPieces(ps, 0.2) > 0, 'a waiting burst counts as alive')
  stepPieces(ps, 0.2)
  assert.ok(ps.every(p => p.y !== 0), 'now moving')
})
