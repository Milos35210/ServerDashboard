// Datums-Helfer. Alles in lokaler Zeit, Wochen beginnen am Montag.

export const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

const pad = (n) => String(n).padStart(2, '0')

/** Date -> "2026-12-24" */
export function isoDate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Date -> "2026-12-24T18:00" (so erwartet es das Backend) */
export function isoDateTime(d) {
  return `${isoDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** "2026-12-24" -> Date um 00:00 lokaler Zeit */
export function parseDate(iso) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(d, n) {
  const r = new Date(d)
  r.setDate(r.getDate() + n)
  return r
}

export function startOfMonth(d) {
  return new Date(d.getFullYear(), d.getMonth(), 1)
}

/** Die 42 Tage (6 Wochen), die in der Monatsansicht zu sehen sind */
export function monthGrid(month) {
  const first = startOfMonth(month)
  const offset = (first.getDay() + 6) % 7 // Montag = 0
  const start = addDays(first, -offset)
  return Array.from({ length: 42 }, (_, i) => addDays(start, i))
}

/** Alle Tage ("YYYY-MM-DD"), an denen ein Termin stattfindet */
export function eventDays(event) {
  const start = parseDate(event.start)
  let end = event.end ? parseDate(event.end) : start
  // Termin endet genau um 00:00 -> zählt nicht mehr zum Folgetag
  if (!event.all_day && event.end && event.end.slice(11, 16) === '00:00' && end > start) {
    end = addDays(end, -1)
  }
  const days = []
  for (let d = start; d <= end && days.length < 62; d = addDays(d, 1)) {
    days.push(isoDate(d))
  }
  return days
}

export const monthLabel = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' })
export const dayLabel = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })
export const shortDayLabel = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })

/** "18:00" bzw. "18:00 – 20:00" bzw. "Ganztägig" */
export function timeLabel(event) {
  if (event.all_day) return 'Ganztägig'
  const start = event.start.slice(11, 16)
  if (!event.end) return start
  const sameDay = event.end.slice(0, 10) === event.start.slice(0, 10)
  return sameDay ? `${start} – ${event.end.slice(11, 16)}` : `${start} – ${shortDayLabel.format(parseDate(event.end))}`
}
