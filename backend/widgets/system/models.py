from pydantic import BaseModel, Field


class CpuStats(BaseModel):
    percent: float = Field(description="Auslastung aller Kerne in Prozent")
    cores: int
    load: list[float] = Field(description="Durchschnittliche Last über 1, 5 und 15 Minuten")
    temperature: float | None = Field(None, description="CPU-Temperatur in °C, falls messbar")


class MemoryStats(BaseModel):
    total: int = Field(description="Bytes")
    used: int = Field(description="Bytes, belegt (ohne Cache)")
    available: int = Field(description="Bytes, noch frei verfügbar")
    percent: float


class DiskStats(BaseModel):
    mountpoint: str
    device: str
    total: int = Field(description="Bytes")
    used: int = Field(description="Bytes")
    free: int = Field(description="Bytes")
    percent: float


class SystemStats(BaseModel):
    hostname: str
    uptime_seconds: int
    cpu: CpuStats
    memory: MemoryStats
    disks: list[DiskStats]


class HistoryPoint(BaseModel):
    t: int = Field(description="Zeitpunkt als Unix-Zeit in Sekunden")
    cpu: float = Field(description="Durchschnittliche CPU-Auslastung in Prozent")
    memory: float = Field(description="RAM-Belegung in Prozent")
    temperature: float | None = Field(None, description="CPU-Temperatur in °C")


class SystemHistory(BaseModel):
    interval_seconds: int = Field(description="Abstand zwischen zwei Punkten")
    points: list[HistoryPoint] = Field(description="Älteste zuerst")


class HistoryParams(BaseModel):
    minutes: int = Field(60, ge=1, le=60, description="Wie viele Minuten zurück (höchstens 60)")


class NoParams(BaseModel):
    """Die Aktion braucht keine Parameter."""
