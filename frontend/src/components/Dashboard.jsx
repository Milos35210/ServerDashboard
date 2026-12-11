import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { useServices } from '../lib/useServer.js'
import { widgetTypes } from '../widgets/registry.js'
import Sidebar from './Sidebar.jsx'
import SpaceBackground from './SpaceBackground.jsx'
import WidgetFrame from './WidgetFrame.jsx'
import Jarvis from './jarvis/Jarvis.jsx'
import './Shell.css'

const dateFormat = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

function greeting(hour) {
  if (hour >= 5 && hour < 11) return 'Guten Morgen'
  if (hour >= 11 && hour < 18) return 'Guten Tag'
  if (hour >= 18 && hour < 23) return 'Guten Abend'
  return 'Gute Nacht'
}

/** Aktuelle Zeit, jede Minute neu (für Begrüßung und Datum) */
function useMinute() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60 * 1000)
    return () => clearInterval(id)
  }, [])
  return now
}

function serviceSummary(services) {
  if (!services?.length) return null
  const down = services.filter((s) => !s.up)
  if (!down.length) return 'alle Dienste laufen'
  return `${down.map((s) => s.title).join(', ')} nicht erreichbar`
}

export default function Dashboard() {
  const [config, setConfig] = useState(null)
  const [error, setError] = useState(null)
  const [jarvisOpen, setJarvisOpen] = useState(false)
  const now = useMinute()
  const { data: services } = useServices()

  useEffect(() => {
    api
      .get('/dashboard')
      .then((data) => {
        setConfig(data)
        document.title = data.title || 'Home Dashboard'
      })
      .catch((err) => setError(err.message))
  }, [])

  if (error) {
    return (
      <div className="state-message">
        <h1>Backend nicht erreichbar</h1>
        <p className="muted">{error}</p>
        <p className="muted">Läuft der Dienst auf dem Pi? Prüfen mit: sudo systemctl status dashboard</p>
      </div>
    )
  }

  if (!config) {
    return <div className="state-message muted">Lade Dashboard …</div>
  }

  const summary = serviceSummary(services)
  const hello = config.name ? `${greeting(now.getHours())}, ${config.name}` : greeting(now.getHours())

  return (
    <>
      {/* Hinter JARVIS ist das Dashboard verdeckt, dann muss der Himmel hier nicht weiterlaufen */}
      <SpaceBackground paused={jarvisOpen} />
      <div className="app" id="top">
        <Sidebar title={config.title} links={config.links} widgets={config.widgets} />
        <div className="app-main">
          <header className="app-header">
            <div>
              <h1>{hello}</h1>
              <p className="app-subtitle">
                {dateFormat.format(now)}
                {summary && ` · ${summary}`}
              </p>
            </div>
            <Jarvis title={config.title} onOpenChange={setJarvisOpen} />
          </header>
          <main className="dashboard-grid">
            {config.widgets.map((item) => {
              const type = widgetTypes[item.type]
              const WidgetComponent = type?.component
              return (
                <WidgetFrame key={item.id} title={item.title || type?.title || item.type} layout={item}>
                  {WidgetComponent ? (
                    <WidgetComponent settings={item.settings || {}} widgetId={item.id} />
                  ) : (
                    <div className="error-text">Unbekannter Widget-Typ „{item.type}“</div>
                  )}
                </WidgetFrame>
              )
            })}
          </main>
        </div>
      </div>
    </>
  )
}
