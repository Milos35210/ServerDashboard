// Neuronale 3D-Kugel für den KI-Assistenten (Canvas 2D, keine Abhängigkeiten).
// createOrb(canvas, { theme, phase, fit }) -> { setPhase('listen'|'think'|'speak'|'idle'), setTheme, setLevel(0..1), destroy() }
export function createOrb(canvas, opts = {}) {
  const ctx = canvas.getContext('2d')
  const THEMES = {
    blue: {
      idle: { hue: [69, 224, 255], hue2: [77, 124, 255], spin: 0.12, pulses: 10, glow: 0.55, arc: 0.6 },
      listen: { hue: [69, 224, 255], hue2: [90, 140, 255], spin: 0.18, pulses: 22, glow: 0.8, arc: 1 },
      think: { hue: [170, 140, 255], hue2: [69, 224, 255], spin: 0.55, pulses: 60, glow: 0.95, arc: 2.2 },
      speak: { hue: [80, 240, 210], hue2: [69, 224, 255], spin: 0.25, pulses: 30, glow: 0.85, arc: 1.4 },
    },
    gold: {
      idle: { hue: [255, 176, 80], hue2: [255, 110, 30], spin: 0.12, pulses: 10, glow: 0.55, arc: 0.6 },
      listen: { hue: [255, 186, 90], hue2: [255, 120, 40], spin: 0.18, pulses: 22, glow: 0.8, arc: 1 },
      think: { hue: [255, 130, 70], hue2: [255, 210, 130], spin: 0.55, pulses: 60, glow: 0.95, arc: 2.2 },
      speak: { hue: [255, 214, 130], hue2: [255, 150, 60], spin: 0.25, pulses: 30, glow: 0.85, arc: 1.4 },
    },
  }
  let PHASES = THEMES[opts.theme] || THEMES.blue
  let phaseName = opts.phase || 'listen'
  const fit = opts.fit ?? 1
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

  // --- Punkte: Oberfläche (Fibonacci-Kugel, leicht verrauscht) + inneres Netz ---
  const pts = []
  const NS = opts.surface ?? 340,
    NI = opts.inner ?? 80,
    ND = opts.dust ?? 90
  const ga = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < NS; i++) {
    const y = 1 - (2 * (i + 0.5)) / NS,
      r = Math.sqrt(1 - y * y),
      t = ga * i
    const k = 0.94 + rnd() * 0.1
    pts.push({ x: Math.cos(t) * r * k, y: y * k, z: Math.sin(t) * r * k, s: 0.7 + rnd() * 0.6, inner: false })
  }
  for (let i = 0; i < NI; i++) {
    const u = rnd() * 2 - 1,
      th = rnd() * Math.PI * 2,
      rr = 0.25 + Math.cbrt(rnd()) * 0.55
    const r = Math.sqrt(1 - u * u)
    pts.push({ x: Math.cos(th) * r * rr, y: u * rr, z: Math.sin(th) * r * rr, s: 0.6 + rnd() * 0.5, inner: true })
  }
  // Staub um die Kugel herum, dreht sich langsamer (Tiefe)
  const dust = []
  for (let i = 0; i < ND; i++) {
    const u = rnd() * 2 - 1,
      th = rnd() * Math.PI * 2,
      rr = 1.18 + rnd() * 0.45,
      r = Math.sqrt(1 - u * u)
    dust.push({
      x: Math.cos(th) * r * rr,
      y: u * rr * 0.8,
      z: Math.sin(th) * r * rr,
      s: 0.4 + rnd() * 0.8,
      tw: rnd() * 6,
    })
  }
  // Energie-Bögen: Teilstücke von Umlaufbahnen in zufälliger Neigung
  const arcs = []
  for (let i = 0; i < (opts.arcs ?? 26); i++) {
    const nz = rnd() * 2 - 1,
      nt = rnd() * Math.PI * 2,
      nr = Math.sqrt(1 - nz * nz)
    const n = [Math.cos(nt) * nr, nz, Math.sin(nt) * nr]
    let u = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
    // u = normalize(u - (u·n) n), v = n × u
    const dot = u[0] * n[0] + u[1] * n[1] + u[2] * n[2]
    u = [u[0] - dot * n[0], u[1] - dot * n[1], u[2] - dot * n[2]]
    const ul = Math.hypot(...u)
    u = u.map((c) => c / ul)
    const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]]
    const sparks = Array.from({ length: 22 }, () => ({
      o: rnd(),
      j: (rnd() - 0.5) * 0.16 * rnd(),
      s: 0.3 + rnd() * 0.9,
      tw: rnd() * 6,
    }))
    arcs.push({
      u,
      v,
      r: 0.92 + rnd() * 0.38,
      head: rnd() * Math.PI * 2,
      len: 0.6 + rnd() * 2.4,
      w: 0.5 + rnd() * 1.6,
      speed: (0.35 + rnd() * 0.9) * (rnd() < 0.5 ? -1 : 1),
      alt: rnd() < 0.4,
      sparks,
    })
  }
  // --- Kanten: nächste Nachbarn ---
  const edges = [],
    adj = pts.map(() => []),
    seen = new Set()
  const link = (a, b) => {
    const key = a < b ? a + ':' + b : b + ':' + a
    if (seen.has(key)) return
    seen.add(key)
    edges.push([a, b])
    adj[a].push(b)
    adj[b].push(a)
  }
  pts.forEach((p, i) => {
    const near = pts
      .map((q, j) => ({ j, d: (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2 }))
      .filter((o) => o.j !== i)
      .sort((a, b) => a.d - b.d)
    const k = p.inner ? 3 : 3
    near.slice(0, k).forEach((o) => link(i, o.j))
    // Ein paar lange Verbindungen nach innen: wirkt wie Synapsen quer durch die Kugel
    if (!p.inner && rnd() < 0.18) {
      const innerNear = near.filter((o) => pts[o.j].inner)
      if (innerNear.length) link(i, innerNear[0].j)
    }
  })

  // --- Leuchtpunkt-Sprite (einmal vorrendern, dann nur skalieren) ---
  function sprite(rgb) {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d')
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    grd.addColorStop(0, 'rgba(255,255,255,1)')
    grd.addColorStop(0.18, `rgba(${rgb},0.9)`)
    grd.addColorStop(0.45, `rgba(${rgb},0.25)`)
    grd.addColorStop(1, `rgba(${rgb},0)`)
    g.fillStyle = grd
    g.fillRect(0, 0, 64, 64)
    return c
  }
  const sprites = {}
  const getSprite = (rgb) => sprites[rgb] || (sprites[rgb] = sprite(rgb))

  // --- Impulse, die über die Kanten laufen ---
  const pulses = []
  function spawnPulse(from) {
    const a = from ?? Math.floor(rnd() * pts.length)
    const b = adj[a][Math.floor(rnd() * adj[a].length)]
    pulses.push({ a, b, t: 0, v: 1.2 + rnd() * 1.6, hops: 2 + Math.floor(rnd() * 5) })
  }

  let phase = PHASES[phaseName],
    target = phase
  let mix = { ...phase, hue: [...phase.hue], hue2: [...phase.hue2] }
  let level = 0,
    levelSm = 0,
    angY = 0.6,
    last = performance.now(),
    raf = 0,
    time = 0
  let W = 0,
    H = 0,
    dpr = 1

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    const r = canvas.getBoundingClientRect()
    W = r.width
    H = r.height
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
  }
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)
  resize()

  const lerp = (a, b, t) => a + (b - a) * t

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    time += dt
    // weich zwischen Phasen überblenden
    const k = 1 - Math.pow(0.02, dt)
    mix.spin = lerp(mix.spin, target.spin, k)
    mix.pulses = lerp(mix.pulses, target.pulses, k)
    mix.glow = lerp(mix.glow, target.glow, k)
    mix.arc = lerp(mix.arc, target.arc, k)
    for (let i = 0; i < 3; i++) {
      mix.hue[i] = lerp(mix.hue[i], target.hue[i], k)
      mix.hue2[i] = lerp(mix.hue2[i], target.hue2[i], k)
    }
    levelSm = lerp(levelSm, level, 1 - Math.pow(0.001, dt))

    angY += dt * mix.spin * (1 + levelSm * 0.8)
    const angX = 0.35 + Math.sin(time * 0.3) * 0.12
    const cy = Math.cos(angY),
      sy = Math.sin(angY),
      cx = Math.cos(angX),
      sx = Math.sin(angX)

    // fit < 1: Kugel kleiner als die Leinwand, damit die Bögen vorne nicht abgeschnitten werden
    const size = Math.min(W, H) * fit
    const R = size * 0.34 * (1 + levelSm * 0.07 + Math.sin(time * 1.6) * 0.012)
    const ox = W / 2,
      oy = H / 2,
      fov = 2.6
    const rgb = mix.hue.map(Math.round).join(',')
    const rgb2 = mix.hue2.map(Math.round).join(',')

    // Projektion
    const P = new Array(pts.length)
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]
      // leichte "Atmung" einzelner Punkte
      const wob = 1 + Math.sin(time * 2 + i * 1.7) * 0.012 * (1 + levelSm * 3)
      let x = p.x * wob,
        y = p.y * wob,
        z = p.z * wob
      let x1 = x * cy - z * sy,
        z1 = x * sy + z * cy
      let y1 = y * cx - z1 * sx,
        z2 = y * sx + z1 * cx
      const f = fov / (fov + z2)
      P[i] = { x: ox + x1 * R * f, y: oy + y1 * R * f, z: z2, f, d: (1 - z2) / 2 } // d: 1 = vorne
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)

    // Kern-Glühen
    ctx.globalCompositeOperation = 'lighter'
    const core = ctx.createRadialGradient(ox, oy, 0, ox, oy, R * 1.25)
    core.addColorStop(0, `rgba(${rgb},${0.3 * mix.glow + levelSm * 0.2})`)
    core.addColorStop(0.35, `rgba(${rgb2},${0.12 * mix.glow})`)
    core.addColorStop(1, `rgba(${rgb2},0)`)
    ctx.fillStyle = core
    ctx.fillRect(0, 0, W, H)

    // Staub
    const sprD = getSprite(rgb2)
    const dy = angY * 0.35,
      cdy = Math.cos(dy),
      sdy = Math.sin(dy)
    for (const p of dust) {
      const x1 = p.x * cdy - p.z * sdy,
        z1 = p.x * sdy + p.z * cdy
      const y1 = p.y * cx - z1 * sx,
        z2 = p.y * sx + z1 * cx
      const f = fov / (fov + z2),
        d = (1 - z2 / 1.6) / 2
      const s = 4 * p.s * f * (size / 420)
      ctx.globalAlpha = (0.15 + d * 0.5) * (0.6 + 0.4 * Math.sin(time * 1.5 + p.tw))
      ctx.drawImage(sprD, ox + x1 * R * f - s, oy + y1 * R * f - s, s * 2, s * 2)
    }
    ctx.globalAlpha = 1

    // Kanten
    ctx.lineWidth = 0.8
    for (const [a, b] of edges) {
      const A = P[a],
        B = P[b]
      const d = (A.d + B.d) / 2
      const al = 0.02 + d * d * d * 0.5
      ctx.strokeStyle = `rgba(${d > 0.5 ? rgb : rgb2},${al})`
      ctx.beginPath()
      ctx.moveTo(A.x, A.y)
      ctx.lineTo(B.x, B.y)
      ctx.stroke()
    }

    // Knoten
    const spr = getSprite(rgb)
    for (let i = 0; i < P.length; i++) {
      const q = P[i],
        p = pts[i]
      const s = (p.inner ? 6 : 8) * p.s * q.f * (0.35 + q.d * 0.95) * (size / 420)
      ctx.globalAlpha = 0.06 + q.d * q.d * 0.94
      ctx.drawImage(spr, q.x - s, q.y - s, s * 2, s * 2)
    }

    // Impulse
    while (pulses.length < Math.round(mix.pulses)) spawnPulse()
    const spr2 = getSprite('235,252,255')
    for (let i = pulses.length - 1; i >= 0; i--) {
      const u = pulses[i]
      u.t += dt * u.v * (1 + levelSm * 1.5)
      if (u.t >= 1) {
        if (u.hops-- > 0 && pulses.length <= mix.pulses + 4) {
          const nb = adj[u.b]
          u.a = u.b
          u.b = nb[Math.floor(rnd() * nb.length)]
          u.t = 0
        } else {
          pulses.splice(i, 1)
          continue
        }
      }
      const A = P[u.a],
        B = P[u.b]
      const x = lerp(A.x, B.x, u.t),
        y = lerp(A.y, B.y, u.t),
        d = lerp(A.d, B.d, u.t)
      // Spur
      const tx = lerp(A.x, B.x, Math.max(0, u.t - 0.35)),
        ty = lerp(A.y, B.y, Math.max(0, u.t - 0.35))
      ctx.globalAlpha = 1
      ctx.strokeStyle = `rgba(235,252,255,${0.15 + d * 0.6})`
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(tx, ty)
      ctx.lineTo(x, y)
      ctx.stroke()
      const s = (5 + d * 9) * (size / 420)
      ctx.globalAlpha = 0.3 + d * 0.7
      ctx.drawImage(spr2, x - s, y - s, s * 2, s * 2)
    }
    ctx.globalAlpha = 1

    // Energie-Bögen mit Funken
    const rot = (x, y, z) => {
      const x1 = x * cy - z * sy,
        z1 = x * sy + z * cy
      const y1 = y * cx - z1 * sx,
        z2 = y * sx + z1 * cx
      const f = fov / (fov + z2)
      return [ox + x1 * R * f, oy + y1 * R * f, (1 - z2 / 1.4) / 2]
    }
    const STEPS = 44
    for (const a of arcs) {
      a.head += dt * a.speed * (0.6 + mix.arc * 0.6 + levelSm)
      const col = a.alt ? rgb2 : rgb
      const dir = Math.sign(a.speed)
      const rr = a.r * (1 + levelSm * 0.05)
      let prev = null
      for (let k = 0; k <= STEPS; k++) {
        const th = a.head - dir * a.len * (k / STEPS)
        const c = Math.cos(th) * rr,
          sn = Math.sin(th) * rr
        const q = rot(a.u[0] * c + a.v[0] * sn, a.u[1] * c + a.v[1] * sn, a.u[2] * c + a.v[2] * sn)
        if (prev) {
          const fade = Math.pow(1 - k / STEPS, 1.6)
          ctx.strokeStyle = `rgba(${col},${fade * (0.2 + q[2] * 0.8) * Math.min(1, 0.45 + mix.arc * 0.35)})`
          ctx.lineWidth = a.w * (0.4 + fade) * (size / 420)
          ctx.beginPath()
          ctx.moveTo(prev[0], prev[1])
          ctx.lineTo(q[0], q[1])
          ctx.stroke()
        }
        if (k === 0) {
          const hs = (3 + a.w * 3) * (size / 420)
          ctx.globalAlpha = 0.35 + q[2] * 0.65
          ctx.drawImage(spr2, q[0] - hs, q[1] - hs, hs * 2, hs * 2)
          ctx.globalAlpha = 1
        }
        prev = q
      }
      // Funken entlang der Spur
      for (const sp of a.sparks) {
        const th = a.head - dir * a.len * sp.o * 1.15
        const r2 = rr * (1 + sp.j)
        const c = Math.cos(th) * r2,
          sn = Math.sin(th) * r2
        const q = rot(a.u[0] * c + a.v[0] * sn, a.u[1] * c + a.v[1] * sn, a.u[2] * c + a.v[2] * sn)
        const s = (2 + sp.s * 4) * (size / 420)
        ctx.globalAlpha = (1 - sp.o) * (0.3 + q[2] * 0.7) * (0.5 + 0.5 * Math.sin(time * 9 + sp.tw))
        ctx.drawImage(sp.s > 1 ? spr2 : spr, q[0] - s, q[1] - s, s * 2, s * 2)
      }
      ctx.globalAlpha = 1
    }

    // heißer Kern
    const hot = ctx.createRadialGradient(ox, oy, 0, ox, oy, R * 0.42)
    hot.addColorStop(0, `rgba(255,255,255,${0.55 + levelSm * 0.35})`)
    hot.addColorStop(0.25, `rgba(${rgb},${0.35 * mix.glow})`)
    hot.addColorStop(1, `rgba(${rgb},0)`)
    ctx.fillStyle = hot
    ctx.beginPath()
    ctx.arc(ox, oy, R * 0.42, 0, Math.PI * 2)
    ctx.fill()

    // HUD-Ringe außen (flach, wie ein Display-Rahmen)
    ctx.globalCompositeOperation = 'source-over'
    const hud = (rad, w, a0, segs, alpha) => {
      ctx.strokeStyle = `rgba(${rgb},${alpha})`
      ctx.lineWidth = w
      for (const [s0, s1] of segs) {
        ctx.beginPath()
        ctx.arc(ox, oy, rad, a0 + s0, a0 + s1)
        ctx.stroke()
      }
    }
    const Rh = size * 0.445
    hud(
      Rh,
      1,
      time * 0.15,
      [
        [0, 1.9],
        [2.2, 2.5],
        [2.8, 4.6],
        [5.0, 5.6],
      ],
      0.28,
    )
    hud(
      Rh - 7,
      3,
      -time * 0.22,
      [
        [0.4, 0.9],
        [3.3, 3.6],
        [4.8, 5.9],
      ],
      0.22 + levelSm * 0.3,
    )
    // Skalenstriche
    ctx.strokeStyle = `rgba(${rgb},0.18)`
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let i = 0; i < 72; i++) {
      const a = i * (Math.PI / 36) - time * 0.05,
        l = i % 6 === 0 ? 8 : 4
      ctx.moveTo(ox + Math.cos(a) * (Rh + 6), oy + Math.sin(a) * (Rh + 6))
      ctx.lineTo(ox + Math.cos(a) * (Rh + 6 + l), oy + Math.sin(a) * (Rh + 6 + l))
    }
    ctx.stroke()
    ctx.globalCompositeOperation = 'lighter'

    // feiner Rand-Schimmer (Fresnel-artig)
    const rim = ctx.createRadialGradient(ox, oy, R * 0.85, ox, oy, R * 1.12)
    rim.addColorStop(0, `rgba(${rgb},0)`)
    rim.addColorStop(0.6, `rgba(${rgb},${0.06 + levelSm * 0.08})`)
    rim.addColorStop(1, `rgba(${rgb},0)`)
    ctx.fillStyle = rim
    ctx.fillRect(0, 0, W, H)
    ctx.globalCompositeOperation = 'source-over'

    raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)

  return {
    setPhase(name) {
      phaseName = name
      target = PHASES[name] || PHASES.idle
    },
    setTheme(name) {
      PHASES = THEMES[name] || THEMES.blue
      target = PHASES[phaseName] || PHASES.idle
    },
    setLevel(v) {
      level = Math.max(0, Math.min(1, v))
    },
    destroy() {
      cancelAnimationFrame(raf)
      ro.disconnect()
    },
  }
}
