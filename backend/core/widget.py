"""Die Widget-Schnittstelle.

Jedes Backend-Widget ist ein Paket unter backend/widgets/<name>/ und stellt
in seiner __init__.py eine Variable `widget = Widget(...)` bereit.

Ein Widget kann drei Dinge mitbringen, alle optional:
- router:  eigene API-Endpunkte, erreichbar unter /api/widgets/<id>/...
- actions: Aktionen mit beschriebenen Parametern. Das Frontend, Skripte und
           später die KI rufen sie einheitlich über /api/actions auf.
- setup:   Funktion, die beim Start einmal läuft (z. B. Tabelle anlegen).
"""

from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel


@dataclass
class Action:
    name: str
    description: str
    params: type[BaseModel]
    handler: Callable[[Any], Any]

    def schema(self) -> dict:
        """Beschreibung im JSON-Schema-Format, wie sie KI-APIs für Tools erwarten."""
        return {
            "name": self.name,
            "description": self.description,
            "parameters": self.params.model_json_schema(),
        }


@dataclass
class Widget:
    id: str
    title: str
    description: str = ""
    router: APIRouter | None = None
    actions: list[Action] = field(default_factory=list)
    setup: Callable[[], None] | None = None

    def get_action(self, name: str) -> Action | None:
        return next((a for a in self.actions if a.name == name), None)
