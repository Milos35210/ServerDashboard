import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { widgetTypes } from '../widgets/registry.js'
import WidgetFrame from './WidgetFrame.jsx'

export default function Dashboard() {
  const [config, setConfig] = useState(null)
  const [error, setError] = useState(null)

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

  return (
    <div className="app">
      <header className="app-header">
        <h1>{config.title}</h1>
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
                <div className="error-text">
                  Unbekannter Widget-Typ „{item.type}“. Die Seite ist wohl älter als die
                  Konfiguration: neu laden, sonst auf dem Pi ./deploy/update.sh ausführen.
                </div>
              )}
            </WidgetFrame>
          )
        })}
      </main>
    </div>
  )
}
