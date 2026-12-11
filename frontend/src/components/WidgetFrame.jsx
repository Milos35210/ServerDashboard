import { Component, useState } from 'react'

// Fängt Fehler eines einzelnen Widgets ab, damit nicht das ganze Dashboard ausfällt
class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (this.state.error) {
      return <div className="error-text">Widget-Fehler: {this.state.error.message}</div>
    }
    return this.props.children
  }
}

// Merkt sich im Browser, ob ein aufklappbares Widget offen ist
function useStoredOpen(id, enabled) {
  const key = `widget-open:${id}`
  const [open, setOpen] = useState(() => {
    if (!enabled) return true
    try {
      return localStorage.getItem(key) === '1'
    } catch {
      return false
    }
  })
  const toggle = () => {
    const next = !open
    setOpen(next)
    try {
      localStorage.setItem(key, next ? '1' : '0')
    } catch {
      // z. B. privates Fenster: dann eben ohne Merken
    }
  }
  return [open, toggle]
}

export default function WidgetFrame({ title, layout, children }) {
  const { id, x = 1, y, w = 4, h = 3, collapsible = false, frame = true, header = true } = layout
  const [open, toggle] = useStoredOpen(id, collapsible)
  const collapsed = collapsible && !open
  const bodyId = `widget-body-${id}`
  const style = {
    '--x': x,
    '--w': w,
    // Zugeklappt nur eine Rasterzeile hoch
    '--h': collapsed ? 1 : h,
    ...(y ? { '--y': y } : {}),
  }
  const classes = [
    'widget',
    frame ? 'glass' : 'is-frameless',
    frame && !header && !collapsible && 'is-headless',
    y && 'has-row',
    collapsible && 'is-collapsible',
    collapsed && 'is-collapsed',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <section className={classes} style={style} aria-label={title} id={`widget-${id}`}>
      {!frame || (!header && !collapsible) ? null : collapsible ? (
        <button
          type="button"
          className="widget-header widget-toggle"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={toggle}
        >
          <span>{title}</span>
          <span className="widget-chevron" aria-hidden="true" />
        </button>
      ) : (
        <header className="widget-header">{title}</header>
      )}
      {!collapsed && (
        <div className="widget-body" id={bodyId}>
          <ErrorBoundary>{children}</ErrorBoundary>
        </div>
      )}
    </section>
  )
}
