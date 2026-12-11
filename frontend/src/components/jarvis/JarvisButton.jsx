import { openJarvis } from './events.js'
import { micAvailable } from './recorder.js'
import './Jarvis.css'

/** Knopf "Frag JARVIS". variant: 'pill' (Kopfzeile) oder 'sidebar' (volle Breite) */
export default function JarvisButton({ name = 'JARVIS', theme = 'blue', variant = 'pill' }) {
  const mic = micAvailable()
  return (
    <button
      type="button"
      className={`jarvis-trigger is-${variant} theme-${theme === 'gold' ? 'gold' : 'blue'}`}
      onClick={openJarvis}
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K"
    >
      <span className="jarvis-mini" aria-hidden="true">
        <span className="jarvis-mini-ring" />
        <span className="jarvis-mini-ring is-inner" />
        <span className="jarvis-mini-core" />
      </span>
      <span className="jarvis-trigger-text">
        <span className="jarvis-trigger-title">Frag {name}</span>
        <span className="jarvis-trigger-sub">
          {variant === 'sidebar' ? 'Strg+K' : `${mic ? 'sprechen oder tippen' : 'tippen'} · Strg+K`}
        </span>
      </span>
    </button>
  )
}
