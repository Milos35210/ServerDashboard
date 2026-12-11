import Agenda from './Agenda.jsx'
import FullCalendar from './FullCalendar.jsx'

// "view": "agenda" zeigt nur die nächsten Termine (z. B. auf der Übersicht, "link" führt
// beim Klick zur Kalender-Seite). Ohne view: ganzer Monat mit Eintragen und Löschen.
export default function Calendar({ settings = {} }) {
  if (settings.view === 'agenda') return <Agenda limit={settings.limit} link={settings.link} />
  return <FullCalendar />
}
