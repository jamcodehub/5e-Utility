import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import {
  WebGLRenderer, Scene, PerspectiveCamera, PMREMGenerator, DirectionalLight, AmbientLight, Group, Mesh, MeshPhysicalMaterial, MeshBasicMaterial,
  LineSegments, LineBasicMaterial, EdgesGeometry, Sprite, SpriteMaterial, TorusGeometry, BufferGeometry, BufferAttribute, Points, PointsMaterial,
  CanvasTexture, Color, SRGBColorSpace, ACESFilmicToneMapping, MathUtils,
} from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { buildDie3D, faceQuaternion, throwPath, samplePath, tumble, COLS, ROWS, CELL, FONT } from '../utils/dice3d'
import { css, hexOf } from '../utils/dicePalette'

// The dice are real 3D objects drawn with three.js, in the look of the portfolio's d20 hero: a physical material with a clearcoat,
// numbers from a texture atlas, edge lines, a soft glow behind, and two rings that appear when a die lands on a 20. Every colour
// comes from `palette` (see utils/dicePalette.js), so the dice follow the site's theme.
// The page decides every result first; this component only throws the dice and lands each on the number it was given.
const VIEW_FOV = 35, CAM_Z = 7
const HALF_H = Math.tan(MathUtils.degToRad(VIEW_FOV / 2)) * CAM_Z // world units from the centre to the top of the view at z = 0

// The number atlas for one die: `count` numbered cells, each a purple gradient with the number in white (6 and 9 underlined).
function drawAtlas(c, kind, count, label, pal) {
  const g = c.getContext('2d')
  g.clearRect(0, 0, c.width, c.height)
  const top = count === 20 // the 20 is lighter and glows
  for (let i = 0; i < count; i++) {
    const n = i + 1, x = (i % COLS) * CELL, y = Math.floor(i / COLS) * CELL
    const hot = top && n === 20
    const grd = g.createLinearGradient(x, y, x + CELL, y + CELL)
    grd.addColorStop(0, css(hot ? pal.hot(i) : pal.face(i))); grd.addColorStop(1, css(hot ? pal.face(i) : pal.faceLow(i)))
    g.fillStyle = grd; g.fillRect(x, y, CELL, CELL)
    const text = label(n)
    const size = CELL * 0.92 * FONT[kind] * (text.length >= 3 ? 0.72 : text.length === 2 ? 0.86 : 1) * 1.1
    g.textAlign = 'center'; g.textBaseline = 'middle'
    g.font = `700 ${size}px "Alegreya", Georgia, serif`
    g.shadowColor = hot ? css(pal.accent, 0.9) : pal.textShadow; g.shadowBlur = hot ? 22 : 6
    g.fillStyle = css(pal.text)
    const cx = x + CELL / 2, cy = y + CELL / 2 + size * 0.04
    g.fillText(text, cx, cy)
    if (n === 6 || n === 9) { g.shadowBlur = 0; g.fillRect(cx - size * 0.34, cy + size * 0.5, size * 0.68, Math.max(4, size * 0.07)) }
  }
}
function buildAtlas(kind, count, label, pal) {
  const c = document.createElement('canvas')
  c.width = COLS * CELL; c.height = ROWS * CELL
  drawAtlas(c, kind, count, label, pal)
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace; tex.anisotropy = 8
  return tex
}

// A white soft dot; each use tints it with the material's own colour, so it follows the theme.
function softDot() {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d'), grd = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128)
  return new CanvasTexture(c)
}

const outElastic = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : Math.pow(2, -10 * p) * Math.sin((p * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1)
const outBack = (p) => 1 + 2.3 * Math.pow(p - 1, 3) + 1.3 * Math.pow(p - 1, 2)
const clamp01 = (v) => Math.min(1, Math.max(0, v))

const Dice3D = forwardRef(function Dice3D({ models, palette, onUnsupported }, ref) {
  const canvasRef = useRef(null)
  const api = useRef(null)
  const palRef = useRef(palette)
  palRef.current = palette
  // A new theme recolours the dice that are already on the tray; nothing is rebuilt and nothing resets.
  useEffect(() => { api.current?.setPalette(palette) }, [palette])

  useImperativeHandle(ref, () => ({
    roll: (nums, duration) => api.current?.roll(nums, duration),
    land: (effect) => api.current?.land(effect),
    ready: () => !!api.current,
  }), [])

  useEffect(() => {
    let disposed = false, raf = 0
    const cleanups = []
    ;(async () => {
      await Promise.race([document.fonts.load('700 80px "Alegreya"'), new Promise(r => setTimeout(r, 1500))])
      if (disposed) return
      const canvas = canvasRef.current
      let renderer
      try { renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true }) } catch { onUnsupported?.(); return }
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
      renderer.toneMapping = ACESFilmicToneMapping

      const scene = new Scene()
      const pmrem = new PMREMGenerator(renderer)
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
      scene.environmentIntensity = 0.6
      const camera = new PerspectiveCamera(VIEW_FOV, 1, 0.1, 100)
      camera.position.z = CAM_Z
      const key = new DirectionalLight('#ffffff', 2.2); key.position.set(-3, 4, 5)
      const rim = new DirectionalLight('#ffffff', 1.4); rim.position.set(4, -2, -3)
      scene.add(key, rim, new AmbientLight('#ffffff', 0.5))

      // Floating purple specks behind the dice
      const COUNT = 220, sp = new Float32Array(COUNT * 3)
      for (let i = 0; i < COUNT; i++) {
        const r = 3 + Math.random() * 8, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1)
        sp.set([r * Math.sin(ph) * Math.cos(th), r * Math.sin(ph) * Math.sin(th) * 0.7, r * Math.cos(ph) - 4], i * 3)
      }
      const spGeo = new BufferGeometry(); spGeo.setAttribute('position', new BufferAttribute(sp, 3))
      const specks = new Points(spGeo, new PointsMaterial({ size: 0.05, map: softDot(), color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false }))
      scene.add(specks)

      let W = 1, H = 1, upp = 0.01 // canvas size in px, world units per pixel
      let dieHalfPx = 50
      const measure = () => {
        W = canvas.clientWidth || 1; H = canvas.clientHeight || 1
        renderer.setSize(W, H, false)
        camera.aspect = W / H; camera.updateProjectionMatrix()
        upp = (2 * HALF_H) / H
        dieHalfPx = MathUtils.clamp(H * 0.16, 52, Math.max(52, W * 0.2))
      }
      measure()
      const ro = new ResizeObserver(() => { measure(); layoutResting() })
      ro.observe(canvas)
      cleanups.push(() => ro.disconnect())

      // ── the dice ──
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
      const dice = models.map((m, i) => {
        const { geometry, faces } = buildDie3D(m.kind)
        const sides = faces.length
        const pal = palRef.current
        const atlas = buildAtlas(m.kind, sides, m.label, pal)
        const mat = new MeshPhysicalMaterial({
          map: atlas, roughness: 0.3, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12, flatShading: true,
          emissive: new Color('#ffffff'), emissiveMap: atlas, emissiveIntensity: 0,
        })
        const mesh = new Mesh(geometry, mat)
        const edges = new LineSegments(new EdgesGeometry(geometry), new LineBasicMaterial({ color: hexOf(pal.edge), transparent: true, opacity: pal.edgeOpacity }))
        edges.scale.setScalar(1.002); mesh.add(edges)
        const glow = new Sprite(new SpriteMaterial({ map: softDot(), color: hexOf(pal.accent), transparent: true, depthWrite: false }))
        glow.scale.setScalar(5); glow.position.z = -1.2
        const ringMat = () => new MeshBasicMaterial({ color: hexOf(pal.accent), transparent: true, opacity: 0, depthWrite: false })
        const ringA = new Mesh(new TorusGeometry(1.5, 0.008, 8, 200), ringMat()), ringB = new Mesh(new TorusGeometry(1.75, 0.005, 8, 200), ringMat())
        ringA.rotation.x = 1.32; ringB.rotation.set(1.18, 0.3, 0)
        const float = new Group(), holder = new Group()
        float.add(holder); holder.add(glow, mesh, ringA, ringB); scene.add(float)
        const d = {
          pal, m, faces, sides, geometry, atlas, mat, mesh, edges, glow, ringA, ringB, float, holder,
          pos: { x: 0, y: 0 },                                  // px from the tray's centre (screen y points down)
          q: faceQuaternion(faces, m.rest || 1, m.kind),         // current orientation (resting on face 1, or the model's own resting face)
          anim: null, fx: { emissive: 0, emissiveTo: 0, rings: 0, ringsTo: 0, glow: 0.4, dim: 1, dimTo: 1 },
          pop: -1, intro: performance.now() + i * 120, rolled: false,
        }
        return d
      })
      cleanups.push(() => dice.forEach(d => { scene.remove(d.float); d.geometry.dispose(); d.atlas.dispose(); d.mat.dispose(); d.edges.geometry.dispose(); d.edges.material.dispose(); d.glow.material.map.dispose(); d.glow.material.dispose(); d.ringA.geometry.dispose(); d.ringB.geometry.dispose(); d.ringA.material.dispose(); d.ringB.material.dispose() }))

      // Resting places: one die in the middle, two (d%) side by side.
      function layoutResting() {
        dice.forEach((d, i) => { if (!d.anim && !d.rolled) d.pos = { x: (i - (dice.length - 1) / 2) * dieHalfPx * 2.5, y: 0 } })
      }
      layoutResting()

      const mouse = { x: 0, y: 0, tx: 0, ty: 0 }
      const onMove = (e) => { const r = canvas.getBoundingClientRect(); mouse.tx = ((e.clientX - r.left) / r.width) * 2 - 1; mouse.ty = ((e.clientY - r.top) / r.height) * 2 - 1 }
      addEventListener('pointermove', onMove, { passive: true }); cleanups.push(() => removeEventListener('pointermove', onMove))

      // Repaints the dice and their effects in a new palette (a theme change).
      const applyPalette = (pal) => {
        if (!pal) return
        specks.material.color.set(hexOf(pal.accent)); rim.color.set(hexOf(pal.accent))
        for (const d of dice) {
          d.pal = pal
          drawAtlas(d.atlas.image, d.m.kind, d.sides, d.m.label, pal); d.atlas.needsUpdate = true
          d.edges.material.color.set(hexOf(pal.edge)); d.edges.material.opacity = pal.edgeOpacity
          d.glow.material.color.set(hexOf(pal.accent)); d.ringA.material.color.set(hexOf(pal.accent)); d.ringB.material.color.set(hexOf(pal.accent))
        }
      }
      applyPalette(palRef.current)

      // ── what the page can ask for ──
      api.current = {
        setPalette: applyPalette,
        // Throws every die so it lands showing the number it was given. `duration` is the whole throw, in ms.
        roll(nums, duration) {
          const now = performance.now()
          const maxX = Math.max(0, W / 2 - dieHalfPx * 1.15 - 6), maxY = Math.max(0, H / 2 - dieHalfPx * 1.15 - 6)
          dice.forEach((d, i) => {
            const num = nums[i]
            // Slam into a wall or corner. Two dice (d%) go to opposite halves so they never land on each other.
            let tx, ty
            if (dice.length > 1) {
              // opposite halves of the tray; on a tall, narrow tray (a phone) that means top and bottom, where there is more room
              const side = i === 0 ? -1 : 1
              if (W < H) { tx = Math.round((Math.random() * 2 - 1) * maxX); ty = Math.round(side * (0.5 + Math.random() * 0.45) * maxY) }
              else { tx = Math.round(side * (0.5 + Math.random() * 0.45) * maxX); ty = Math.round((Math.random() * 2 - 1) * maxY) }
            }
            else { const a = Math.random() * Math.PI * 2; tx = Math.round(Math.cos(a) * maxX); ty = Math.round(Math.sin(a) * maxY) }
            const final = faceQuaternion(d.faces, num, d.m.kind)
            d.anim = { t0: now, dur: duration, path: throwPath({ ...d.pos }, { x: tx, y: ty }, Math.max(60, H * 0.5)), spin: tumble(d.q, final), final, num }
            d.rolled = true; d.pop = -1
            d.fx.emissiveTo = 0; d.fx.ringsTo = 0; d.fx.dimTo = 1
          })
        },
        // Called when the throw has finished: 'crit' (a natural 20), 'fail' (a natural 1) or 'land'.
        land(effect) {
          const now = performance.now()
          dice.forEach(d => {
            d.pop = now
            if (effect === 'crit') { d.fx.emissiveTo = 0.18; d.fx.ringsTo = 0.7 }
            else if (effect === 'fail') { d.fx.dimTo = 0.5 }
            else d.fx.emissiveTo = 0 // a plain landing only gets the settle pop
          })
        },
      }

      const loop = (now) => {
        raf = requestAnimationFrame(loop)
        const t = now / 1000
        mouse.x += (mouse.tx - mouse.x) * 0.06; mouse.y += (mouse.ty - mouse.y) * 0.06
        for (const d of dice) {
          // throw in progress
          if (d.anim) {
            const u = clamp01((now - d.anim.t0) / d.anim.dur)
            d.pos = samplePath(d.anim.path, u)
            d.q.copy(d.anim.spin(u))
            if (u >= 1) { d.q.copy(d.anim.final); d.anim = null }
          }
          // effects ease toward their targets
          const f = d.fx, k = 0.12
          f.emissive += (f.emissiveTo - f.emissive) * k; f.rings += (f.ringsTo - f.rings) * k; f.dim += (f.dimTo - f.dim) * k
          // pop on landing, and the elastic pop-in when a die first appears
          let pop = 1
          if (d.pop >= 0) { const p = clamp01((now - d.pop) / 380); pop = 1 + 0.1 * Math.sin(p * Math.PI) * (1 - p * 0.3) }
          const intro = d.rolled ? 1 : outElastic(clamp01((now - d.intro) / 1300))
          const s = dieHalfPx * upp
          // idle float and a little mouse tilt, calmer once it has landed (so the number stays easy to read)
          const calm = reduce ? 0 : d.anim ? 0 : 1
          d.float.rotation.x = (mouse.y * 0.18 + Math.sin(t * 0.6 + d.intro) * 0.06) * calm
          d.float.rotation.y = (mouse.x * 0.24 + Math.sin(t * 0.45 + d.intro) * 0.1) * calm
          d.float.position.set(d.pos.x * upp, -d.pos.y * upp + (reduce ? 0 : Math.sin(t * 1.1 + d.intro) * 0.05) * calm, 0)
          d.float.scale.setScalar(Math.max(0.0001, intro * pop))
          d.holder.scale.setScalar(s)
          d.mesh.quaternion.copy(d.q)
          d.mat.emissiveIntensity = f.emissive
          d.mat.color.setScalar(f.dim)
          d.ringA.material.opacity = f.rings; d.ringB.material.opacity = f.rings * 0.6
          const rs = 0.6 + 0.4 * clamp01(f.rings / 0.7)
          d.ringA.scale.setScalar(rs); d.ringB.scale.setScalar(rs)
          d.ringA.rotation.z = t * 0.35; d.ringB.rotation.z = -t * 0.22
          d.glow.material.opacity = 0.55 + 0.45 * clamp01(f.rings / 0.7)
        }
        specks.rotation.y = t * 0.03
        renderer.render(scene, camera)
      }
      raf = requestAnimationFrame(loop)

      cleanups.push(() => { api.current = null; pmrem.dispose(); spGeo.dispose(); specks.material.map.dispose(); specks.material.dispose(); renderer.dispose() })
    })()

    return () => { disposed = true; cancelAnimationFrame(raf); cleanups.forEach(fn => fn()) }
  }, [models]) // eslint-disable-line react-hooks/exhaustive-deps

  return <canvas ref={canvasRef} className="dice3d-canvas" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />
})

export default Dice3D
