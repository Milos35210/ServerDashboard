"""Findet alle Widgets unter backend/widgets/ automatisch."""

import importlib
import logging
import pkgutil

import widgets
from core.widget import Widget

log = logging.getLogger(__name__)


def discover_widgets() -> dict[str, Widget]:
    found: dict[str, Widget] = {}
    for info in pkgutil.iter_modules(widgets.__path__):
        if info.name.startswith("_"):
            continue
        module = importlib.import_module(f"widgets.{info.name}")
        widget = getattr(module, "widget", None)
        if not isinstance(widget, Widget):
            log.warning("widgets/%s hat keine Variable `widget = Widget(...)`, wird übersprungen", info.name)
            continue
        if widget.id in found:
            raise RuntimeError(f"Widget-ID '{widget.id}' ist doppelt vergeben")
        found[widget.id] = widget
    return found
