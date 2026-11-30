import { WEEKDAYS, dayLabel, isoDate, monthLabel } from './dates.js'

export default function MonthGrid({ month, days, today, selected, byDay, onSelect, onPrev, onNext, onToday }) {
  return (
    <div className="cal-month">
      <div className="cal-header">
        <button className="icon-btn" onClick={onPrev} aria-label="Vorheriger Monat">
          ‹
        </button>
        <h3 className="cal-title">{monthLabel.format(month)}</h3>
        <button className="icon-btn" onClick={onNext} aria-label="Nächster Monat">
          ›
        </button>
        <button className="btn-ghost" onClick={onToday}>
          Heute
        </button>
      </div>

      <div className="cal-grid" role="grid">
        {WEEKDAYS.map((w) => (
          <div key={w} className="cal-weekday">
            {w}
          </div>
        ))}
        {days.map((date) => {
          const iso = isoDate(date)
          const count = byDay[iso]?.length || 0
          const classes = ['cal-day']
          if (date.getMonth() !== month.getMonth()) classes.push('is-outside')
          if (iso === today) classes.push('is-today')
          if (iso === selected) classes.push('is-selected')
          return (
            <button
              key={iso}
              className={classes.join(' ')}
              onClick={() => onSelect(iso, date)}
              aria-label={`${dayLabel.format(date)}${count ? `, ${count} Termin(e)` : ''}`}
              aria-pressed={iso === selected}
            >
              <span className="cal-day-num">{date.getDate()}</span>
              {count > 0 && (
                <span className="cal-dots" aria-hidden="true">
                  {Array.from({ length: Math.min(count, 3) }, (_, i) => (
                    <span key={i} className="cal-dot" />
                  ))}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
