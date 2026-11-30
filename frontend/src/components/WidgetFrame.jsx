import { Component } from 'react'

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

export default function WidgetFrame({ title, layout, children }) {
  const { x = 1, y, w = 4, h = 3 } = layout
  const style = {
    '--x': x,
    '--w': w,
    '--h': h,
    ...(y ? { '--y': y } : {}),
  }
  return (
    <section className={`widget${y ? ' has-row' : ''}`} style={style} aria-label={title}>
      <header className="widget-header">{title}</header>
      <div className="widget-body">
        <ErrorBoundary>{children}</ErrorBoundary>
      </div>
    </section>
  )
}
