import { Sparkline } from '../../components/charts.jsx'
import { gb, number, useSystemHistory, useSystemStats } from '../../lib/useServer.js'
import './Kpis.css'

// Kennzahlen-Leiste: CPU, RAM, Temperatur, Speicher als vier leuchtende Kacheln.
// Die kleinen Linien zeigen die letzten 10 Minuten. "link" in den settings macht die
// Kacheln zu Links, z. B. auf die Server-Seite.

function Tile({ label, value, unit, note, percent, color, spark, href }) {
  const level = Math.min(100, Math.max(0, percent ?? 0))
  const Box = href ? 'a' : 'div'
  return (
    <Box className="kpi glass" style={{ '--c': color }} href={href}>
      <div className="kpi-head">
        <span className="label">{label}</span>
        <span className="kpi-note">{note}</span>
      </div>
      <div className="kpi-main">
        <div className="kpi-value">
          {value}
          {unit && <span className="kpi-unit">{unit}</span>}
        </div>
        {spark && spark.length > 1 && <Sparkline values={spark} color={color} />}
      </div>
      <div
        className="kpi-bar"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(level)}
      >
        <span style={{ width: `${level}%` }} />
      </div>
    </Box>
  )
}

export default function Kpis({ settings = {} }) {
  const { warnAt = 75, link } = settings
  const { data: stats, error } = useSystemStats()
  const { data: history } = useSystemHistory()

  if (!stats) {
    return (
      <div className="kpis">
        {error ? <div className="error-text">{error}</div> : <p className="muted">Lade Systemwerte …</p>}
      </div>
    )
  }

  const { cpu, memory, disks } = stats
  const recent = (history?.points || []).slice(-60) // 60 Punkte à 10 s = 10 Minuten
  const temp = cpu.temperature
  const root = disks[0]
  const hot = temp != null && temp >= warnAt

  return (
    <div className="kpis">
      <Tile
        label="CPU"
        value={number.format(Math.round(cpu.percent))}
        unit="%"
        note={`${cpu.cores} Kerne`}
        percent={cpu.percent}
        color="#45e0ff"
        href={link}
        spark={recent.map((p) => p.cpu)}
      />
      <Tile
        label="RAM"
        value={number.format(Math.round(memory.percent))}
        unit="%"
        note={`${number.format(memory.used / 1024 ** 3)} / ${gb(memory.total)}`}
        percent={memory.percent}
        color="#7c9bff"
        href={link}
        spark={recent.map((p) => p.memory)}
      />
      <Tile
        label="Temperatur"
        value={temp != null ? number.format(temp) : '–'}
        unit={temp != null ? '°C' : ''}
        note={temp == null ? 'nicht messbar' : hot ? 'heiß!' : 'ok'}
        percent={temp != null ? (temp / 90) * 100 : 0}
        color={hot ? '#ff6b81' : '#3ff0b0'}
        href={link}
        spark={recent.map((p) => p.temperature).filter((t) => t != null)}
      />
      {root && (
        <Tile
          label="Speicher"
          value={number.format(Math.round(root.percent))}
          unit="%"
          note={`${gb(root.free)} frei`}
          percent={root.percent}
          color={root.percent >= 90 ? '#ff6b81' : '#9a7bff'}
          href={link}
        />
      )}
      {error && <div className="kpis-error error-text">Aktualisieren fehlgeschlagen: {error}</div>}
    </div>
  )
}
