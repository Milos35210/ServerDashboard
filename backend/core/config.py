"""Pfade und Einstellungen des Dashboards.

Alles lässt sich über Umgebungsvariablen überschreiben, damit derselbe Code
am PC (Entwicklung) und auf dem Raspberry Pi (systemd-Dienst) läuft.
"""

import json
import os
from pathlib import Path

# Wurzel des Repos: backend/core/config.py -> zwei Ebenen hoch
BASE_DIR = Path(__file__).resolve().parents[2]

CONFIG_FILE = Path(os.environ.get("DASHBOARD_CONFIG", BASE_DIR / "config" / "dashboard.json"))
DATA_DIR = Path(os.environ.get("DASHBOARD_DATA_DIR", BASE_DIR / "data"))
FRONTEND_DIST = Path(os.environ.get("DASHBOARD_FRONTEND_DIST", BASE_DIR / "frontend" / "dist"))

HOST = os.environ.get("DASHBOARD_HOST", "0.0.0.0")
PORT = int(os.environ.get("DASHBOARD_PORT", "8000"))


def load_dashboard_config() -> dict:
    """Liest config/dashboard.json bei jedem Aufruf neu.

    So reicht nach einer Änderung an der Datei ein Neuladen im Browser,
    ohne den Dienst neu zu starten.
    """
    with CONFIG_FILE.open(encoding="utf-8") as f:
        return json.load(f)


def config_widgets(config: dict) -> list[dict]:
    """Alle Widgets aus der Config, egal ob auf Seiten ("pages") verteilt oder alt als "widgets"."""
    if config.get("pages"):
        return [w for page in config["pages"] for w in page.get("widgets", [])]
    return config.get("widgets", [])
