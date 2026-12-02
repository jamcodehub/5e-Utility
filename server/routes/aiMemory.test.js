import test from 'node:test'
import assert from 'node:assert/strict'
process.env.JWT_SECRET ||= 'test-secret'
const { memoryFrom, memoryPrompt } = await import('./ai.js')

test('the DM\'s answer is remembered together with the question it answered', () => {
  const e = memoryFrom([{ role: 'user', text: 'Help me build my world. Ask me your first question.' }, { role: 'model', text: 'What is the mood?' }, { role: 'user', text: 'Grim and wet.' }])
  assert.deepEqual(e, { q: 'What is the mood?', a: 'Grim and wet.' })
})

test('the starter button, empty answers and a reply with no DM message are never remembered', () => {
  assert.equal(memoryFrom([{ role: 'user', text: 'Help me build my world. Ask me your first question.' }]), null)
  assert.equal(memoryFrom([{ role: 'user', text: ' ' }]), null)
  assert.equal(memoryFrom([{ role: 'user', text: 'ok' }, { role: 'model', text: 'Why?' }]), null)
  assert.equal(memoryFrom([]), null)
})

test('an answer with no question before it is still remembered, and long text is limited', () => {
  assert.deepEqual(memoryFrom([{ role: 'user', text: 'A salt marsh' }]), { q: '', a: 'A salt marsh' })
  assert.equal(memoryFrom([{ role: 'user', text: 'x'.repeat(2000) }]).a.length, 600)
})

test('memory goes back into the prompt as the DM\'s own words, newest last, and nothing is added when empty', () => {
  assert.equal(memoryPrompt([]), '')
  assert.equal(memoryPrompt(undefined), '')
  const p = memoryPrompt([{ q: 'Where?', a: 'A coast' }, { q: '', a: 'Grim' }])
  assert.match(p, /Asked: Where\?\nDM said: A coast/)
  assert.match(p, /DM said: Grim/)
  assert.ok(p.indexOf('A coast') < p.indexOf('Grim'))
  const big = memoryPrompt(Array.from({ length: 80 }, (_, i) => ({ q: '', a: `answer ${i} ${'z'.repeat(200)}` })))
  assert.ok(big.length < 3300, 'the memory in the prompt is limited in size')
  assert.match(big, /answer 79/, 'the newest answers are the ones kept')
})
