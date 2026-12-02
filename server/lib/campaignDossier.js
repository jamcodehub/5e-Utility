// Everything the DM has written about a campaign, laid out as one readable document for the AI. It is built fresh from the database
// on every message, so it is always current and there is no second copy to go stale. Sections run in order of importance and the
// whole thing is trimmed to a budget (about 10,000 words), so the most important notes are never the ones cut.
const clip = (v, n) => (typeof v === 'string' ? v.replace(/\r/g, '').trim().slice(0, n) : '')
const has = (v) => typeof v === 'string' && v.trim().length > 0

export const DOSSIER_BUDGET = 40000

export function formatDossier({ campaign = {}, guide = null, lore = [], sessions = [] } = {}, budget = DOSSIER_BUDGET) {
  const parts = []
  const add = (title, body) => { if (has(body)) parts.push(`## ${title}\n${body.trim()}`) }

  add('Campaign', [
    campaign.name && `Name: ${campaign.name}`,
    has(campaign.setting) && `Setting: ${clip(campaign.setting, 400)}`,
    has(campaign.description) && `Pitch: ${clip(campaign.description, 1200)}`,
  ].filter(Boolean).join('\n'))

  const g = guide || {}
  add('Story so far', clip(g.story, 6000))
  add('Current arc', clip(g.currentArc, 3000))
  add('What happened last session', clip(g.lastSession, 3000))
  add('World notes', clip(g.worldNotes, 5000))

  add('NPCs in the campaign guide', (g.npcs || []).filter(n => has(n.name)).slice(0, 40)
    .map(n => `- ${clip(n.name, 80)}${has(n.characterRelation) ? ` (${clip(n.characterRelation, 120)})` : ''}: ${clip(n.description, 600)}`).join('\n'))
  add('Quests', (g.quests || []).filter(q => has(q.title)).slice(0, 40)
    .map(q => `- [${[q.status, q.kind].filter(Boolean).join(', ') || 'open'}] ${clip(q.title, 120)}: ${clip(q.description, 500)}`).join('\n'))

  // Lore cards, grouped by what they are.
  const byTag = {}
  for (const l of lore.filter(x => has(x.title)).slice(0, 80)) (byTag[l.tag || 'npc'] ||= []).push(l)
  const TAGS = [['npc', 'NPCs'], ['location', 'Places'], ['faction', 'Factions'], ['boss', 'Bosses'], ['enemy', 'Enemies'], ['event', 'Events'], ['item', 'Items']]
  add('Lore cards', TAGS.filter(([t]) => byTag[t]?.length)
    .map(([t, label]) => `${label}:\n${byTag[t].map(l => `- ${clip(l.title, 80)}: ${clip(l.content, 500)}`).join('\n')}`).join('\n\n'))

  // The DM's session plans: the newest in full, older ones shortened. `sessions` is expected newest first.
  add('Session plans (newest first)', sessions.filter(s => has(s.content) || has(s.title)).slice(0, 10)
    .map((s, i) => `Session ${s.session ?? '?'}${has(s.title) ? `: ${clip(s.title, 100)}` : ''}\n${clip(s.content, i < 2 ? 4000 : 1200)}`).join('\n\n'))

  let out = ''
  for (const p of parts) {
    if (out.length + p.length + 2 > budget) { out += `${out ? '\n\n' : ''}${p.slice(0, Math.max(0, budget - out.length - 40))}\n[...cut to fit]`; break }
    out += `${out ? '\n\n' : ''}${p}`
  }
  return out
}
