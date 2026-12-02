import test from 'node:test'
import assert from 'node:assert/strict'
process.env.JWT_SECRET ||= 'test-secret'
const { finishSentence } = await import('./ai.js')

test('a reply cut off at the length ceiling ends on its last finished sentence', () => {
  assert.equal(finishSentence('Where do they begin? What part of Coruscant do these outsiders inhabit, and what', 'MAX_TOKENS'), 'Where do they begin?')
  assert.equal(finishSentence('What is the first place they find themselves. Then who', 'MAX_TOKENS'), 'What is the first place they find themselves.')
})

test('a reply that finished normally is left exactly as it is', () => {
  assert.equal(finishSentence('What happens next', 'STOP'), 'What happens next')
  assert.equal(finishSentence('What happens next', undefined), 'What happens next')
})

test('if nothing in a cut-off reply is finished, it is left alone rather than emptied', () => {
  assert.equal(finishSentence('What part of the city do they', 'MAX_TOKENS'), 'What part of the city do they')
})
