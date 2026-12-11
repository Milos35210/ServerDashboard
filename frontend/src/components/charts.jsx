// Schlanke SVG-Diagramme ohne extra Bibliothek: Linie, Fläche, Ring.

import { useId } from 'react'

/** Wandelt Werte in einen SVG-Pfad (x gleichmäßig verteilt). */
function linePath(values, width, height, min, max) {
  const span = max - min || 1
  const step = values.length > 1 ? width / (values.length - 1) : 0
  return values
    .map((v, i) => {
      const x = (i * step).toFixed(1)
      const y = (height - ((v - min) / span) * height).toFixed(1)
      return `${i ? 'L' : 'M'}${x},${y}`
    })
    .join(' ')
}

/** Leuchten um Linien. Eigene Filterfläche, damit der Schein nicht an der Linie abgeschnitten wird. */
function Glow({ id, color, width, height, blur = 3 }) {
  return (
    <filter id={id} x={-20} y={-20} width={width + 40} height={height + 40} filterUnits="userSpaceOnUse">
      <feDropShadow dx="0" dy="0" stdDeviation={blur} floodColor={color} floodOpacity="0.9" />
    </filter>
  )
}

/** Kleine Verlaufslinie ohne Achsen, z. B. in den Kennzahlen-Kacheln */
export function Sparkline({ values, color = '#45e0ff', width = 120, height = 34 }) {
  const id = useId()
  if (!values || values.length < 2) return <svg width={width} height={height} aria-hidden="true" />
  const min = Math.min(...values)
  const max = Math.max(...values)
  // Etwas Luft oben und unten, flache Linien liegen in der Mitte
  const pad = (max - min) * 0.15 || 1
  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true">
      <defs>
        <Glow id={`glow${id}`} color={color} width={width} height={height} blur={2} />
      </defs>
      <path
        d={linePath(values, width, height, min - pad, max + pad)}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinejoin="round"
        filter={`url(#glow${id})`}
      />
    </svg>
  )
}

/** Flächendiagramm mit Leuchtlinie, füllt seinen Container.
 *  points: [[x, y], ...] mit x zwischen 0 (links) und 1 (rechts), y zwischen 0 und max. */
export function AreaChart({ points, max = 100, color = '#45e0ff', color2 = '#4d7cff', gridLines = [25, 50, 75] }) {
  const id = useId()
  const W = 600
  const H = 200
  const line =
    points.length > 1
      ? points
          .map(([x, y], i) => `${i ? 'L' : 'M'}${(x * W).toFixed(1)},${(H - (Math.min(y, max) / max) * H).toFixed(1)}`)
          .join(' ')
      : ''
  const x0 = points.length ? (points[0][0] * W).toFixed(1) : 0
  const x1 = points.length ? (points[points.length - 1][0] * W).toFixed(1) : W
  return (
    <svg className="area-chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={`fill${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.45" />
          <stop offset="1" stopColor={color2} stopOpacity="0" />
        </linearGradient>
        <Glow id={`glow${id}`} color={color} width={W} height={H} />
      </defs>
      {gridLines.map((g) => (
        <line
          key={g}
          x1="0"
          x2={W}
          y1={H - (g / max) * H}
          y2={H - (g / max) * H}
          stroke="rgba(130,170,255,.12)"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {line && (
        <>
          <path d={`${line} L${x1},${H} L${x0},${H} Z`} fill={`url(#fill${id})`} />
          <path
            d={line}
            fill="none"
            stroke={color}
            strokeWidth="2.2"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            filter={`url(#glow${id})`}
          />
        </>
      )}
    </svg>
  )
}

/** Ring-Anzeige über 270°, offen nach unten. value zwischen 0 und max. Größe per CSS (.gauge). */
export function Gauge({ value, max = 100, color = '#45e0ff', children }) {
  const id = useId()
  const r = 52
  const arc = 2 * Math.PI * r * 0.75
  const filled = Math.max(0, Math.min(1, value / max)) * arc
  const common = {
    cx: 60,
    cy: 60,
    r,
    fill: 'none',
    strokeWidth: 9,
    strokeLinecap: 'round',
    transform: 'rotate(135 60 60)',
  }
  return (
    <div className="gauge">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <defs>
          <Glow id={`glow${id}`} color={color} width={120} height={120} blur={3} />
        </defs>
        <circle {...common} stroke="rgba(120,160,255,.15)" strokeDasharray={`${arc} 400`} />
        <circle
          {...common}
          stroke={color}
          strokeDasharray={`${filled} 400`}
          filter={`url(#glow${id})`}
          style={{ transition: 'stroke-dasharray .6s ease' }}
        />
      </svg>
      <div className="gauge-center">{children}</div>
    </div>
  )
}
