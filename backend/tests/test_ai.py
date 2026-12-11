"""Tests für den KI-Assistenten, ohne echte Gemini-Anfragen."""

import base64
import json

import httpx
import pytest


def _gemini_reply(*parts):
    return {"candidates": [{"content": {"role": "model", "parts": list(parts)}}]}


class FakeGemini:
    """Spielt Gemini: gibt nacheinander vorbereitete Antworten zurück und merkt sich die Anfragen."""

    def __init__(self, *replies, status=200):
        self.replies = list(replies)
        self.requests = []
        self.status = status

    def handler(self, request: httpx.Request):
        self.requests.append(json.loads(request.content))
        if self.status != 200:
            return httpx.Response(self.status, json={"error": {"message": "nope"}})
        return httpx.Response(200, json=self.replies.pop(0))


@pytest.fixture()
def fake_gemini(monkeypatch):
    from ai import assistant
    from ai.gemini import GeminiProvider

    def install(fake: FakeGemini):
        client = httpx.Client(transport=httpx.MockTransport(fake.handler))
        provider = GeminiProvider(api_key="test-key", model="test-model", client=client)
        monkeypatch.setattr(assistant, "get_provider", lambda: provider)
        return fake

    return install


def test_status_without_key(client, monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    status = client.get("/api/ai/status").json()
    assert status["enabled"] is False
    assert status["name"]
    r = client.post("/api/ai/ask", json={"text": "Hallo"})
    assert r.status_code == 503


def test_ask_creates_event_with_tool(client, fake_gemini):
    fake = fake_gemini(
        FakeGemini(
            _gemini_reply(
                {
                    "functionCall": {
                        "name": "calendar__create_event",
                        "args": {"title": "Friseur", "start": "2032-03-06T15:00"},
                    },
                    "thoughtSignature": "sig-123",
                }
            ),
            _gemini_reply({"text": "<gehört>Trag Friseur ein</gehört>Erledigt, Friseur steht am Samstag um 15 Uhr drin."}),
        )
    )
    audio = base64.b64encode(b"RIFF....fake").decode()
    r = client.post("/api/ai/ask", json={"audio": audio, "mime_type": "audio/webm;codecs=opus"})
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["heard"] == "Trag Friseur ein"
    assert data["answer"].startswith("Erledigt")
    assert data["actions"] == [{"widget": "calendar", "action": "create_event", "ok": True}]

    # Termin ist wirklich angelegt
    events = client.get("/api/widgets/calendar/events", params={"start": "2032-03-06T00:00", "end": "2032-03-07T00:00"}).json()
    assert [e["title"] for e in events] == ["Friseur"]

    first, second = fake.requests
    assert first["contents"][-1]["parts"][0]["inlineData"]["mimeType"] == "audio/webm"
    assert "<gehört>" in first["systemInstruction"]["parts"][0]["text"]
    names = {f["name"] for f in first["tools"][0]["functionDeclarations"]}
    assert {"calendar__create_event", "calendar__update_event", "system__get_stats"} <= names
    # Signatur geht unverändert zurück, danach das Ergebnis des Werkzeugs
    assert second["contents"][-2]["parts"][0]["thoughtSignature"] == "sig-123"
    result = second["contents"][-1]["parts"][0]["functionResponse"]
    assert result["name"] == "calendar__create_event" and result["response"]["result"]["title"] == "Friseur"


def test_tool_errors_go_back_to_model(client, fake_gemini):
    fake = fake_gemini(
        FakeGemini(
            _gemini_reply({"functionCall": {"name": "calendar__delete_event", "args": {"id": "keine-zahl"}}}),
            _gemini_reply({"text": "Das hat leider nicht geklappt."}),
        )
    )
    r = client.post("/api/ai/ask", json={"text": "Lösch den Termin", "history": [{"role": "assistant", "text": "Hi"}]})
    data = r.json()
    assert data["actions"][0]["ok"] is False
    assert "error" in fake.requests[1]["contents"][-1]["parts"][0]["functionResponse"]["response"]
    # Verlauf: Rolle "assistant" wird für Gemini zu "model"
    assert fake.requests[0]["contents"][0] == {"role": "model", "parts": [{"text": "Hi"}]}


def test_gemini_error_is_readable(client, fake_gemini):
    fake_gemini(FakeGemini(status=429))
    r = client.post("/api/ai/ask", json={"text": "Wie warm ist der Pi?"})
    assert r.status_code == 502
    assert "zu viele Anfragen" in r.json()["detail"]


def test_ask_needs_input(client, fake_gemini):
    fake_gemini(FakeGemini())
    assert client.post("/api/ai/ask", json={"text": "  "}).status_code == 422
    assert client.post("/api/ai/ask", json={"audio": "%%%"}).status_code == 422


def test_schemas_are_gemini_friendly():
    from ai.tools import build_tools, simplify_schema
    from main import WIDGETS

    def walk(schema):
        assert not {"$ref", "$defs", "anyOf", "title", "default"} & schema.keys(), schema
        for prop in schema.get("properties", {}).values():
            walk(prop)
        if "items" in schema:
            walk(schema["items"])

    for tool in build_tools(WIDGETS):
        walk(simplify_schema(tool["parameters"]))

    create = next(t for t in build_tools(WIDGETS) if t["name"] == "calendar__create_event")
    end = simplify_schema(create["parameters"])["properties"]["end"]
    assert end["type"] == "string" and end["nullable"] is True and end["format"] == "date-time"


def test_update_event_action(client):
    created = client.post("/api/actions/calendar/create_event", json={"title": "Alt", "start": "2033-01-01T10:00"}).json()
    event_id = created["result"]["id"]
    r = client.post(
        "/api/actions/calendar/update_event",
        json={"id": event_id, "title": "Neu", "start": "2033-01-02T11:00"},
    )
    assert r.json()["result"]["title"] == "Neu"
    r = client.post("/api/actions/calendar/update_event", json={"id": 999999, "title": "X", "start": "2033-01-02T11:00"})
    assert r.status_code == 422
