import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { pageHref, useRoute } from '../lib/route.js'
import { useServices } from '../lib/useServer.js'
import { widgetTypes } from '../widgets/registry.js'
import Sidebar from './Sidebar.jsx'
import SpaceBackground from './SpaceBackground.jsx'
import WidgetFrame from './WidgetFrame.jsx'
import Jarvis from './jarvis/Jarvis.jsx'
import JarvisButton from './jarvis/JarvisButton.jsx'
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

/** Seiten aus der Config. Alte Configs mit nur "widgets" werden zu einer Seite "Übersicht". */
function pagesOf(config) {
  if (Array.isArray(config.pages) && config.pages.length) return config.pages
  return [{ id: 'uebersicht', title: 'Übersicht', icon: 'grid', widgets: config.widgets || [] }]
}

export default function Dashboard() {
  const [config, setConfig] = useState(null)
  const [error, setError] = useState(null)
  const [jarvisOpen, setJarvisOpen] = useState(false)
  const now = useMinute()
  const { data: services } = useServices()
  const route = useRoute()

  useEffect(() => {
    api
      .get('/dashboard')
      .then((data) => {
        setConfig(data)
        document.title = data.title || 'Home Dashboard'
      })
      .catch((err) => setError(err.message))
  }, [])

  // Neue Seite: nach oben scrollen
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [route])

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

  const pages = pagesOf(config)
  const pageIndex = Math.max(
    0,
    pages.findIndex((p) => p.id === route),
  )
  const page = pages[pageIndex]
  const assistant = config.assistant || {}
  const summary = serviceSummary(services)
  const date = dateFormat.format(now)
  const heading =
    pageIndex === 0
      ? config.name
        ? `${greeting(now.getHours())}, ${config.name}`
        : greeting(now.getHours())
      : page.title

  return (
    <>
      {/* Hinter JARVIS ist das Dashboard verdeckt, dann muss der Himmel hier nicht weiterlaufen */}
      <SpaceBackground paused={jarvisOpen} />
      <div className="app" id="top">
        <Sidebar
          title={config.title}
          links={config.links}
          services={services}
          nav={pages.map((p, i) => ({ id: p.id, title: p.title, icon: p.icon, href: pageHref(p.id, i) }))}
          active={page.id}
          assistant={assistant}
        />
        <div className="app-main">
          <header className="app-header">
            <div>
              <h1>{heading}</h1>
              <p className="app-subtitle">
                {date}
                {summary && ` · ${summary}`}
              </p>
            </div>
            {page.jarvis && <JarvisButton name={assistant.name} theme={assistant.theme} />}
          </header>
          <main className={`dashboard-grid${page.fill ? ' is-fill' : ''}`} key={page.id}>
            {page.widgets.map((item) => {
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
      <Jarvis title={config.title} onOpenChange={setJarvisOpen} />
    </>
  )
}
