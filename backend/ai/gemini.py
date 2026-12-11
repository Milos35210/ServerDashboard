"""Gemini-Anbieter über die REST-API (generateContent mit Function Calling).

Ablauf einer Frage:
1. Frage (Text oder Sprachaufnahme) samt Werkzeugen an Gemini schicken
2. Will Gemini ein Werkzeug benutzen, führen wir es aus und schicken das Ergebnis zurück
3. Das wiederholt sich, bis Gemini mit Text antwortet (höchstens MAX_STEPS Runden)

Wichtig: Die Antwort des Modells geht unverändert zurück in den Verlauf. Gemini 3
hängt an Werkzeug-Aufrufe eine "thoughtSignature", ohne die die nächste Anfrage
mit Fehler 400 abgelehnt wird.
"""

import base64
import json
import logging
import re

import httpx

from .provider import AIError, AIReply, AIRequest, ToolCall, ToolRunner
from .tools import simplify_schema, split_tool_name

log = logging.getLogger("dashboard.ai")

API_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
MAX_STEPS = 6
TIMEOUT_SECONDS = 45

_HEARD = re.compile(r"<gehört>(.*?)</gehört>", re.DOTALL | re.IGNORECASE)


def _json_safe(value):
    """Ergebnisse von Aktionen als reines JSON (Datum -> Text usw.)."""
    return json.loads(json.dumps(value, default=str))


class GeminiProvider:
    name = "gemini"

    def __init__(self, api_key: str, model: str, client: httpx.Client | None = None):
        self.api_key = api_key
        self.model = model
        self._client = client or httpx.Client(timeout=TIMEOUT_SECONDS)

    # --- Anfrage an die API ---

    def _generate(self, body: dict) -> dict:
        try:
            r = self._client.post(
                API_URL.format(model=self.model),
                headers={"x-goog-api-key": self.api_key},
                json=body,
            )
        except httpx.HTTPError as e:
            raise AIError(f"Gemini nicht erreichbar ({e.__class__.__name__})") from e
        if r.status_code != 200:
            raise AIError(self._error_message(r))
        data = r.json()
        candidates = data.get("candidates") or []
        if not candidates or "content" not in candidates[0]:
            reason = (data.get("promptFeedback") or {}).get("blockReason") or (
                candidates[0].get("finishReason") if candidates else "keine Antwort"
            )
            raise AIError(f"Gemini hat nicht geantwortet ({reason})")
        return candidates[0]["content"]

    def _error_message(self, r: httpx.Response) -> str:
        try:
            message = r.json()["error"]["message"]
        except (ValueError, KeyError, TypeError):
            message = r.text[:200]
        log.warning("Gemini-Fehler %s: %s", r.status_code, message)
        if r.status_code == 429:
            return "Gemini: zu viele Anfragen, das Gratis-Kontingent ist gerade aufgebraucht. Kurz warten."
        if r.status_code in (401, 403) or "API key" in message:
            return "Gemini lehnt den API-Key ab. Steht der richtige GEMINI_API_KEY in der .env?"
        if r.status_code == 404:
            return f"Gemini kennt das Modell „{self.model}“ nicht. GEMINI_MODEL in der .env prüfen."
        return f"Gemini-Fehler {r.status_code}: {message}"

    # --- Gespräch mit Werkzeugen ---

    def ask(self, request: AIRequest, tools: list[dict], run_tool: ToolRunner) -> AIReply:
        contents = [
            {"role": "user" if t.role == "user" else "model", "parts": [{"text": t.text}]}
            for t in request.history
            if t.text
        ]
        parts: list[dict] = []
        if request.audio:
            parts.append(
                {
                    "inlineData": {
                        "mimeType": request.audio_mime or "audio/webm",
                        "data": base64.b64encode(request.audio).decode("ascii"),
                    }
                }
            )
        if request.text:
            parts.append({"text": request.text})
        contents.append({"role": "user", "parts": parts})

        body = {
            "systemInstruction": {"parts": [{"text": request.system}]},
            "contents": contents,
        }
        if tools:
            body["tools"] = [
                {
                    "functionDeclarations": [
                        {
                            "name": t["name"],
                            "description": t["description"],
                            "parameters": simplify_schema(t["parameters"]),
                        }
                        for t in tools
                    ]
                }
            ]

        reply = AIReply()
        texts: list[str] = []
        for _ in range(MAX_STEPS):
            content = self._generate(body)
            model_parts = content.get("parts") or []
            texts += [p["text"] for p in model_parts if p.get("text") and not p.get("thought")]
            calls = [p["functionCall"] for p in model_parts if "functionCall" in p]
            if not calls:
                break
            # Antwort des Modells unverändert zurück in den Verlauf (mit thoughtSignature)
            contents.append({"role": "model", "parts": model_parts})
            responses = []
            for call in calls:
                name = call.get("name", "")
                args = call.get("args") or {}
                widget, action = split_tool_name(name)
                record = ToolCall(widget=widget, action=action, params=args)
                try:
                    result = {"result": _json_safe(run_tool(name, args))}
                except Exception as e:  # noqa: BLE001 - Fehler gehen ans Modell, nicht an den Nutzer
                    record.ok = False
                    record.error = str(e)
                    result = {"error": str(e)}
                reply.tool_calls.append(record)
                response = {"name": name, "response": result}
                if call.get("id"):
                    response["id"] = call["id"]
                responses.append({"functionResponse": response})
            contents.append({"role": "user", "parts": responses})
        else:
            texts.append("Das war mir zu verschachtelt, ich habe nach mehreren Schritten aufgehört.")

        full = "\n".join(texts).strip()
        heard = _HEARD.search(full)
        reply.heard = heard.group(1).strip() if heard else ""
        reply.text = _HEARD.sub("", full).strip()
        return reply
