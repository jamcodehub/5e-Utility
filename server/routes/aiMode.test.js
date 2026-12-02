import test from 'node:test'
import assert from 'node:assert/strict'
process.env.JWT_SECRET ||= 'test-secret'
const { guideMode } = await import('./ai.js')
const u = (text) => ({ role: 'user', text }), m = (text) => ({ role: 'model', text })
const START = u('Help me build my world. Ask me your first question.')

test('a new conversation starts by asking', () => {
  assert.equal(guideMode([START], []), 'ask')
  assert.equal(guideMode([START, m('Where is it?'), u('A salt marsh')], []), 'ask')
})

test('after about three answers the guide switches to building', () => {
  const chat = [START, m('Q1?'), u('Coruscant'), m('Q2?'), u('Upper city'), m('Q3?'), u('They are outsiders')]
  assert.equal(guideMode(chat, []), 'build')
  assert.equal(guideMode(chat.slice(0, 5), []), 'ask', 'two answers is still asking')
})

test('what the guide remembers from earlier conversations counts, so a returning DM is not quizzed from scratch', () => {
  assert.equal(guideMode([START], [{ a: 'x' }, { a: 'y' }, { a: 'z' }]), 'build')
  assert.equal(guideMode([START], [{ a: 'x' }]), 'ask')
  assert.equal(guideMode([START, m('Q?'), u('more')], [{ a: 'x' }, { a: 'y' }]), 'build', 'two remembered plus the answer just given')
})

test('asking for help, ideas or story switches to building straight away', () => {
  for (const t of ['less questions more help', 'give me a paragraph of story', 'I am stuck', 'any ideas?', 'write something']) assert.equal(guideMode([START, m('Q?'), u(t)], []), 'build', t)
  assert.equal(guideMode([START, m('Q?'), u('A salt marsh')], []), 'ask')
})

test('the starter button itself ("Help me build my world") does not count as asking for help', () => {
  assert.equal(guideMode([START], []), 'ask')
})
