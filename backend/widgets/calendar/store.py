"""Datenbank-Zugriff für Termine."""

from datetime import datetime

from core.db import connect

from .models import Event, EventIn

FMT = "%Y-%m-%dT%H:%M"


def init_table() -> None:
    with connect() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS calendar_events (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                title      TEXT NOT NULL,
                start_at   TEXT NOT NULL,
                end_at     TEXT,
                all_day    INTEGER NOT NULL DEFAULT 0,
                location   TEXT,
                notes      TEXT,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        conn.execute("CREATE INDEX IF NOT EXISTS idx_calendar_start ON calendar_events(start_at)")


def _row_to_event(row) -> Event:
    return Event(
        id=row["id"],
        title=row["title"],
        start=row["start_at"],
        end=row["end_at"],
        all_day=bool(row["all_day"]),
        location=row["location"],
        notes=row["notes"],
    )


def _values(data: EventIn) -> tuple:
    return (
        data.title,
        data.start.strftime(FMT),
        data.end.strftime(FMT) if data.end else None,
        int(data.all_day),
        data.location,
        data.notes,
    )


def list_events(start: datetime, end: datetime) -> list[Event]:
    """Alle Termine, die den Zeitraum [start, end) berühren."""
    with connect() as conn:
        rows = conn.execute(
            """
            SELECT * FROM calendar_events
            WHERE start_at < ? AND COALESCE(end_at, start_at) >= ?
            ORDER BY start_at, id
            """,
            (end.strftime(FMT), start.strftime(FMT)),
        ).fetchall()
    return [_row_to_event(r) for r in rows]


def get_event(event_id: int) -> Event | None:
    with connect() as conn:
        row = conn.execute("SELECT * FROM calendar_events WHERE id = ?", (event_id,)).fetchone()
    return _row_to_event(row) if row else None


def create_event(data: EventIn) -> Event:
    with connect() as conn:
        cur = conn.execute(
            "INSERT INTO calendar_events (title, start_at, end_at, all_day, location, notes) VALUES (?, ?, ?, ?, ?, ?)",
            _values(data),
        )
        event_id = cur.lastrowid
    return get_event(event_id)


def update_event(event_id: int, data: EventIn) -> Event | None:
    with connect() as conn:
        cur = conn.execute(
            "UPDATE calendar_events SET title=?, start_at=?, end_at=?, all_day=?, location=?, notes=? WHERE id=?",
            (*_values(data), event_id),
        )
        if cur.rowcount == 0:
            return None
    return get_event(event_id)


def delete_event(event_id: int) -> bool:
    with connect() as conn:
        cur = conn.execute("DELETE FROM calendar_events WHERE id = ?", (event_id,))
        return cur.rowcount > 0
