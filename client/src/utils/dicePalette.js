// Dice colours that follow the theme, as they did before the 3D dice: a dark UI gets a light die, a light UI gets a dark one,
// both tinted by the theme's accent (--gold), with a little shading that varies from face to face. Pure functions, no DOM.
export const parseColor = (str) => {
  const s = String(str || '').trim()
  let m = s.match(/^#([0-9a-f]{3})$/i)
  if (m) return [...m[1]].map(c => parseInt(c + c, 16))
  m = s.match(/^#([0-9a-f]{6})$/i)
  if (m) return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16))
  m = s.match(/^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/i)
  if (m) return [m[1], m[2], m[3]].map(Number)
  return null
}

// color-mix(in srgb, a pct%, b): `pct` percent of a, the rest b.
export const mixRgb = (a, b, pct) => a.map((v, i) => Math.round(v * (pct / 100) + b[i] * (1 - pct / 100)))
export const css = (c, a = 1) => (a === 1 ? `rgb(${c[0]}, ${c[1]}, ${c[2]})` : `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`)
export const hexOf = (c) => `#${c.map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`

const hex = (h) => parseColor(h)
const FALLBACK_GOLD = [212, 177, 90]

// The confetti colours: the theme's accent in a few shades, plus white on a dark UI (it would vanish on a light one).
export function confettiColors(pal) {
  const g = pal.gold, light = (p) => css(mixRgb(g, [255, 255, 255], p)), deep = (p) => css(mixRgb(g, [0, 0, 0], p))
  const base = [light(100), light(70), light(45), deep(75), css(pal.accent), css(pal.hot(19))]
  return pal.dark ? [...base, '#ffffff', '#ffffff'] : [...base, deep(55)]
}

// `gold` is [r, g, b]; `dark` is true when the UI is dark (so the die is light). Face i is 0-based.
export function dicePalette(gold, dark) {
  const g = gold || FALLBACK_GOLD
  const shade = (i) => (i * 7) % 5 // 0..4, a different small step on each face
  if (dark) {
    const face = (i) => mix(g, '#f4f1e8', 16 + shade(i) * 5)
    return build(g, dark, face, mixRgb(g, hex('#120f08'), 35), { edge: mixRgb(g, hex('#120f08'), 45), edgeOpacity: 0.3, textShadow: 'rgba(255,255,255,0.35)' })
  }
  const face = (i) => mix(g, '#14110c', 34 + shade(i) * 7)
  return build(g, dark, face, mixRgb(g, hex('#f8f3e6'), 20), { edge: [255, 255, 255], edgeOpacity: 0.45, textShadow: 'rgba(0,0,0,0.35)' })
}
const mix = (g, base, pct) => mixRgb(g, hex(base), pct)

function build(g, dark, face, text, extra) {
  // The tint for the glow, rings, specks and the rim light: a lighter version of the accent so it reads on any background.
  const accent = mixRgb(g, [255, 255, 255], dark ? 80 : 70)
  return {
    dark, gold: g, accent, text, ...extra,
    face,                                   // i -> [r, g, b]
    faceLow: (i) => mixRgb(face(i), [0, 0, 0], 88), // slightly darker, for the gradient across a face
    hot: (i) => mixRgb(face(i), [255, 255, 255], dark ? 65 : 72), // the face a d20 is proud of: the 20
    key: `${dark ? 'd' : 'l'}${g.join(',')}`,
  }
}
