"""Kleine SQLite-Hilfe. Eine Datei auf dem Pi reicht für Termine & Co. völlig."""

import sqlite3
from contextlib import contextmanager
from pathlib import Path

from core.config import DATA_DIR

DB_PATH = DATA_DIR / "dashboard.db"


@contextmanager
def connect(path: Path | None = None):
    """Öffnet eine Verbindung, committet am Ende und schließt sie wieder.

    Benutzung:
        with connect() as conn:
            conn.execute("SELECT ...")
    """
    db_path = path or DB_PATH
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()
