"""Schnittstelle für KI-Anbieter.

Später kommen hier z. B. GeminiProvider (Google API-Key in einer .env-Datei)
und OllamaProvider (lokales Modell) dazu. Beide bekommen dieselben Tools und
liefern zurück, welche Aktion mit welchen Parametern ausgeführt werden soll.
"""

from dataclasses import dataclass, field
from typing import Any, Protocol


@dataclass
class ToolCall:
    widget: str
    action: str
    params: dict[str, Any] = field(default_factory=dict)


@dataclass
class AIReply:
    text: str = ""
    tool_calls: list[ToolCall] = field(default_factory=list)


class AIProvider(Protocol):
    def ask(self, prompt: str, tools: list[dict], history: list[dict] | None = None) -> AIReply:
        """Schickt eine Anfrage samt verfügbarer Tools an das Modell."""
        ...
