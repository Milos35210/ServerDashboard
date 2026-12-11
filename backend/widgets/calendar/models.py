from datetime import date, datetime

from pydantic import BaseModel, Field, field_validator, model_validator


def _to_local_minutes(value: datetime) -> datetime:
    """Speichert alles als lokale Zeit ohne Zeitzone, auf die Minute genau.

    Kommt eine Zeit mit Zeitzone (z. B. "...Z" von einer KI), wird sie in die
    Zeitzone des Pi umgerechnet.
    """
    if value.tzinfo is not None:
        value = value.astimezone().replace(tzinfo=None)
    return value.replace(second=0, microsecond=0)


class EventIn(BaseModel):
    title: str = Field(min_length=1, max_length=200, description="Titel des Termins")
    start: datetime = Field(description="Beginn, z. B. 2026-12-24T18:00 (bei ganztägig nur das Datum zählt)")
    end: datetime | None = Field(None, description="Ende (optional). Bei ganztägig: letzter Tag")
    all_day: bool = Field(False, description="Ganztägiger Termin")
    location: str | None = Field(None, max_length=200)
    notes: str | None = Field(None, max_length=2000)

    @field_validator("start", "end")
    @classmethod
    def _normalize(cls, v: datetime | None) -> datetime | None:
        return _to_local_minutes(v) if v is not None else None

    @model_validator(mode="after")
    def _check(self):
        if self.all_day:
            self.start = self.start.replace(hour=0, minute=0)
            if self.end is not None:
                self.end = self.end.replace(hour=0, minute=0)
        if self.end is not None and self.end < self.start:
            raise ValueError("Ende liegt vor dem Beginn")
        return self


class Event(EventIn):
    id: int


class ListEventsParams(BaseModel):
    start: date | None = Field(None, description="Erster Tag (Standard: heute)")
    days: int = Field(7, ge=1, le=366, description="Wie viele Tage ab start")


class EventId(BaseModel):
    id: int = Field(description="ID des Termins")


class EventUpdate(EventIn):
    id: int = Field(description="ID des Termins, der geändert wird")
