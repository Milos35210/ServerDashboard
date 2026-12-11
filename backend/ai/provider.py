"""Gemeinsame Bausteine für KI-Anbieter.

Ein Anbieter (heute Gemini, später vielleicht Ollama) bekommt eine Anfrage
als Text oder Sprachaufnahme, die Werkzeuge (= Widget-Aktionen) und eine
Funktion, mit der er ein Werkzeug ausführen lässt. Er spricht so oft mit
seinem Modell, bis eine Antwort feststeht, und liefert ein AIReply zurück.
"""

from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any, Protocol


class AIError(Exception):
    """Fehler, den der Nutzer sehen darf (z. B. falscher API-Key, Limit erreicht)."""


@dataclass
class Turn:
    role: str  # "user" oder "assistant"
    text: str


@dataclass
class AIRequest:
    system: str
    text: str | None = None
    audio: bytes | None = None
    audio_mime: str | None = None
    history: list[Turn] = field(default_factory=list)


@dataclass
class ToolCall:
    widget: str
    action: str
    params: dict[str, Any] = field(default_factory=dict)
    ok: bool = True
    error: str | None = None


@dataclass
class AIReply:
    text: str = ""
    heard: str = ""  # bei Sprachaufnahmen: was das Modell verstanden hat
    tool_calls: list[ToolCall] = field(default_factory=list)


# Führt ein Werkzeug aus: (Name im Format widget__aktion, Parameter) -> Ergebnis.
# Wirft eine Exception, wenn es nicht klappt; der Anbieter meldet das dem Modell.
ToolRunner = Callable[[str, dict], Any]


class AIProvider(Protocol):
    name: str
    model: str

    def ask(self, request: AIRequest, tools: list[dict], run_tool: ToolRunner) -> AIReply: ...
