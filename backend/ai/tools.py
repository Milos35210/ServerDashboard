"""Wandelt Widget-Aktionen in Tool-Beschreibungen für KI-Modelle um."""

from core.widget import Widget

# Diese Schema-Angaben versteht die Gemini-API im Feld "parameters" nicht
_DROP_KEYS = {"title", "default", "$defs", "additionalProperties", "examples"}
# Erlaubte "format"-Werte für Text
_STRING_FORMATS = {"date-time", "enum"}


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


def simplify_schema(schema: dict, defs: dict | None = None) -> dict:
    """Macht aus einem Pydantic-JSON-Schema die schlichte Form, die Gemini erwartet.

    - $ref auf $defs wird eingesetzt
    - "anyOf": [X, null] (optionale Felder) wird zu X mit "nullable": true
    - Titel, Standardwerte usw. fallen weg, ein Standardwert wandert in die Beschreibung
    """
    defs = defs if defs is not None else schema.get("$defs", {})
    if "$ref" in schema:
        target = defs.get(schema["$ref"].split("/")[-1], {})
        merged = {**target, **{k: v for k, v in schema.items() if k != "$ref"}}
        return simplify_schema(merged, defs)

    if "anyOf" in schema:
        options = [o for o in schema["anyOf"] if o.get("type") != "null"]
        nullable = len(options) < len(schema["anyOf"])
        base = simplify_schema(options[0], defs) if options else {"type": "string"}
        rest = {k: v for k, v in schema.items() if k != "anyOf"}
        out = {**base, **simplify_schema(rest, defs)} if rest else base
        if nullable:
            out["nullable"] = True
        return out

    out: dict = {}
    for key, value in schema.items():
        if key in _DROP_KEYS:
            continue
        if key == "properties":
            out[key] = {name: simplify_schema(prop, defs) for name, prop in value.items()}
        elif key == "items":
            out[key] = simplify_schema(value, defs)
        elif key == "format" and schema.get("type") == "string":
            if value in _STRING_FORMATS:
                out[key] = value
            elif value == "date":
                out["description"] = (schema.get("description", "") + " (Datum, Format JJJJ-MM-TT)").strip()
        elif key == "description" and "description" in out:
            continue  # schon durch "date" ergänzt
        else:
            out[key] = value
    if "default" in schema and schema["default"] is not None:
        out["description"] = (out.get("description", "") + f" (Standard: {schema['default']})").strip()
    return out
