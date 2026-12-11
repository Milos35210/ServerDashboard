import Icon from './icons.jsx'
import JarvisButton from './jarvis/JarvisButton.jsx'

export default function Sidebar({ title, nav = [], active, links = [], services, assistant = {} }) {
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

      <JarvisButton name={assistant.name} theme={assistant.theme} variant="sidebar" />

      <nav className="nav" aria-label="Navigation">
        {nav.map((page) => (
          <a
            key={page.id}
            className={`nav-item${page.id === active ? ' is-active' : ''}`}
            href={page.href}
            aria-current={page.id === active ? 'page' : undefined}
          >
            <Icon name={page.icon} />
            {page.title}
          </a>
        ))}
        {links.length > 0 && <div className="nav-sep" role="separator" />}
        {links.map((link) => (
          <a key={link.url} className="nav-item" href={link.url} target="_blank" rel="noreferrer">
            <Icon name={link.icon} />
            {link.title}
            <span className="nav-ext" aria-label="(öffnet neuen Tab)">
              ↗
            </span>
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
