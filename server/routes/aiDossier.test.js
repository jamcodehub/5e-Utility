import test from 'node:test'
import assert from 'node:assert/strict'
process.env.JWT_SECRET ||= 'test-secret'
import { formatDossier, DOSSIER_BUDGET } from '../lib/campaignDossier.js'
const { thinkingFor, guideMode } = await import('./ai.js')

const full = {
  campaign: { name: 'Gull Rock', setting: 'A drowned coast', description: 'Lighthouses are going dark.' },
  guide: { story: 'The lamps fail one by one.', currentArc: 'The party reaches the harbour.', lastSession: 'They met Oriel.', worldNotes: 'Tides are holy.',
    npcs: [{ name: 'Oriel Vane', description: 'Harbour master', characterRelation: 'Mira\'s aunt' }],
    quests: [{ title: 'Relight the lamp', description: 'Row to the rock', status: 'active', kind: 'main' }] },
  lore: [{ title: 'Gull Rock', tag: 'location', content: 'A tidal island' }, { title: 'Tide Choir', tag: 'faction', content: 'A sea cult' }],
  sessions: [{ session: 2, title: 'The Rock', content: 'Fight on the stairs.' }, { session: 1, title: 'Arrival', content: 'Landing.' }],
}

test('the dossier reads every place the DM keeps notes', () => {
  const d = formatDossier(full)
  for (const want of ['Name: Gull Rock', 'A drowned coast', 'Lighthouses are going dark', 'The lamps fail one by one', 'The party reaches the harbour', 'They met Oriel', 'Tides are holy',
    'Oriel Vane (Mira\'s aunt): Harbour master', '[active, main] Relight the lamp', 'Places:\n- Gull Rock: A tidal island', 'Factions:\n- Tide Choir: A sea cult', 'Session 2: The Rock', 'Session 1: Arrival'])
    assert.ok(d.includes(want), `missing: ${want}`)
  assert.ok(d.indexOf('Session 2') < d.indexOf('Session 1'), 'newest session first')
})

test('an empty campaign gives an empty dossier, and blank entries are skipped', () => {
  assert.equal(formatDossier({}), '')
  assert.equal(formatDossier({ guide: { npcs: [{ name: ' ' }], quests: [{ title: '' }] }, lore: [{ title: '' }], sessions: [{ content: ' ' }] }), '')
})

test('a huge campaign is trimmed to the budget, keeping the most important notes first', () => {
  const big = { ...full, guide: { ...full.guide, story: 'S'.repeat(6000) }, lore: Array.from({ length: 80 }, (_, i) => ({ title: `L${i}`, tag: 'npc', content: 'c'.repeat(500) })),
    sessions: Array.from({ length: 10 }, (_, i) => ({ session: 10 - i, title: `T${i}`, content: 'x'.repeat(4000) })) }
  const d = formatDossier(big, 12000)
  assert.ok(d.length <= 12000 + 60, 'stays inside the budget')
  assert.ok(d.includes('The lamps fail') === false || d.includes('Name: Gull Rock'), 'the campaign header is always there')
  assert.ok(d.startsWith('## Campaign'))
  assert.ok(formatDossier(big).length <= DOSSIER_BUDGET + 60)
})

test('story building thinks harder on the bigger models, and the quick lite model and questions stay light', () => {
  assert.equal(thinkingFor('gemini-3.8-flash', 'build').thinkingConfig.thinkingLevel, 'medium')
  assert.equal(thinkingFor('gemini-3.8-flash', 'ask').thinkingConfig.thinkingLevel, 'low')
  assert.equal(thinkingFor('gemini-3.5-flash-lite', 'build').thinkingConfig.thinkingLevel, 'low')
  assert.equal(thinkingFor('gemini-2.5-flash', 'build').thinkingConfig.thinkingBudget, 2048)
  assert.equal(thinkingFor('gemini-2.5-flash', 'ask').thinkingConfig.thinkingBudget, 0)
  assert.deepEqual(thinkingFor('gemini-flash-latest', 'ask'), {})
})
