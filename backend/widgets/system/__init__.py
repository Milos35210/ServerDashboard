"""System-Widget: CPU, Temperatur, RAM und Speicherplatz des Pi."""

from fastapi import APIRouter

from core.widget import Action, Widget

from . import stats
from .models import NoParams, SystemStats

router = APIRouter()


@router.get("/stats", response_model=SystemStats)
def get_stats():
    """Aktuelle Systemwerte des Servers, auf dem das Dashboard läuft."""
    return stats.read_stats()


def _get_stats(_params: NoParams) -> dict:
    return stats.read_stats().model_dump()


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
    ],
)
