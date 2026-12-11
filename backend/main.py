"""Home Dashboard: Backend für den Raspberry Pi.

Startet die API, lädt alle Widgets aus backend/widgets/ und liefert das
gebaute Frontend (frontend/dist) aus. Damit läuft alles unter einer Adresse,
z. B. http://raspberrypi:8000

Start (im Ordner backend/):
    python main.py
oder
    uvicorn main:app --host 0.0.0.0 --port 8000
"""

import logging
from contextlib import asynccontextmanager
from typing import Any

import uvicorn
from fastapi import Body, FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError

from core.config import FRONTEND_DIST, HOST, PORT, load_dashboard_config
from core.services import service_status
from core.registry import discover_widgets

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger("dashboard")

WIDGETS = discover_widgets()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    for widget in WIDGETS.values():
        if widget.setup:
            widget.setup()
    log.info("Widgets geladen: %s", ", ".join(WIDGETS) or "keine")
    yield


app = FastAPI(title="Home Dashboard", lifespan=lifespan)


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/dashboard")
def dashboard():
    """Titel und Anordnung der Widgets aus config/dashboard.json."""
    return load_dashboard_config()


@app.get("/api/services")
def services():
    """Dienste aus config/dashboard.json ("services"), jeweils mit Angabe ob erreichbar."""
    return service_status(load_dashboard_config().get("services", []))


@app.get("/api/actions")
def list_actions():
    """Alle Aktionen aller Widgets mit Parameter-Beschreibung (JSON Schema)."""
    return [
        {"widget": w.id, **action.schema()}
        for w in WIDGETS.values()
        for action in w.actions
    ]


@app.post("/api/actions/{widget_id}/{action_name}")
def run_action(widget_id: str, action_name: str, params: dict[str, Any] = Body(default_factory=dict)):
    """Führt eine Aktion aus, z. B. POST /api/actions/calendar/create_event."""
    widget = WIDGETS.get(widget_id)
    action = widget.get_action(action_name) if widget else None
    if action is None:
        raise HTTPException(404, f"Aktion {widget_id}/{action_name} gibt es nicht")
    try:
        parsed = action.params.model_validate(params)
    except ValidationError as e:
        raise HTTPException(422, e.errors(include_url=False, include_context=False)) from e
    return {"result": action.handler(parsed)}


for _widget in WIDGETS.values():
    if _widget.router:
        app.include_router(_widget.router, prefix=f"/api/widgets/{_widget.id}", tags=[_widget.title])


class FrontendFiles(StaticFiles):
    """Liefert frontend/dist aus und sagt dem Browser, was er wie lange behalten darf.

    index.html muss der Browser bei jedem Aufruf kurz nachfragen (no-cache), sonst zeigt er
    nach einem Update noch das alte Frontend, das neue Widgets nicht kennt. Die Dateien unter
    assets/ tragen einen Hash im Namen und ändern sich nie, die dürfen ewig im Cache bleiben.
    """

    async def get_response(self, path: str, scope):
        response = await super().get_response(path, scope)
        if path.startswith("assets/"):
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        else:
            response.headers["Cache-Control"] = "no-cache"
        return response


# Das gebaute Frontend ausliefern. Muss als Letztes kommen, damit /api/... vorgeht.
if FRONTEND_DIST.is_dir():
    app.mount("/", FrontendFiles(directory=FRONTEND_DIST, html=True), name="frontend")
else:
    log.warning("Kein gebautes Frontend unter %s. Erst `npm run build` im Ordner frontend/ ausführen.", FRONTEND_DIST)


if __name__ == "__main__":
    uvicorn.run(app, host=HOST, port=PORT)
