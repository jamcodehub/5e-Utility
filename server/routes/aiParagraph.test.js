import test from 'node:test'
import assert from 'node:assert/strict'
process.env.JWT_SECRET ||= 'test-secret'
const { questionOnItsOwnLine } = await import('./ai.js')

test('a closing question that ran into the story paragraph gets its own paragraph', () => {
  const story = 'They drop out of hyperspace near a forgotten outpost where they can finally inspect the cargo. However, the artifact attracts a local syndicate.'
  assert.equal(questionOnItsOwnLine(`${story} Which sort of isolated location would you like them to stumble into?`), `${story}\n\nWhich sort of isolated location would you like them to stumble into?`)
})

test('replies that already have a paragraph break, or no story before the question, are left alone', () => {
  assert.equal(questionOnItsOwnLine('A long enough story paragraph goes here, said plainly.\n\nWhat next?'), 'A long enough story paragraph goes here, said plainly.\n\nWhat next?')
  assert.equal(questionOnItsOwnLine('Where does it begin?'), 'Where does it begin?')
  assert.equal(questionOnItsOwnLine('Who are they? Where do they go?'), 'Who are they? Where do they go?', 'two short questions are not split')
  assert.equal(questionOnItsOwnLine('The story ends here with a statement.'), 'The story ends here with a statement.')
  assert.equal(questionOnItsOwnLine(''), '')
})
