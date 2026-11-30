"""Backend-Widgets.

Neues Widget anlegen:
1. Ordner backend/widgets/<name>/ mit einer __init__.py erstellen.
2. Darin `widget = Widget(id="<name>", title="...", router=..., actions=[...])` definieren.
3. Dienst neu starten. Das Widget wird automatisch gefunden, seine API liegt
   unter /api/widgets/<id>/ und seine Aktionen unter /api/actions.

Widgets, die nur etwas anzeigen (z. B. die Uhr), brauchen hier gar nichts,
die leben komplett im Frontend.
"""
