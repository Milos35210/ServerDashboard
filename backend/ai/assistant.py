"""Der Assistent (JARVIS): verbindet KI-Anbieter, Widget-Aktionen und Dashboard.

Einstellungen in der .env im Projektordner (lädt systemd beim Start):
    GEMINI_API_KEY=...            Pflicht, von https://aistudio.google.com/apikey
    GEMINI_MODEL=...              optional, Standard siehe DEFAULT_MODEL
"""

import os
from datetime import datetime

from core.widget import Widget

from .gemini import GeminiProvider
from .provider import AIProvider, AIReply, AIRequest
from .tools import build_tools, split_tool_name

DEFAULT_MODEL = "gemini-3.1-flash-lite"
WEEKDAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"]

_provider: AIProvider | None = None


def get_provider() -> AIProvider | None:
    """Der eingestellte Anbieter, oder None, wenn kein API-Key da ist."""
    global _provider
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key:
        return None
    model = os.environ.get("GEMINI_MODEL", "").strip() or DEFAULT_MODEL
    if _provider is None or getattr(_provider, "api_key", None) != key or _provider.model != model:
        _provider = GeminiProvider(api_key=key, model=model)
    return _provider


def system_prompt(name: str, user: str | None, has_audio: bool, now: datetime | None = None) -> str:
    now = (now or datetime.now()).astimezone()
    who = f" von {user}" if user else ""
    lines = [
        f"Du bist {name}, der Sprachassistent im Home-Dashboard{who}. Das Dashboard läuft auf einem "
        "Raspberry Pi zu Hause, der als Server dient.",
        "Antworte immer auf Deutsch, freundlich, locker und kurz (meist ein bis zwei Sätze), "
        "denn deine Antwort wird vorgelesen. Kein Markdown, keine Aufzählungszeichen, keine Emojis.",
        f"Jetzt ist {WEEKDAYS[now.weekday()]}, der {now:%d.%m.%Y}, {now:%H:%M} Uhr (Zeitzone {now.tzname()}).",
        "Mit den Werkzeugen kannst du Termine lesen, anlegen, ändern und löschen und die Werte des "
        "Servers abfragen (CPU, Temperatur, RAM, Speicher, Verlauf der letzten Stunde).",
        "Rechne Angaben wie morgen, übermorgen oder nächsten Freitag selbst in ein Datum um und "
        "schreibe Zeiten ohne Zeitzone, z. B. 2026-12-24T18:00.",
        "Wenn eine Uhrzeit fehlt, frag nach, statt sie zu raten. Lösche oder ändere nur Termine, die "
        "eindeutig gemeint sind; hole dir dafür vorher die Termine mit list_events.",
        "Erfinde keine Werte. Wenn ein Werkzeug einen Fehler meldet, sag das ehrlich.",
        "Sag nach einer Aktion kurz, was du getan hast, mit Wochentag und Uhrzeit.",
    ]
    if has_audio:
        lines.append(
            "Die Frage kommt als Sprachaufnahme. Beginne deine Antwort mit dem, was du verstanden hast, "
            "wörtlich in der Form <gehört>…</gehört>, danach folgt die eigentliche Antwort. "
            "Ist die Aufnahme leer oder unverständlich, schreib <gehört></gehört> und bitte freundlich, "
            "es noch einmal zu sagen."
        )
    return "\n".join(lines)


def make_tool_runner(widgets: dict[str, Widget]):
    def run(name: str, args: dict):
        widget_id, action_name = split_tool_name(name)
        widget = widgets.get(widget_id)
        action = widget.get_action(action_name) if widget else None
        if action is None:
            raise ValueError(f"Werkzeug {name} gibt es nicht")
        params = action.params.model_validate(args or {})
        return action.handler(params)

    return run


def ask(
    provider: AIProvider,
    widgets: dict[str, Widget],
    request: AIRequest,
) -> AIReply:
    return provider.ask(request, build_tools(widgets), make_tool_runner(widgets))
