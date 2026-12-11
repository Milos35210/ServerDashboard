import Agenda from './Agenda.jsx'
import FullCalendar from './FullCalendar.jsx'

// "view": "agenda" in den settings zeigt nur die nächsten Termine; der ganze Monat
// mit Eintragen und Löschen öffnet sich dann in einem Fenster darüber.
export default function Calendar({ settings = {} }) {
  if (settings.view === 'agenda') return <Agenda limit={settings.limit} />
  return <FullCalendar />
}
