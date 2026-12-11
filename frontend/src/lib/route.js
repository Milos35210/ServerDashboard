// Seiten über den Teil hinter # in der Adresse (#/kalender, #/server). So funktionieren
// Zurück-Knopf und Lesezeichen, und der Pi braucht keine Server-Routen.
import { useSyncExternalStore } from 'react'

function subscribe(onChange) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

const current = () => window.location.hash.replace(/^#\/?/, '').split(/[/?]/)[0]

/** ID der angezeigten Seite, '' für die Startseite */
export function useRoute() {
  return useSyncExternalStore(subscribe, current, () => '')
}

export const pageHref = (id, index) => (index === 0 ? '#/' : `#/${id}`)
