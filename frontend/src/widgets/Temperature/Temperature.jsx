import { Gauge } from '../../components/charts.jsx'
import { number, useSystemHistory, useSystemStats } from '../../lib/useServer.js'
import './Temperature.css'

// CPU-Temperatur des Pi als Ring. Ab warnAt wird er rot, 10 Grad darunter orange.

export default function Temperature({ settings = {} }) {
  const { warnAt = 75 } = settings
  const { data: stats, error } = useSystemStats()
  const { data: history } = useSystemHistory()

  if (!stats) {
    return error ? <div className="error-text">{error}</div> : <p className="muted">Lade …</p>
  }

  const temp = stats.cpu.temperature
  if (temp == null) {
    return <p className="muted">Auf diesem Rechner lässt sich keine CPU-Temperatur messen.</p>
  }

  const color = temp >= warnAt ? '#ff6b81' : temp >= warnAt - 10 ? '#ffb35c' : '#45e0ff'
  const temps = (history?.points || []).map((p) => p.temperature).filter((t) => t != null)
  const peak = temps.length ? Math.max(...temps) : null

  return (
    <div className="temp">
      <Gauge value={temp} max={90} color={color}>
        <div className="temp-value">{number.format(temp)}°</div>
        <div className="temp-note">Warnung ab {warnAt} °C</div>
      </Gauge>
      {peak != null && <div className="temp-peak">Höchstwert letzte Stunde: {number.format(peak)} °C</div>}
    </div>
  )
}
