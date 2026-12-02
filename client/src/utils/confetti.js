// A clean confetti burst for a natural 20: small rectangles, streamers and dots that shoot up out of the die, flutter, fall under
// gravity and fade. It draws on its own full-screen canvas and removes it when it is done. The physics are plain functions so they
// can be tested without a browser.
const rnd = (random, a, b) => a + random() * (b - a)

// One burst of `count` pieces from (x, y), in a cone around `angle` (radians, -PI/2 = straight up).
export function makePieces({ x, y, colors, count = 120, angle = -Math.PI / 2, spread = 1.15, speed = [520, 1350], delay = 0, random = Math.random }) {
  return Array.from({ length: count }, () => {
    const a = angle + (random() - 0.5) * spread * 2, v = rnd(random, speed[0], speed[1])
    const kind = random()
    return {
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      rot: random() * Math.PI * 2, vr: rnd(random, -9, 9), phase: random() * Math.PI * 2, flutter: rnd(random, 3, 8),
      w: kind < 0.55 ? rnd(random, 6, 11) : kind < 0.8 ? rnd(random, 3, 5) : rnd(random, 5, 8), // rectangles, thin streamers, dots
      h: kind < 0.55 ? rnd(random, 10, 18) : kind < 0.8 ? rnd(random, 16, 30) : 0,
      round: kind >= 0.8,
      color: colors[Math.floor(random() * colors.length)],
      age: -delay, life: rnd(random, 2.3, 3.4),
    }
  })
}

// Moves every piece forward by dt seconds. Returns how many are still alive.
export function stepPieces(pieces, dt, gravity = 1650) {
  let alive = 0
  for (const p of pieces) {
    p.age += dt
    if (p.age < 0 || p.age >= p.life) continue
    alive++
    p.vx *= Math.exp(-1.5 * dt)
    p.vy = p.vy * Math.exp(-0.9 * dt) + gravity * dt
    p.phase += p.flutter * dt
    p.x += (p.vx + Math.sin(p.phase) * 38) * dt
    p.y += p.vy * dt
    p.rot += p.vr * dt
  }
  return alive + pieces.filter(p => p.age < 0).length
}

export function drawPieces(ctx, pieces) {
  for (const p of pieces) {
    if (p.age < 0 || p.age >= p.life) continue
    const left = p.life - p.age
    ctx.globalAlpha = Math.min(1, left / 0.6) // fade out over the last 0.6s
    ctx.fillStyle = p.color
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot)
    if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2); ctx.fill() }
    else { ctx.scale(1, Math.cos(p.phase * 1.3)); ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h) } // the flip makes each piece tumble
    ctx.restore()
  }
  ctx.globalAlpha = 1
}

// Fires the celebration at a point on the screen (px). `colors` come from the theme; `from` adds side cannons at the bottom corners of
// the given box ({ left, right, bottom }), pointing up and inward.
export function fireConfetti({ x, y, colors, box = null }) {
  if (typeof document === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const canvas = document.createElement('canvas')
  const dpr = Math.min(devicePixelRatio || 1, 2)
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '9999' })
  canvas.setAttribute('aria-hidden', 'true')
  document.body.appendChild(canvas)
  const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr)
  const pieces = [
    ...makePieces({ x, y, colors, count: 130 }),
    ...makePieces({ x, y, colors, count: 70, spread: 1.5, speed: [350, 1000], delay: 0.14 }),
    ...(box ? [
      ...makePieces({ x: box.left, y: box.bottom, colors, count: 55, angle: -Math.PI / 2 + 0.55, spread: 0.45, speed: [900, 1700], delay: 0.05 }),
      ...makePieces({ x: box.right, y: box.bottom, colors, count: 55, angle: -Math.PI / 2 - 0.55, spread: 0.45, speed: [900, 1700], delay: 0.05 }),
    ] : []),
  ]
  let last = performance.now(), raf = 0
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now
    const alive = stepPieces(pieces, dt)
    ctx.clearRect(0, 0, innerWidth, innerHeight)
    drawPieces(ctx, pieces)
    if (alive > 0) raf = requestAnimationFrame(frame); else canvas.remove()
  }
  raf = requestAnimationFrame(frame)
  setTimeout(() => { cancelAnimationFrame(raf); canvas.remove() }, 6000) // never leave a canvas behind
}
