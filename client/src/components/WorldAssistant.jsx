import { useState, useRef, useEffect } from 'react'
import { api } from '../context/AuthContext'
import { useWorldAssistant } from '../context/WorldAssistantContext'

// A question-only world-building guide: it never writes campaign content, it asks the DM
// questions so the DM stays the author. State lives in WorldAssistantContext, so a pending
// reply keeps working while you move between pages.
export default function WorldAssistant({ campaignId, onClose }) {
  const { messages, busy, error, send, clear, markRead, usage, refreshUsage } = useWorldAssistant(campaignId)
  const [draft, setDraft] = useState('')
  const endRef = useRef(null)

  useEffect(() => { markRead() }, [messages.length]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { refreshUsage() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // What the guide remembers for this campaign (your answers, kept on the server so every conversation and device has them).
  const [memory, setMemory] = useState([])
  const loadMemory = () => api(`/ai/memory?campaignId=${campaignId}`).then(r => setMemory(r.entries || [])).catch(() => {})
  useEffect(() => { loadMemory() }, [campaignId, messages.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const forget = async (id) => {
    setMemory(m => (id ? m.filter(e => e.id !== id) : []))
    try { await api(`/ai/memory?campaignId=${campaignId}${id ? `&entryId=${id}` : ''}`, { method: 'DELETE' }) } catch { loadMemory() }
  }
  const left = usage?.guide ? Math.max(0, usage.guide.limit - usage.guide.used) : null
  // Scroll only the message list (scrollIntoView would also scroll the page sideways while the panel is off-screen).
  useEffect(() => { const el = endRef.current?.parentElement; if (el) el.scrollTop = el.scrollHeight }, [messages, busy])

  const submit = (text, opts) => { const t = text.trim(); if (!t || busy) return; setDraft(''); send(t, opts) }

  const bubble = (m, i) => (
    <div key={i} style={{
      alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '92%', whiteSpace: 'pre-wrap',
      padding: '8px 11px', borderRadius: 4, fontSize: 13, lineHeight: 1.5,
      background: m.role === 'user' ? 'var(--gold-bg)' : 'var(--surface2)',
      border: `1px solid ${m.role === 'user' ? 'var(--gold-border)' : 'var(--border)'}`,
      color: 'var(--text)',
    }}>{m.text}</div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <div style={{ padding: '14px 14px 10px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontFamily: 'var(--font-title)', fontSize: 13, color: 'var(--gold)', letterSpacing: '0.04em' }}>World-building guide</span>
          {onClose && <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close the guide" style={{ marginLeft: 'auto', marginRight: 6, padding: '4px 10px', fontSize: 13 }}>✕ Close</button>}
          {messages.length > 0 && <button className="btn btn-ghost btn-sm" onClick={() => { if (window.confirm('Clear this conversation? What the guide remembers about your world stays.')) clear() }} style={{ padding: '2px 8px', fontSize: 11 }}>Clear</button>}
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4, lineHeight: 1.5 }}>Asks a few questions, then helps you build. You decide what stays.</div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}>
        {messages.length === 0 && !busy && (
          <div style={{ textAlign: 'center', padding: '24px 6px', color: 'var(--text-2)', fontSize: 13, lineHeight: 1.6 }}>
            Stuck on your setting, factions or plot? I'll ask the questions that help you decide.
            <div style={{ marginTop: 14 }}>
              <button className="btn btn-primary btn-sm" onClick={() => submit('Help me build my world. Ask me your first question.')}>Start with a question</button>
            </div>
          </div>
        )}
        {messages.map(bubble)}
        {busy && <div style={{ alignSelf: 'flex-start', fontSize: 12, color: 'var(--text-3)' }}>Reading your campaign notes and thinking it over… this can take a few seconds. You can keep working, it will be here when you're back.</div>}
        {error && (
          <div role="alert" style={{ fontSize: 12, color: 'var(--red)' }}>
            {error}
            {messages.length > 0 && messages[messages.length - 1].role === 'user' && (
              <button className="btn btn-ghost btn-sm" style={{ marginLeft: 8, padding: '1px 8px', fontSize: 11 }} onClick={() => submit(messages[messages.length - 1].text, { retry: true })}>Retry</button>
            )}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {memory.length > 0 && (
        <details style={{ borderTop: '1px solid var(--border)', padding: '6px 12px', fontSize: 12, color: 'var(--text-2)' }}>
          <summary style={{ cursor: 'pointer', userSelect: 'none', color: 'var(--text-3)' }}>The guide remembers {memory.length} thing{memory.length === 1 ? '' : 's'} you told it</summary>
          <div style={{ maxHeight: 170, overflowY: 'auto', marginTop: 6 }}>
            {[...memory].reverse().map(e => (
              <div key={e.id} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '4px 0', borderBottom: '1px dotted var(--border)' }}>
                <div style={{ flex: 1, minWidth: 0, lineHeight: 1.4 }}>
                  {e.q && <div style={{ color: 'var(--text-3)', fontSize: 11 }}>{e.q}</div>}
                  <div style={{ color: 'var(--text)' }}>{e.a}</div>
                </div>
                <button type="button" onClick={() => forget(e.id)} aria-label="Forget this" title="Forget this" style={{ background: 'none', border: 'none', color: 'var(--text-3)', cursor: 'pointer', padding: '0 2px', fontSize: 13 }}>✕</button>
              </div>
            ))}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { if (window.confirm('Make the guide forget everything you have told it for this campaign?')) forget(null) }} style={{ marginTop: 6, padding: '2px 8px', fontSize: 11 }}>Forget everything</button>
        </details>
      )}

      <form onSubmit={(e) => { e.preventDefault(); submit(draft) }} style={{ padding: 10, borderTop: '1px solid var(--border)', display: 'flex', gap: 8, alignItems: 'flex-end' }}>
        <textarea
          className="input" rows={2} value={draft} placeholder="Answer, or say what you're unsure about…"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(draft) } }}
          style={{ flex: 1, resize: 'none', fontSize: 16 }} maxLength={2000}
        />
        <button className="btn btn-primary btn-sm" type="submit" disabled={busy || !draft.trim() || left === 0}>Send</button>
      </form>
      {left !== null && <div style={{ padding: '0 12px 10px', fontSize: 11, color: left === 0 ? 'var(--red)' : 'var(--text-3)' }}>{left === 0 ? `You have used this month's ${usage.guide.limit} guide messages. They start again on the 1st.` : `${left} of ${usage.guide.limit} guide messages left this month`}</div>}
    </div>
  )
}
