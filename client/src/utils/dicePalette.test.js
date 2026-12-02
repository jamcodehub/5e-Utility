import test from 'node:test'
import assert from 'node:assert/strict'
import { parseColor, mixRgb, dicePalette, confettiColors } from './dicePalette.js'

const lum = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b

test('colours are read from hex, short hex and rgb()', () => {
  assert.deepEqual(parseColor('#d4b15a'), [212, 177, 90])
  assert.deepEqual(parseColor('#fa0'), [255, 170, 0])
  assert.deepEqual(parseColor('rgb(10, 20, 30)'), [10, 20, 30])
  assert.deepEqual(parseColor('rgba(10 20 30 / 0.5)'), [10, 20, 30])
  assert.equal(parseColor('var(--gold)'), null)
  assert.equal(parseColor(''), null)
})

test('mixing matches color-mix in sRGB', () => {
  assert.deepEqual(mixRgb([200, 100, 0], [0, 0, 100], 50), [100, 50, 50])
  assert.deepEqual(mixRgb([200, 100, 0], [0, 0, 100], 100), [200, 100, 0])
  assert.deepEqual(mixRgb([200, 100, 0], [0, 0, 100], 0), [0, 0, 100])
})

test('a dark UI gets a light die with dark numbers, a light UI a dark die with light numbers', () => {
  const gold = parseColor('#d4b15a')
  const onDark = dicePalette(gold, true), onLight = dicePalette(gold, false)
  for (let i = 0; i < 20; i++) {
    assert.ok(lum(onDark.face(i)) > 150, 'light die on a dark UI')
    assert.ok(lum(onLight.face(i)) < 130, 'dark die on a light UI')
  }
  assert.ok(lum(onDark.text) < 80 && lum(onLight.text) > 170, 'numbers contrast with their face')
})

test('the die takes the theme\'s accent colour, so another theme gives another colour', () => {
  const red = dicePalette(parseColor('#e05030'), true).face(0), blue = dicePalette(parseColor('#3060d0'), true).face(0)
  assert.ok(red[0] > red[2], 'red theme: red-tinted')
  assert.ok(blue[2] > blue[0], 'blue theme: blue-tinted')
  assert.notEqual(dicePalette(parseColor('#e05030'), true).key, dicePalette(parseColor('#3060d0'), true).key)
})

test('confetti uses the theme colours, with white only on a dark UI where it can be seen', () => {
  const gold = parseColor('#d4b15a')
  const dark = confettiColors(dicePalette(gold, true)), light = confettiColors(dicePalette(gold, false))
  assert.ok(dark.includes('#ffffff') && !light.includes('#ffffff'))
  assert.ok(dark.length >= 6 && light.length >= 6)
  assert.ok(confettiColors(dicePalette(parseColor('#3060d0'), true)).some(c => /^rgb\(\d+, \d+, (\d+)\)/.test(c)))
})

test('faces differ slightly from one another, the 20 is brighter, and a missing colour still gives a palette', () => {
  const p = dicePalette(parseColor('#7a5c14'), false)
  assert.ok(new Set(Array.from({ length: 5 }, (_, i) => p.face(i).join())).size > 1, 'face shading varies')
  assert.ok(lum(p.hot(19)) > lum(p.face(19)))
  assert.ok(lum(p.faceLow(3)) < lum(p.face(3)))
  assert.ok(dicePalette(null, true).face(0).every(Number.isFinite))
})
