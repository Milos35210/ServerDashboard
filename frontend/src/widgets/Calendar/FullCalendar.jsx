import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../../api.js'
import { useOnChanged } from '../../lib/changes.js'
import DayPanel from './DayPanel.jsx'
import MonthGrid from './MonthGrid.jsx'
import { addDays, eventDays, isoDate, isoDateTime, monthGrid, startOfMonth } from './dates.js'
import './Calendar.css'

const REFRESH_MS = 5 * 60 * 1000 // alle 5 Minuten neu laden (z. B. für einen Wandbildschirm)

/** Monatsansicht mit Tagesliste, Eintragen und Löschen */
export default function FullCalendar() {
  const [now, setNow] = useState(() => new Date())
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const [selected, setSelected] = useState(() => isoDate(new Date()))
  const [events, setEvents] = useState([])
  const [upcoming, setUpcoming] = useState([])
  const [error, setError] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)
  // Neu laden, wenn z. B. JARVIS einen Termin geändert hat
  useOnChanged(
    'calendar',
    useCallback(() => setReloadKey((k) => k + 1), []),
  )

  const days = useMemo(() => monthGrid(month), [month])
  const rangeStart = isoDateTime(days[0])
  const rangeEnd = isoDateTime(addDays(days[days.length - 1], 1))

  // Regelmäßig "jetzt" aktualisieren und neu laden
  useEffect(() => {
    const id = setInterval(() => {
      setNow(new Date())
      setReloadKey((k) => k + 1)
    }, REFRESH_MS)
    return () => clearInterval(id)
  }, [])

  // Termine des sichtbaren Monats
  useEffect(() => {
    let cancelled = false
    const query = new URLSearchParams({ start: rangeStart, end: rangeEnd })
    api
      .get(`/widgets/calendar/events?${query}`)
      .then((data) => {
        if (cancelled) return
        setEvents(data)
        setError(null)
      })
      .catch((err) => !cancelled && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [rangeStart, rangeEnd, reloadKey])

  // Die nächsten Termine ab jetzt (unabhängig vom angezeigten Monat)
  useEffect(() => {
    let cancelled = false
    api
      .get('/widgets/calendar/events')
      .then((data) => !cancelled && setUpcoming(data))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  const byDay = useMemo(() => {
    const map = {}
    for (const ev of events) {
      for (const day of eventDays(ev)) (map[day] ||= []).push(ev)
    }
    return map
  }, [events])

  const nextEvents = useMemo(() => {
    const nowIso = isoDateTime(now)
    const today = isoDate(now)
    return upcoming
      .filter((ev) => (ev.all_day ? (ev.end || ev.start).slice(0, 10) >= today : (ev.end || ev.start) >= nowIso))
      .slice(0, 5)
  }, [upcoming, now])

  const reload = () => setReloadKey((k) => k + 1)

  async function createEvent(data) {
    await api.post('/widgets/calendar/events', data)
    reload()
  }

  async function deleteEvent(id) {
    try {
      await api.del(`/widgets/calendar/events/${id}`)
    } catch (err) {
      setError(err.message)
    }
    reload()
  }

  function goToday() {
    const t = new Date()
    setMonth(startOfMonth(t))
    setSelected(isoDate(t))
  }

  function selectDay(iso, date) {
    setSelected(iso)
    if (date.getMonth() !== month.getMonth()) setMonth(startOfMonth(date))
  }

  return (
    <div className="calendar">
      <MonthGrid
        month={month}
        days={days}
        today={isoDate(now)}
        selected={selected}
        byDay={byDay}
        onSelect={selectDay}
        onPrev={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
        onNext={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
        onToday={goToday}
      />
      <DayPanel
        day={selected}
        events={byDay[selected] || []}
        nextEvents={nextEvents}
        error={error}
        onCreate={createEvent}
        onDelete={deleteEvent}
      />
    </div>
  )
}
