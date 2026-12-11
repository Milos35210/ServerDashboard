def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_dashboard_config(client):
    from core.config import config_widgets

    config = client.get("/api/dashboard").json()
    widgets = config_widgets(config)
    types = [w["type"] for w in widgets]
    assert "clock" in types and "calendar" in types
    ids = [w["id"] for w in widgets]
    assert len(ids) == len(set(ids)), "Widget-IDs müssen über alle Seiten eindeutig sein"
    if config.get("pages"):
        page_ids = [p["id"] for p in config["pages"]]
        assert len(page_ids) == len(set(page_ids))


def test_config_widgets_old_format():
    from core.config import config_widgets

    assert config_widgets({"widgets": [{"id": "a"}]}) == [{"id": "a"}]
    assert config_widgets({"pages": [{"widgets": [{"id": "a"}]}, {"widgets": [{"id": "b"}]}]}) == [
        {"id": "a"},
        {"id": "b"},
    ]


def test_calendar_crud(client):
    r = client.post(
        "/api/widgets/calendar/events",
        json={"title": "Zahnarzt", "start": "2030-05-14T10:00", "end": "2030-05-14T11:00"},
    )
    assert r.status_code == 201
    event = r.json()
    assert event["title"] == "Zahnarzt"
    assert event["start"] == "2030-05-14T10:00:00"

    r = client.get("/api/widgets/calendar/events", params={"start": "2030-05-01T00:00", "end": "2030-06-01T00:00"})
    assert [e["id"] for e in r.json()] == [event["id"]]

    r = client.put(
        f"/api/widgets/calendar/events/{event['id']}",
        json={"title": "Zahnarzt (verschoben)", "start": "2030-05-15T09:00"},
    )
    assert r.json()["title"] == "Zahnarzt (verschoben)"

    assert client.delete(f"/api/widgets/calendar/events/{event['id']}").status_code == 204
    assert client.delete(f"/api/widgets/calendar/events/{event['id']}").status_code == 404


def test_all_day_event_spans_days(client):
    client.post(
        "/api/widgets/calendar/events",
        json={"title": "Urlaub", "start": "2030-07-01T15:30", "end": "2030-07-03", "all_day": True},
    )
    # Mitten im Urlaub abgefragt, muss er auftauchen
    r = client.get("/api/widgets/calendar/events", params={"start": "2030-07-02T00:00", "end": "2030-07-03T00:00"})
    events = r.json()
    assert len(events) == 1
    assert events[0]["start"] == "2030-07-01T00:00:00"


def test_end_before_start_rejected(client):
    r = client.post(
        "/api/widgets/calendar/events",
        json={"title": "Falsch", "start": "2030-01-02T10:00", "end": "2030-01-01T10:00"},
    )
    assert r.status_code == 422


def test_actions_list_and_run(client):
    actions = client.get("/api/actions").json()
    names = {(a["widget"], a["name"]) for a in actions}
    assert ("calendar", "create_event") in names
    create = next(a for a in actions if a["name"] == "create_event")
    assert "title" in create["parameters"]["properties"]

    r = client.post("/api/actions/calendar/create_event", json={"title": "Per Aktion", "start": "2031-01-01T12:00"})
    assert r.status_code == 200
    created = r.json()["result"]

    r = client.post("/api/actions/calendar/list_events", json={"start": "2031-01-01", "days": 1})
    assert [e["id"] for e in r.json()["result"]] == [created["id"]]

    r = client.post("/api/actions/calendar/delete_event", json={"id": created["id"]})
    assert r.json()["result"] == {"deleted": True}


def test_action_errors(client):
    assert client.post("/api/actions/calendar/nope", json={}).status_code == 404
    assert client.post("/api/actions/calendar/create_event", json={"title": ""}).status_code == 422


def test_ai_tools_built_from_actions():
    from ai.tools import build_tools, split_tool_name
    from main import WIDGETS

    tools = build_tools(WIDGETS)
    assert any(t["name"] == "calendar__create_event" for t in tools)
    assert split_tool_name("calendar__create_event") == ("calendar", "create_event")


def test_system_stats(client):
    r = client.get("/api/widgets/system/stats")
    assert r.status_code == 200
    stats = r.json()
    assert stats["hostname"]
    assert 0 <= stats["cpu"]["percent"] <= 100
    assert len(stats["cpu"]["load"]) == 3
    assert stats["memory"]["total"] > 0
    assert stats["disks"] and stats["disks"][0]["mountpoint"] == "/"
    disk = stats["disks"][0]
    assert disk["used"] + disk["free"] <= disk["total"]


def test_system_action(client):
    actions = client.get("/api/actions").json()
    assert any(a["widget"] == "system" and a["name"] == "get_stats" for a in actions)
    r = client.post("/api/actions/system/get_stats", json={})
    assert r.status_code == 200
    assert r.json()["result"]["memory"]["total"] > 0


def test_frontend_cache_headers(tmp_path):
    """index.html immer frisch holen, gehashte Assets dürfen im Cache bleiben."""
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from main import FrontendFiles

    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<!doctype html><title>x</title>")
    (tmp_path / "assets" / "index-abc123.js").write_text("console.log(1)")
    app = FastAPI()
    app.mount("/", FrontendFiles(directory=tmp_path, html=True))

    with TestClient(app) as c:
        assert c.get("/").headers["cache-control"] == "no-cache"
        assert c.get("/index.html").headers["cache-control"] == "no-cache"
        assert "immutable" in c.get("/assets/index-abc123.js").headers["cache-control"]


def test_every_configured_widget_has_frontend():
    """Jeder "type" in config/dashboard.json braucht ein Frontend-Widget, sonst steht dort
    "Unbekannter Widget-Typ"."""
    import re

    from core.config import BASE_DIR, config_widgets, load_dashboard_config

    frontend_types = {
        m.group(1)
        for f in (BASE_DIR / "frontend" / "src" / "widgets").glob("*/index.js")
        if (m := re.search(r"type:\s*['\"]([\w-]+)['\"]", f.read_text(encoding="utf-8")))
    }
    configured = {w["type"] for w in config_widgets(load_dashboard_config())}
    assert configured <= frontend_types, f"ohne Frontend: {configured - frontend_types}"


def test_system_history(client):
    from widgets.system import stats

    # Zwei volle Messrunden einspielen, ohne auf den Hintergrund-Thread zu warten
    for _ in range(stats.HISTORY_EVERY * 2):
        stats.sampler.sample()
    r = client.get("/api/widgets/system/history", params={"minutes": 5})
    assert r.status_code == 200
    data = r.json()
    assert data["interval_seconds"] == 10
    assert len(data["points"]) >= 2
    point = data["points"][-1]
    assert 0 <= point["cpu"] <= 100 and point["memory"] > 0

    r = client.post("/api/actions/system/get_history", json={"minutes": 5})
    summary = r.json()["result"]
    assert summary["points"] >= 2 and "cpu_max" in summary

    assert client.get("/api/widgets/system/history", params={"minutes": 0}).status_code == 422


def test_link_check():
    import threading
    from http.server import BaseHTTPRequestHandler, HTTPServer

    from core.services import check_url

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(401)  # z. B. Login nötig: Dienst läuft trotzdem
            self.end_headers()

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        assert check_url(f"http://127.0.0.1:{server.server_port}/", timeout=2)
    finally:
        server.shutdown()
        server.server_close()
    assert not check_url(f"http://127.0.0.1:{server.server_port}/", timeout=1)
    assert not check_url("kein-link", timeout=1)


def test_services_endpoint(client, monkeypatch):
    import main

    config = {"services": [{"title": "Kaputt", "check": "http://127.0.0.1:9/"}, {"oops": 1}]}
    monkeypatch.setattr(main, "load_dashboard_config", lambda: config)
    assert client.get("/api/services").json() == [{"title": "Kaputt", "up": False}]
