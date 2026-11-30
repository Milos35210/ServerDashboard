#!/usr/bin/env bash
# Optional: zeigt das Dashboard im Vollbild auf einem Bildschirm am Pi.
#
# Einmalig einrichten (Raspberry Pi OS mit Desktop):
#   mkdir -p ~/.config/labwc
#   echo "$HOME/ServerDashboard/deploy/kiosk.sh &" >> ~/.config/labwc/autostart
# Danach neu starten. Beenden im Vollbild: Alt+F4.
URL="${1:-http://localhost:8000}"

# Warten, bis das Backend nach dem Booten antwortet
for _ in $(seq 1 60); do
  curl -fs "$URL/api/health" >/dev/null 2>&1 && break
  sleep 1
done

BROWSER="$(command -v chromium || command -v chromium-browser)"
exec "$BROWSER" --kiosk --noerrdialogs --disable-infobars --no-first-run \
  --disable-session-crashed-bubble --password-store=basic "$URL"
