import { useServices } from '../lib/useServer.js'
import Icon from './icons.jsx'

// Widgets, die in der Seitenleiste einen Sprung-Link bekommen (falls im Layout)
const NAV_WIDGETS = {
  system: { label: 'Server', icon: 'server' },
  calendar: { label: 'Kalender', icon: 'calendar' },
}

export default function Sidebar({ title, links = [], widgets = [] }) {
  const { data: services } = useServices()
  const jumps = widgets.filter((w) => NAV_WIDGETS[w.type])

  return (
    <aside className="sidebar glass">
      <div className="brand">
        <span className="brand-orb" aria-hidden="true">
          <span className="brand-ring" />
          <span className="brand-core" />
        </span>
        <div>
          <div className="brand-title">{title}</div>
          <div className="brand-sub">Home Dashboard</div>
        </div>
      </div>

      <nav className="nav" aria-label="Navigation">
        <a className="nav-item is-active" href="#top" aria-current="page">
          <Icon name="grid" />
          Übersicht
        </a>
        {jumps.map((w) => (
          <a key={w.id} className="nav-item" href={`#widget-${w.id}`}>
            <Icon name={NAV_WIDGETS[w.type].icon} />
            {NAV_WIDGETS[w.type].label}
          </a>
        ))}
        {links.map((link) => (
          <a key={link.url} className="nav-item" href={link.url} target="_blank" rel="noreferrer">
            <Icon name={link.icon} />
            {link.title}
          </a>
        ))}
      </nav>

      {services?.length > 0 && (
        <div className="services">
          <div className="label">Dienste</div>
          {services.map((s) => (
            <div key={s.title} className="service">
              <span className="service-name">{s.title}</span>
              <span className="service-state">
                <span className={`dot${s.up ? '' : ' is-down'}`} />
                {s.up ? 'läuft' : 'nicht erreichbar'}
              </span>
            </div>
          ))}
        </div>
      )}
    </aside>
  )
}
