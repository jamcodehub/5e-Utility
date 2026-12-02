import { useState, useEffect, useRef, useMemo } from 'react'
import { useTheme } from '../context/ThemeContext'
import { dicePalette, parseColor } from '../utils/dicePalette'
import { percentile, sidesOf } from '../utils/diceGeometry'
import { rollDie } from '../utils/dice'
import Dice3D from '../components/Dice3D'

// ---- True 3D dice drawn with three.js (components/Dice3D.jsx). This page chooses every result; the 3D scene throws the dice
// and lands each one on the number it was given. ----

// What the picker offers. d% is two d10s: a "tens" die (00-90) and a "units" die (0-9).
const CHOICES = [
  { id: 'd4', label: 'd4', sides: 4 }, { id: 'd6', label: 'd6', sides: 6 }, { id: 'd8', label: 'd8', sides: 8 },
  { id: 'd10', label: 'd10', sides: 10 }, { id: 'd100', label: 'd%', sides: 100 }, { id: 'd12', label: 'd12', sides: 12 }, { id: 'd20', label: 'd20', sides: 20 },
]
const tensLabel = n => String((n % 10) * 10).padStart(2, '0')
const unitsLabel = n => String(n % 10)
const plainLabel = n => String(n)
const modelsFor = id => (id === 'd100'
  ? [{ kind: 'd10', label: tensLabel, key: 'tens', rest: 10 }, { kind: 'd10', label: unitsLabel, key: 'units' }] // at rest it reads 00 + 1 = 1, like the Result box
  : [{ kind: id, label: plainLabel, key: id }])
// d% result: tens die (0, 10 ... 90) + units die (0-9); 00 + 0 counts as 100.
const combine = (id, faces) => (id === 'd100' ? percentile(faces[0], faces[1]) : faces[0])
const KIND_KEY = 'll_dice_kind'
const streakKey = id => (id === 'd20' ? 'll_dice_streaks' : `ll_dice_streaks_${id}`) // d20 keeps its original key
const loadStreaks = id => {
  try { const v = JSON.parse(localStorage.getItem(streakKey(id))); if (v && typeof v === 'object') return v } catch { /* ignore */ }
  return {}
}
const loadKind = () => {
  try { const k = localStorage.getItem(KIND_KEY); if (CHOICES.some(c => c.id === k)) return k } catch { /* ignore */ }
  return 'd20'
}

export default function Dice() {
  const { theme, lightMode } = useTheme()
  // Same rule the shell uses: a dark UI gets a light die, a light UI gets a dark one, both tinted by the theme's accent.
  const darkUI = theme !== 'light' && (!lightMode || theme === 'dark')
  const readPalette = () => dicePalette(parseColor(getComputedStyle(document.documentElement).getPropertyValue('--gold')), darkUI)
  const [palette, setPalette] = useState(readPalette)
  // The theme sets --gold after this page renders, so read it once the change has been applied.
  useEffect(() => { const id = requestAnimationFrame(() => setPalette(p => { const n = readPalette(); return n.key === p.key ? p : n })); return () => cancelAnimationFrame(id) }, [theme, lightMode]) // eslint-disable-line react-hooks/exhaustive-deps
  const isClassic = theme === 'light' || theme === 'classic'
  const scene = useRef(null)    // the 3D scene: roll() throws the dice, land() plays the landing effect
  const [noGL, setNoGL] = useState(false) // this browser cannot draw 3D; rolling still works, without the picture
  const [die, setDie] = useState(loadKind)
  const choice = CHOICES.find(c => c.id === die)
  const models = useMemo(() => modelsFor(die), [die])
  const [rolling, setRolling] = useState(false)
  const [result, setResult] = useState(null)
  const [displayValue, setDisplayValue] = useState(1)
  const [showConfetti, setShowConfetti] = useState(false)
  const [showRain, setShowRain] = useState(false)
  const [sink, setSink] = useState(false)
  const run = useRef({ value: null, count: 0 })
  const [best, setBest] = useState(() => loadStreaks(die))
  const timers = useRef([])

  // Choosing another die resets the tray: the new die pops in at the centre until you roll.
  useEffect(() => {
    timers.current.forEach(clearTimeout); timers.current = []
    setResult(null); setDisplayValue(1); setSink(false); setShowConfetti(false); setShowRain(false)
    setBest(loadStreaks(die)); run.current = { value: null, count: 0 }; setRolling(false)
    try { localStorage.setItem(KIND_KEY, die) } catch { /* ignore */ }
  }, [die])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  useEffect(() => {
    if (!showConfetti) return
    const timeout = setTimeout(() => setShowConfetti(false), 1200)
    return () => clearTimeout(timeout)
  }, [showConfetti])

  useEffect(() => {
    if (!showRain) return
    const t = setTimeout(() => setShowRain(false), 1400)
    return () => clearTimeout(t)
  }, [showRain])

  const roll = () => {
    if (rolling) return
    setRolling(true)
    setResult(null)
    setShowConfetti(false)
    setSink(false)

    // each die lands on a random face (crypto RNG, same as the rest of the site)
    const faces = models.map(m => rollDie(sidesOf(m.kind)))
    const finalValue = combine(die, faces)
    const duration = Math.floor(Math.random() * 500) + 550 // fast, forceful throw

    // The 3D scene tumbles each die through random orientations, slams it into the tray's wall and settles it on its face.
    scene.current?.roll(faces, duration + 150)

    // flicker display while throwing
    const sides = choice.sides
    let count = 0
    const flick = setInterval(() => {
      count += 1
      setDisplayValue(Math.floor(Math.random() * sides) + 1)
      if (count >= Math.max(8, Math.round(duration / 80))) clearInterval(flick)
    }, 60)
    timers.current.push(flick)

    // finalize after the throw animation completes
    timers.current.push(setTimeout(() => {
      setDisplayValue(finalValue)
      setResult(finalValue)
      // the landing: every die settles with a pop; a natural 20 also lights up with its rings, a natural 1 dims
      scene.current?.land(die === 'd20' && finalValue === 20 ? 'crit' : die === 'd20' && finalValue === 1 ? 'fail' : 'land')
      // the natural 20 / natural 1 celebrations belong to the d20
      if (die === 'd20' && finalValue === 20) setShowConfetti(true)
      if (die === 'd20' && finalValue === 1) { setSink(true); setShowRain(true) }
      const r = run.current
      r.count = r.value === finalValue ? r.count + 1 : 1
      r.value = finalValue
      setBest(prev => {
        if ((prev[finalValue] || 0) >= r.count) return prev
        const next = { ...prev, [finalValue]: r.count }
        try { localStorage.setItem(streakKey(die), JSON.stringify(next)) } catch { /* ignore */ }
        return next
      })
      setRolling(false)
    }, duration + 180))
  }

  return (
    <div className="page-content dice-page" style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, height: '100%', gap: 14, padding: '14px', overflowY: 'auto' }}>
      <div className="dice-stage" style={{ flex: 1, width: '100%', maxWidth: 1280, margin: '0 auto', display: 'flex', gap: 12, minHeight: 0 }}>
        <style>{`
          .dice-picker { display:flex; flex-direction:column; gap:8px; flex-shrink:0; width:64px; overflow-y:auto; padding:2px; }
          .dice-pick { height:50px; border-radius:6px; border:1px solid var(--border); background:var(--surface); color:var(--text-2); font:600 15px var(--font-ui); cursor:pointer; transition: background .12s ease, color .12s ease, border-color .12s ease; }
          .dice-pick:hover:not(:disabled) { border-color:var(--gold); color:var(--text); }
          .dice-pick[aria-pressed="true"] { background:var(--gold-bg); border-color:var(--gold); color:var(--gold); box-shadow: inset 0 -2px 0 color-mix(in srgb, var(--gold) 45%, transparent); }
          .dice-pick:disabled { opacity:.55; cursor:default; }
          .dice-tray { flex:1; min-width:0; position:relative; }
          .board-shell { width: 100%; height: 100%; background: rgba(255,255,255,0.02); border: 2px solid rgba(255,255,255,0.07); border-radius: 32px; position: relative; overflow: hidden; display:flex; align-items:center; justify-content:center; box-shadow: inset 0 12px 34px rgba(0,0,0,0.28); }
          .board-shell::before { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(255,255,255,0.02), transparent 26%, transparent 74%, rgba(255,255,255,0.01)); pointer-events:none; }
          .streaks { position:absolute; top:12px; right:16px; z-index:2; max-width:55%; text-align:right; font-size:11px; letter-spacing:.04em; color:var(--text-3); opacity:.8; pointer-events:auto; cursor:default; }
          .streaks b { color:var(--text-2); font-weight:600; }
          .dice-controls { display:flex; justify-content:stretch; align-items:stretch; gap:20px; width:100%; max-width:1280px; margin:0 auto; }
          .dice-btn { border:none; border-radius:22px; padding:32px 24px; font-family: 'var(--font-title)'; font-size:26px; font-weight:700; line-height:1; transition: transform .08s ease, filter .12s ease, opacity .12s ease, box-shadow .08s ease; white-space: nowrap; flex:1 1 0; text-align:center; }
          .dice-roll-btn {
            box-shadow: 0 5px 0 rgba(0,0,0,0.35), 0 8px 14px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.35);
          }
          .dice-roll-btn:disabled { opacity: .75; cursor: default; }
          .dice-result-btn {
            color: var(--text); border: 1px solid var(--border); cursor: default; overflow: hidden; text-overflow: ellipsis;
            box-shadow: 0 5px 0 rgba(0,0,0,0.35), 0 8px 14px rgba(0,0,0,0.25), inset 0 1px 0 rgba(255,255,255,0.12);
          }
          @media (max-width: 768px) {
            .dice-stage { flex-direction: column; }
            .dice-picker { flex-direction: row; width: 100%; overflow-x: auto; overflow-y: visible; }
            .dice-pick { flex: 1 0 52px; }
            .board-shell { min-height: 280px; }
            .dice-controls { margin-bottom: calc(64px + env(safe-area-inset-bottom, 0px)); gap: 10px; }
            .dice-btn { padding: 22px 14px; font-size: 17px; border-radius: 20px; min-height: 64px; }
            .dice-roll-btn { flex: 1.15 1 0; }
          }
          .confetti-overlay { position:fixed; inset:0; pointer-events:none; overflow:hidden; z-index:9999; }
          .confetti-piece { position:absolute; background:white; opacity:0.95; border-radius: 3px; animation: confetti-up 1200ms cubic-bezier(.2,.9,.2,1) forwards; }
          @keyframes confetti-up { 0%{ transform: translateY(0) rotate(0); opacity:1 } 100%{ transform: translateY(-120vh) rotate(720deg); opacity:0 } }
          .rain-overlay { position:fixed; inset:0; pointer-events:none; overflow:hidden; z-index:9998 }
          .rain-drop { position:absolute; background:linear-gradient(180deg, rgba(173,216,230,0.98), rgba(173,216,230,0.7)); opacity:0.95; border-radius: 2px; animation: rain-fall 900ms linear forwards; }
          @keyframes rain-fall { 0%{ transform: translateY(0) rotate(0); opacity:1 } 100%{ transform: translateY(120vh) rotate(30deg); opacity:0.04 } }
          .result-sink { animation: sink 900ms ease-in-out forwards; }
          @keyframes sink { 0%{ transform: translateY(0) scale(1) } 100%{ transform: translateY(14px) scale(0.94) } }
        `}</style>

        {/* Choose the die */}
        <div className="dice-picker" role="group" aria-label="Choose a die">
          {CHOICES.map(c => (
            <button key={c.id} type="button" className="dice-pick" aria-pressed={die === c.id} disabled={rolling} onClick={() => setDie(c.id)} title={c.id === 'd100' ? 'Percentile (two d10s)' : `Roll a ${c.label}`}>{c.label}</button>
          ))}
        </div>

        <div className="dice-tray">
          <div className="board-shell">
            <div className="streaks" title={`Best consecutive repeats of each number\n${Array.from({ length: Math.min(choice.sides, 20) }, (_, i) => `${i + 1}: ${best[i + 1] || 0}`).join('  ')}`}>
              {(() => {
                const top = Object.entries(best).filter(([, n]) => n >= 2).sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, 6)
                return top.length
                  ? <>Best streaks: {top.map(([v, n], i) => <span key={v}>{i > 0 && ' · '}<b>{v}</b>×{n}</span>)}</>
                  : 'Best streaks: none yet'
              })()}
            </div>
            <Dice3D key={die} ref={scene} models={models} palette={palette} onUnsupported={() => setNoGL(true)} />
            {noGL && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center', color: 'var(--text-3)', fontSize: 13, lineHeight: 1.6 }}>Your browser cannot draw the 3D dice, but rolling still works. The result shows below.</div>}

            {showConfetti && (
              <div className="confetti-overlay">
                {[...Array(28)].map((_, idx) => {
                  const left = Math.floor(Math.random() * 100)
                  const delay = Math.floor(Math.random() * 500)
                  const size = Math.floor(Math.random() * 10) + 6
                  return <div key={idx} className="confetti-piece" style={{ left: `${left}%`, bottom: '-10%', width: size + 'px', height: size * 1.6 + 'px', animationDelay: `${delay}ms` }} />
                })}
              </div>
            )}

            {showRain && (
              <div className="rain-overlay">
                {[...Array(40)].map((_, idx) => {
                  const left = Math.floor(Math.random() * 100)
                  const delay = Math.floor(Math.random() * 400)
                  const w = Math.floor(Math.random() * 4) + 2
                  return <div key={idx} className="rain-drop" style={{ left: `${left}%`, top: '-6%', width: `${w}px`, height: `${w * 8}px`, animationDelay: `${delay}ms` }} />
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="dice-controls">
        <button className={`dice-btn dice-result-btn ${sink ? 'result-sink' : ''}`} disabled style={{
          background: isClassic ? '#f2f2f2' : 'var(--surface)',
          color: isClassic ? '#111111' : 'var(--text)',
          textShadow: isClassic ? '0 0 1px #fff, 0 0 2px #fff' : 'none',
        }}>
          Result: {result || displayValue}
        </button>
        <button className="dice-btn dice-roll-btn" onClick={roll} disabled={rolling} style={{
          background: isClassic ? '#111111' : 'var(--gold)',
          color: isClassic ? '#ffffff' : '#2a1a00',
        }}>Roll {choice.label}</button>
      </div>
    </div>
  )
}
