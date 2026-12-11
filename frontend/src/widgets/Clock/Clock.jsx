import { useEffect, useState } from 'react'
import './Clock.css'

const dateFormat = new Intl.DateTimeFormat('de-DE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

function pad(n) {
  return String(n).padStart(2, '0')
}

export default function Clock({ settings = {} }) {
  const { showSeconds = true, showDate = true } = settings
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    // Auf die nächste volle Sekunde ausrichten, damit die Anzeige nicht "springt"
    let interval
    const timeout = setTimeout(
      () => {
        setNow(new Date())
        interval = setInterval(() => setNow(new Date()), 1000)
      },
      1000 - (Date.now() % 1000),
    )
    return () => {
      clearTimeout(timeout)
      clearInterval(interval)
    }
  }, [])

  return (
    <div className="clock">
      <div className="clock-time">
        {pad(now.getHours())}:{pad(now.getMinutes())}
        {showSeconds && <span className="clock-seconds">:{pad(now.getSeconds())}</span>}
      </div>
      {showDate && <div className="clock-date">{dateFormat.format(now)}</div>}
    </div>
  )
}
