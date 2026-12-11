import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../api.js'
import { useOnChanged } from '../../lib/changes.js'
import Icon from '../../components/icons.jsx'
import FullCalendar from './FullCalendar.jsx'
import { addDays, isoDate, isoDateTime, parseDate, timeLabel } from './dates.js'

const REFRESH_MS = 5 * 60 * 1000
const COLORS = ['#45e0ff', '#9a7bff', '#3ff0b0', '#ffb35c']
const weekday = new Intl.DateTimeFormat('de-DE', { weekday: 'short' })
const dayMonth = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long' })

function whenLabel(event, today) {
  const day = event.start.slice(0, 10)
  const tomorrow = isoDate(addDays(parseDate(today), 1))
  const name = day === today ? 'Heute' : day === tomorrow ? 'Morgen' : dayMonth.format(parseDate(day))
  return `${name} · ${event.all_day ? 'ganztägig' : timeLabel(event)}`
}

/** Die nächsten Termine als Liste, plus Knopf für die Monatsansicht */
export default function Agenda({ limit = 5 }) {
  const [events, setEvents] = useState([])
  const [error, setError] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)
  // Neu laden, wenn z. B. JARVIS einen Termin geändert hat
  useOnChanged(
    'calendar',
    useCallback(() => setReloadKey((k) => k + 1), []),
  )
  const [now, setNow] = useState(() => new Date())
  const dialog = useRef(null)

  useEffect(() => {
    const id = setInterval(() => {
      setNow(new Date())
      setReloadKey((k) => k + 1)
    }, REFRESH_MS)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    let cancelled = false
    api
      .get('/widgets/calendar/events')
      .then((data) => {
        if (cancelled) return
        setEvents(data)
        setError(null)
      })
      .catch((err) => !cancelled && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  const today = isoDate(now)
  const upcoming = useMemo(() => {
    const nowIso = isoDateTime(now)
    return events
      .filter((ev) => (ev.all_day ? (ev.end || ev.start).slice(0, 10) >= today : (ev.end || ev.start) >= nowIso))
      .slice(0, limit)
  }, [events, now, today, limit])

  function close() {
    dialog.current?.close()
  }

  return (
    <div className="agenda">
      <button type="button" className="agenda-open" onClick={() => dialog.current?.showModal()}>
        Monat öffnen
      </button>

      <div className="agenda-scroll">
        {error && <div className="error-text">Kalender nicht erreichbar ({error})</div>}
        {!error && upcoming.length === 0 && <p className="muted">Keine Termine in Sicht.</p>}

        <ul className="agenda-list">
          {upcoming.map((ev, i) => {
            const start = parseDate(ev.start)
            const color = COLORS[i % COLORS.length]
            return (
              <li key={ev.id} className="agenda-item">
                <div className="agenda-date">
                  <span className="agenda-weekday">{weekday.format(start).replace('.', '')}</span>
                  <span className="agenda-day">{start.getDate()}</span>
                </div>
                <span className="agenda-bar" style={{ '--c': color }} aria-hidden="true" />
                <div className="agenda-body">
                  <div className="agenda-title">{ev.title}</div>
                  <div className="agenda-when">
                    {whenLabel(ev, today)}
                    {ev.location && ` · ${ev.location}`}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      </div>

      <dialog
        ref={dialog}
        className="cal-dialog glass"
        aria-label="Kalender"
        onClose={() => setReloadKey((k) => k + 1)}
      >
        <div className="cal-dialog-head">
          <span className="label">Kalender</span>
          <button type="button" className="icon-btn" onClick={close} aria-label="Schließen">
            <Icon name="close" />
          </button>
        </div>
        <FullCalendar />
      </dialog>
    </div>
  )
}
