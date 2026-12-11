"""Kalender-Widget: Termine anlegen, anzeigen, ändern, löschen."""

from datetime import date, datetime, time, timedelta

from fastapi import APIRouter, HTTPException, Query, Response

from core.widget import Action, Widget

from . import store
from .models import Event, EventId, EventIn, EventUpdate, ListEventsParams

router = APIRouter()


def _default_range(start: datetime | None, end: datetime | None) -> tuple[datetime, datetime]:
    start = start or datetime.combine(date.today(), time())
    end = end or start + timedelta(days=31)
    return start, end


@router.get("/events", response_model=list[Event])
def get_events(start: datetime | None = Query(None), end: datetime | None = Query(None)):
    """Termine im Zeitraum [start, end). Ohne Angabe: die nächsten 31 Tage."""
    return store.list_events(*_default_range(start, end))


@router.post("/events", response_model=Event, status_code=201)
def post_event(data: EventIn):
    return store.create_event(data)


@router.put("/events/{event_id}", response_model=Event)
def put_event(event_id: int, data: EventIn):
    event = store.update_event(event_id, data)
    if event is None:
        raise HTTPException(404, "Termin nicht gefunden")
    return event


@router.delete("/events/{event_id}", status_code=204)
def remove_event(event_id: int):
    if not store.delete_event(event_id):
        raise HTTPException(404, "Termin nicht gefunden")
    return Response(status_code=204)


# --- Aktionen: dieselben Funktionen, einheitlich beschrieben (für KI & Skripte) ---


def _create(params: EventIn) -> dict:
    return store.create_event(params).model_dump(mode="json")


def _list(params: ListEventsParams) -> list[dict]:
    start = datetime.combine(params.start or date.today(), time())
    events = store.list_events(start, start + timedelta(days=params.days))
    return [e.model_dump(mode="json") for e in events]


def _update(params: EventUpdate) -> dict:
    event = store.update_event(params.id, EventIn(**params.model_dump(exclude={"id"})))
    if event is None:
        raise ValueError(f"Termin {params.id} gibt es nicht")
    return event.model_dump(mode="json")


def _delete(params: EventId) -> dict:
    return {"deleted": store.delete_event(params.id)}


widget = Widget(
    id="calendar",
    title="Kalender",
    description="Persönliche Termine, gespeichert auf dem Pi",
    router=router,
    setup=store.init_table,
    actions=[
        Action("create_event", "Legt einen neuen Termin im Kalender an.", EventIn, _create),
        Action("list_events", "Listet die Termine ab einem Tag für eine Anzahl Tage auf.", ListEventsParams, _list),
        Action(
            "update_event",
            "Ändert einen bestehenden Termin (z. B. verschieben oder umbenennen). Alle Felder neu angeben, "
            "die ID und die bisherigen Werte vorher mit list_events holen.",
            EventUpdate,
            _update,
        ),
        Action("delete_event", "Löscht einen Termin anhand seiner ID.", EventId, _delete),
    ],
)
