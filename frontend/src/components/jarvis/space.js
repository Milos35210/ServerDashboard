// Weltall-Hintergrund: Sternenhimmel in drei Tiefen, Nebelwolken, ab und zu eine Sternschnuppe.
// createSpace(canvas, { theme: 'blue'|'gold', fps, still }) -> { setTheme(name), setPaused(bool), destroy() }
//   fps:   höchstens so viele Bilder pro Sekunde (spart Strom, z. B. als Dashboard-Hintergrund)
//   still: nur ein stehendes Bild (Standard bei "Bewegung reduzieren" im System)
export function createSpace(canvas, opts = {}) {
  const ctx = canvas.getContext('2d')
  let seed = 42
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const NEB = {
    blue: [
      [60, 90, 255],
      [120, 70, 230],
      [40, 200, 255],
    ],
    gold: [
      [255, 120, 40],
      [170, 60, 140],
      [255, 190, 90],
    ],
  }
  let theme = opts.theme || 'blue'
  const minGap = opts.fps ? 1000 / opts.fps - 2 : 0
  const still = opts.still ?? window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  let paused = false
  let lastDraw = 0
  let W = 0,
    H = 0,
    dpr = 1,
    raf = 0,
    last = performance.now(),
    time = 0
  let nebula = null

  // Sterne in Polarkoordinaten um die Bildmitte, damit sich der Himmel langsam dreht
  const stars = []
  for (let i = 0; i < 900; i++) {
    const layer = i < 640 ? 0 : i < 850 ? 1 : 2
    const warm = rnd()
    stars.push({
      a: rnd() * Math.PI * 2,
      r: Math.sqrt(rnd()) * 1.15,
      layer,
      size: layer === 0 ? 0.4 + rnd() * 0.6 : layer === 1 ? 0.8 + rnd() * 0.8 : 1.4 + rnd() * 1.2,
      tw: rnd() * Math.PI * 2,
      tws: 0.6 + rnd() * 2.2,
      col: warm < 0.12 ? '255,220,180' : warm < 0.3 ? '180,210,255' : '235,242,255',
    })
  }
  let shooting = null,
    nextShoot = 2 + rnd() * 4

  function buildNebula() {
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(W / 2))
    c.height = Math.max(1, Math.round(H / 2))
    const g = c.getContext('2d')
    const cols = NEB[theme] || NEB.blue
    let s = 9
    const r2 = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
    g.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 46; i++) {
      const col = cols[i % cols.length]
      // Wolken eher als schräges Band quer durchs Bild, wie eine Milchstraße
      const t = r2()
      const x = (0.05 + t * 0.9) * c.width + (r2() - 0.5) * c.width * 0.25
      const y = (0.85 - t * 0.7) * c.height + (r2() - 0.5) * c.height * 0.35
      const rad = (0.05 + r2() * r2() * 0.3) * Math.max(c.width, c.height)
      const grd = g.createRadialGradient(x, y, 0, x, y, rad)
      const a = 0.05 + r2() * 0.09
      grd.addColorStop(0, `rgba(${col},${a})`)
      grd.addColorStop(0.5, `rgba(${col},${a * 0.4})`)
      grd.addColorStop(1, `rgba(${col},0)`)
      g.fillStyle = grd
      g.fillRect(0, 0, c.width, c.height)
    }
    // dunkle Ränder, damit die Mitte leuchtet
    g.globalCompositeOperation = 'source-over'
    const v = g.createRadialGradient(
      c.width / 2,
      c.height * 0.45,
      c.height * 0.2,
      c.width / 2,
      c.height * 0.45,
      Math.hypot(c.width, c.height) * 0.6,
    )
    v.addColorStop(0, 'rgba(2,4,14,0)')
    v.addColorStop(1, 'rgba(2,4,14,0.7)')
    g.fillStyle = v
    g.fillRect(0, 0, c.width, c.height)
    nebula = c
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    const r = canvas.getBoundingClientRect()
    W = r.width
    H = r.height
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    buildNebula()
    if ((still || paused) && !raf) raf = requestAnimationFrame(frame)
  }
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)
  resize()

  function frame(now) {
    raf = 0
    if (minGap && !still && now - lastDraw < minGap) {
      raf = requestAnimationFrame(frame)
      return
    }
    lastDraw = now
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    time += dt
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    if (!W || !H) {
      raf = requestAnimationFrame(frame)
      return
    }

    // Nebel, ganz leicht atmend
    ctx.globalAlpha = 0.85 + Math.sin(time * 0.2) * 0.15
    ctx.drawImage(nebula, 0, 0, W, H)
    ctx.globalAlpha = 1

    // Sterne: hintere Schicht dreht langsamer als die vordere (Tiefe)
    const ox = W / 2,
      oy = H * 0.45,
      span = Math.hypot(W, H) / 2
    ctx.globalCompositeOperation = 'lighter'
    for (const s of stars) {
      const a = s.a + time * (0.004 + s.layer * 0.004)
      const x = ox + Math.cos(a) * s.r * span,
        y = oy + Math.sin(a) * s.r * span
      if (x < -4 || y < -4 || x > W + 4 || y > H + 4) continue
      const tw = 0.55 + 0.45 * Math.sin(time * s.tws + s.tw)
      ctx.fillStyle = `rgba(${s.col},${(0.5 + s.layer * 0.22) * tw})`
      ctx.beginPath()
      ctx.arc(x, y, s.size, 0, Math.PI * 2)
      ctx.fill()
      if (s.layer === 2) {
        // helle Sterne mit kleinem Kreuz-Glanz
        ctx.strokeStyle = `rgba(${s.col},${0.25 * tw})`
        ctx.lineWidth = 0.6
        ctx.beginPath()
        ctx.moveTo(x - s.size * 4, y)
        ctx.lineTo(x + s.size * 4, y)
        ctx.moveTo(x, y - s.size * 4)
        ctx.lineTo(x, y + s.size * 4)
        ctx.stroke()
      }
    }

    // Sternschnuppe
    nextShoot -= dt
    if (!shooting && nextShoot <= 0) {
      const ang = Math.PI * (0.15 + rnd() * 0.2)
      shooting = { x: rnd() * W * 0.7, y: rnd() * H * 0.35, vx: Math.cos(ang) * 900, vy: Math.sin(ang) * 900, life: 0 }
      nextShoot = 5 + rnd() * 8
    }
    if (shooting) {
      const s = shooting
      s.life += dt
      s.x += s.vx * dt
      s.y += s.vy * dt
      const k = Math.max(0, 1 - s.life / 0.9)
      const grd = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 0.12, s.y - s.vy * 0.12)
      grd.addColorStop(0, `rgba(255,255,255,${0.9 * k})`)
      grd.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.strokeStyle = grd
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.moveTo(s.x, s.y)
      ctx.lineTo(s.x - s.vx * 0.12, s.y - s.vy * 0.12)
      ctx.stroke()
      if (k <= 0 || s.x > W + 200 || s.y > H + 200) shooting = null
    }
    ctx.globalCompositeOperation = 'source-over'
    if (!still && !paused) raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)

  return {
    setTheme(name) {
      if (name === theme) return
      theme = name
      buildNebula()
    },
    setPaused(value) {
      paused = Boolean(value)
      if (paused || still) return
      cancelAnimationFrame(raf)
      last = performance.now()
      raf = requestAnimationFrame(frame)
    },
    destroy() {
      cancelAnimationFrame(raf)
      ro.disconnect()
    },
  }
}
