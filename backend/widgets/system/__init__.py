"""System-Widget: CPU, Temperatur, RAM und Speicherplatz des Pi."""

from fastapi import APIRouter, Query

from core.widget import Action, Widget

from . import stats
from .models import HistoryParams, NoParams, SystemHistory, SystemStats

router = APIRouter()


@router.get("/stats", response_model=SystemStats)
def get_stats():
    """Aktuelle Systemwerte des Servers, auf dem das Dashboard läuft."""
    return stats.read_stats()


@router.get("/history", response_model=SystemHistory)
def get_history(minutes: int = Query(60, ge=1, le=60)):
    """Verlauf von CPU, RAM und Temperatur, ein Punkt alle 10 Sekunden."""
    return stats.read_history(minutes)


def _get_stats(_params: NoParams) -> dict:
    return stats.read_stats().model_dump()


def _get_history(params: HistoryParams) -> dict:
    history = stats.read_history(params.minutes)
    points = history.points
    if not points:
        return {"minutes": params.minutes, "points": 0}
    cpu = [p.cpu for p in points]
    temps = [p.temperature for p in points if p.temperature is not None]
    summary = {
        "minutes": params.minutes,
        "points": len(points),
        "cpu_avg": round(sum(cpu) / len(cpu), 1),
        "cpu_max": max(cpu),
        "memory_avg": round(sum(p.memory for p in points) / len(points), 1),
    }
    if temps:
        summary["temperature_avg"] = round(sum(temps) / len(temps), 1)
        summary["temperature_max"] = max(temps)
    return summary


widget = Widget(
    id="system",
    title="Server",
    description="Systemwerte des Pi: CPU, Temperatur, RAM, Speicherplatz",
    router=router,
    setup=stats.prime,
    actions=[
        Action(
            "get_stats",
            "Liefert die aktuellen Systemwerte des Servers: CPU-Auslastung und -Temperatur, "
            "RAM, freier Speicherplatz je Laufwerk (Bytes), Laufzeit.",
            NoParams,
            _get_stats,
        ),
        Action(
            "get_history",
            "Fasst CPU-Auslastung, RAM und Temperatur der letzten Minuten zusammen "
            "(Durchschnitt und Spitze, höchstens 60 Minuten zurück).",
            HistoryParams,
            _get_history,
        ),
    ],
)
