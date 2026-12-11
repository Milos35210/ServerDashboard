import { decimal, gb, number, useSystemStats } from '../../lib/useServer.js'
import './System.css'

function uptime(seconds) {
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (days > 0) return `${days} ${days === 1 ? 'Tag' : 'Tage'}, ${hours} Std.`
  if (hours > 0) return `${hours} Std., ${minutes} Min.`
  return `${minutes} Min.`
}

function diskLabel(disk) {
  return disk.mountpoint === '/' ? 'Speicher' : `Speicher ${disk.mountpoint}`
}

function Meter({ label, percent, detail, warnAt = 90 }) {
  const level = Math.min(100, Math.max(0, percent))
  return (
    <div className="sys-meter">
      <div className="sys-meter-head">
        <span className="sys-label">{label}</span>
        <span className="sys-value">
          {number.format(Math.round(percent))}
          {'\u202f'}%
        </span>
      </div>
      <div
        className={`sys-bar${percent >= warnAt ? ' is-high' : ''}`}
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(level)}
      >
        <span style={{ width: `${level}%` }} />
      </div>
      {detail && <div className="sys-detail">{detail}</div>}
    </div>
  )
}

// Werte kommen alle 3 Sekunden über das gemeinsame Abo (lib/useServer.js).
// "cpu": false lässt CPU und Temperatur weg, wenn die schon woanders auf der Seite stehen
// (z. B. Server-Seite mit CPU-Verlauf und Temperatur-Ring). Kerne und Last stehen dann oben.
export default function System({ settings = {} }) {
  const { cpu: showCpu = true } = settings
  const { data: stats, error } = useSystemStats()

  if (!stats) {
    return error ? <div className="error-text">{error}</div> : <p className="muted">Lade Systemwerte …</p>
  }

  const { cpu, memory, disks } = stats
  const cpuDetail = [
    cpu.temperature != null && (
      <span key="temp" className={cpu.temperature >= 75 ? 'sys-hot' : undefined}>
        {number.format(cpu.temperature)} °C
      </span>
    ),
    `${cpu.cores} Kerne`,
    `Last ${cpu.load.map((l) => decimal.format(l)).join(' / ')}`,
  ]
    .filter(Boolean)
    .flatMap((part, i) => (i === 0 ? [part] : [' · ', part]))

  return (
    <div className="sysinfo">
      <div className="sys-host">
        <span className="sys-hostname">{stats.hostname}</span>
        <span className="muted">
          läuft seit {uptime(stats.uptime_seconds)}
          {!showCpu && ` · ${cpu.cores} Kerne · Last ${cpu.load.map((l) => decimal.format(l)).join(' / ')}`}
        </span>
      </div>

      {showCpu && <Meter label="CPU" percent={cpu.percent} detail={cpuDetail} />}
      <Meter
        label="RAM"
        percent={memory.percent}
        detail={`${gb(memory.used)} von ${gb(memory.total)} belegt · ${gb(memory.available)} frei`}
      />
      {disks.map((disk) => (
        <Meter
          key={disk.mountpoint}
          label={diskLabel(disk)}
          percent={disk.percent}
          detail={`${gb(disk.free)} frei von ${gb(disk.total)}`}
        />
      ))}

      {error && <div className="error-text">Aktualisieren fehlgeschlagen: {error}</div>}
    </div>
  )
}
