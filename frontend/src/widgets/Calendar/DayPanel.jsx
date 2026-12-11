import { useState } from 'react'
import { dayLabel, parseDate, shortDayLabel, timeLabel } from './dates.js'

function EventItem({ event, onDelete, showDate = false }) {
  const [confirming, setConfirming] = useState(false)
  return (
    <li className="cal-event">
      <div className="cal-event-time">
        {showDate && <span className="cal-event-date">{shortDayLabel.format(parseDate(event.start))}</span>}
        {timeLabel(event)}
      </div>
      <div className="cal-event-body">
        <div className="cal-event-title">{event.title}</div>
        {event.location && <div className="cal-event-meta">{event.location}</div>}
      </div>
      {onDelete &&
        (confirming ? (
          <button
            className="btn-danger"
            onClick={() => onDelete(event.id)}
            onBlur={() => setConfirming(false)}
            autoFocus
          >
            Löschen
          </button>
        ) : (
          <button className="icon-btn" onClick={() => setConfirming(true)} aria-label={`${event.title} löschen`}>
            ×
          </button>
        ))}
    </li>
  )
}

function EventForm({ day, onCreate }) {
  const [title, setTitle] = useState('')
  const [allDay, setAllDay] = useState(false)
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function submit(e) {
    e.preventDefault()
    if (!title.trim()) return
    setBusy(true)
    setError(null)
    try {
      await onCreate({
        title: title.trim(),
        all_day: allDay,
        start: `${day}T${allDay ? '00:00' : start}`,
        end: !allDay && end ? `${day}T${end}` : null,
      })
      setTitle('')
      setEnd('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="cal-form" onSubmit={submit}>
      <input
        className="input"
        placeholder="Neuer Termin …"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={200}
        aria-label="Titel"
      />
      {!allDay && (
        <div className="cal-form-row">
          <input
            className="input"
            type="time"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            aria-label="Beginn"
            required
          />
          <span className="muted">bis</span>
          <input className="input" type="time" value={end} onChange={(e) => setEnd(e.target.value)} aria-label="Ende" />
        </div>
      )}
      <div className="cal-form-row">
        <label className="checkbox">
          <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
          Ganztägig
        </label>
        <button className="btn" type="submit" disabled={busy || !title.trim()}>
          Hinzufügen
        </button>
      </div>
      {error && <div className="error-text">{error}</div>}
    </form>
  )
}

export default function DayPanel({ day, events, nextEvents, error, onCreate, onDelete }) {
  return (
    <div className="cal-panel">
      <h3 className="cal-panel-title">{dayLabel.format(parseDate(day))}</h3>
      {error && <div className="error-text">Kalender nicht erreichbar ({error})</div>}

      {events.length ? (
        <ul className="cal-events">
          {events.map((ev) => (
            <EventItem key={ev.id} event={ev} onDelete={onDelete} />
          ))}
        </ul>
      ) : (
        <p className="muted">Keine Termine.</p>
      )}

      <EventForm key={day} day={day} onCreate={onCreate} />

      {nextEvents.length > 0 && (
        <>
          <h4 className="cal-subtitle">Als Nächstes</h4>
          <ul className="cal-events is-compact">
            {nextEvents.map((ev) => (
              <EventItem key={ev.id} event={ev} showDate />
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
