"""Wandelt Widget-Aktionen in Tool-Beschreibungen für KI-Modelle um."""

from core.widget import Widget


def build_tools(widgets: dict[str, Widget]) -> list[dict]:
    """Ein Tool pro Aktion, Name im Format <widget>__<aktion>.

    Das Format (name, description, parameters als JSON Schema) verstehen
    sowohl Gemini (function declarations) als auch Ollama (tools).
    """
    tools = []
    for widget in widgets.values():
        for action in widget.actions:
            schema = action.schema()
            schema["name"] = f"{widget.id}__{action.name}"
            tools.append(schema)
    return tools


def split_tool_name(name: str) -> tuple[str, str]:
    """'calendar__create_event' -> ('calendar', 'create_event')"""
    widget_id, _, action = name.partition("__")
    return widget_id, action
