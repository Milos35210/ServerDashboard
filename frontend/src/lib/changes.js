// Bescheid sagen, wenn sich Daten geändert haben (z. B. hat JARVIS einen Termin
// angelegt). Widgets hören zu und laden neu, statt bis zum nächsten Intervall zu warten.
import { useEffect } from 'react'

const EVENT = 'dashboard:changed'

/** widget: Backend-ID des Widgets, z. B. 'calendar' */
export function notifyChanged(widget) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { widget } }))
}

/** Ruft onChange auf, wenn sich etwas an diesem Widget geändert hat */
export function useOnChanged(widget, onChange) {
  useEffect(() => {
    const handler = (e) => {
      if (!e.detail?.widget || e.detail.widget === widget) onChange()
    }
    window.addEventListener(EVENT, handler)
    return () => window.removeEventListener(EVENT, handler)
  }, [widget, onChange])
}
