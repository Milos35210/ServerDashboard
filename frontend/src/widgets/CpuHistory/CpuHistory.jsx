import { AreaChart } from '../../components/charts.jsx'
import { number, useSystemHistory, useSystemStats } from '../../lib/useServer.js'
import './CpuHistory.css'

// CPU-Auslastung der letzten Stunde als Leuchtkurve. Die Werte sammelt das Backend
// alle 10 Sekunden, auch wenn gerade niemand zuschaut.

export default function CpuHistory({ settings = {} }) {
  const { minutes = 60 } = settings
  const { data, error } = useSystemHistory()
  const { data: stats } = useSystemStats()
  const nowCpu = stats?.cpu.percent
  const all = data?.points || []
  // Rechter Rand = jüngster Messpunkt (kommt alle 10 Sekunden neu)
  const end = all.length ? all[all.length - 1].t : 0
  const start = end - minutes * 60
  const points = all.filter((p) => p.t >= start)

  if (points.length < 2) {
    return (
      <div className="cpuh">
        {error ? (
          <div className="error-text">{error}</div>
        ) : (
          <p className="muted">Sammle Werte … der Verlauf füllt sich in den nächsten Minuten.</p>
        )}
      </div>
    )
  }

  const values = points.map((p) => p.cpu)
  const avg = values.reduce((a, b) => a + b, 0) / values.length
  const peak = Math.max(...values)
  const chart = points.map((p) => [(p.t - start) / (minutes * 60), p.cpu])

  return (
    <div className="cpuh">
      <div className="cpuh-summary">
        {nowCpu != null && (
          <span className="cpuh-now">
            {number.format(Math.round(nowCpu))}
            <span className="cpuh-unit">%</span>
          </span>
        )}
        <span>
          Ø {number.format(Math.round(avg))} % · Spitze {number.format(Math.round(peak))} %
        </span>
      </div>
      <div
        className="cpuh-chart"
        role="img"
        aria-label={`CPU-Auslastung der letzten ${minutes} Minuten, im Schnitt ${Math.round(avg)} Prozent`}
      >
        <AreaChart points={chart} max={100} />
        <span className="cpuh-grid-label" style={{ top: '25%' }}>
          75 %
        </span>
        <span className="cpuh-grid-label" style={{ top: '50%' }}>
          50 %
        </span>
        <span className="cpuh-grid-label" style={{ top: '75%' }}>
          25 %
        </span>
      </div>
      <div className="cpuh-axis" aria-hidden="true">
        <span>vor {minutes} Min.</span>
        <span>vor {Math.round(minutes / 2)} Min.</span>
        <span>jetzt</span>
      </div>
    </div>
  )
}
