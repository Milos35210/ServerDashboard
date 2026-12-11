#!/usr/bin/env bash
# Richtet das Dashboard auf dem Raspberry Pi ein, oder aktualisiert es.
# Neue Commits von GitHub holen und einspielen geht mit ./deploy/update.sh, das dieses
# Skript danach selbst aufruft (auch automatisch jeden Tag um 4 Uhr).
#
#   cd ~/ServerDashboard
#   ./deploy/install.sh
#
# Optional:
#   DASHBOARD_PORT=8080 ./deploy/install.sh       anderer Port
#   DASHBOARD_HOST=127.0.0.1 ./deploy/install.sh  nur lokal (z. B. mit `tailscale serve`)
# Einmal gesetzt, bleiben Port und Host bei späteren Läufen erhalten.
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SYSTEMD_DIR=/etc/systemd/system

# Das Dashboard läuft unter dem Benutzer, dem das Repo gehört. So stimmt das auch, wenn
# dieses Skript als root läuft (z. B. vom automatischen Update).
APP_USER="$(stat -c %U "$APP_DIR")"
APP_HOME="$(getent passwd "$APP_USER" | cut -d: -f6)"

if [ "$(id -u)" -eq 0 ]; then
  as_root() { "$@"; }
  as_user() { runuser -u "$APP_USER" -- env HOME="$APP_HOME" USER="$APP_USER" LOGNAME="$APP_USER" "$@"; }
else
  as_root() { sudo "$@"; }
  as_user() { "$@"; }
fi

# Port und Host: Umgebungsvariable, sonst der Wert aus dem bereits installierten Dienst,
# sonst der Standard.
installed_value() {
  [ -f "$SYSTEMD_DIR/dashboard.service" ] || return 0
  sed -n "s/^Environment=$1=//p" "$SYSTEMD_DIR/dashboard.service" | head -n1
}
HOST="${DASHBOARD_HOST:-$(installed_value DASHBOARD_HOST)}"
HOST="${HOST:-0.0.0.0}"
PORT="${DASHBOARD_PORT:-$(installed_value DASHBOARD_PORT)}"
PORT="${PORT:-8000}"

if [ -t 1 ]; then
  step() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
  warn() { printf '\033[1;33m%s\033[0m\n' "$*"; }
else
  step() { printf '==> %s\n' "$*"; }
  warn() { printf '%s\n' "$*"; }
fi

step "Dashboard in $APP_DIR (Benutzer: $APP_USER, Port: $PORT)"

# 1. Systempakete --------------------------------------------------------------
if ! dpkg -s python3-venv >/dev/null 2>&1; then
  step "Installiere python3-venv"
  as_root apt-get update
  as_root apt-get install -y python3 python3-venv
fi

# 2. Backend -------------------------------------------------------------------
step "Python-Umgebung und Abhängigkeiten"
as_user python3 -m venv "$APP_DIR/backend/.venv"
as_user "$APP_DIR/backend/.venv/bin/pip" install --quiet --upgrade pip
as_user "$APP_DIR/backend/.venv/bin/pip" install --quiet -r "$APP_DIR/backend/requirements.txt"
as_user mkdir -p "$APP_DIR/data"

# 3. Frontend bauen (Vite braucht Node.js 20.19+ oder 22.12+) -------------------
node_ok() {
  command -v node >/dev/null 2>&1 &&
    node -e 'const [a,b]=process.versions.node.split(".").map(Number);
             process.exit(a>22 || (a===22&&b>=12) || (a===20&&b>=19) ? 0 : 1)'
}

frontend_built=0
if node_ok; then
  step "Frontend bauen"
  (cd "$APP_DIR/frontend" && as_user npm ci --no-audit --no-fund && as_user npm run build)
  frontend_built=1
elif [ -f "$APP_DIR/frontend/dist/index.html" ]; then
  warn "Node.js fehlt oder ist zu alt, nutze das vorhandene frontend/dist."
  warn "Neue Widgets fehlen darin, bis das Frontend neu gebaut ist (Node 22 installieren)."
else
  warn "Node.js 22 fehlt (oder ist zu alt), das Frontend kann nicht gebaut werden."
  warn "Entweder Node 22 installieren:"
  warn "  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs"
  warn "oder am PC 'npm run build' ausführen und frontend/dist auf den Pi kopieren."
  exit 1
fi

# 4. systemd-Dienst und Timer für automatische Updates (Dashboard + System) -----
step "systemd-Dienst einrichten"
render_unit() {
  sed -e "s|__APP_DIR__|$APP_DIR|g" \
      -e "s|__USER__|$APP_USER|g" \
      -e "s|__HOST__|$HOST|g" \
      -e "s|__PORT__|$PORT|g" \
      "$APP_DIR/deploy/$1" | as_root tee "$SYSTEMD_DIR/$1" >/dev/null
}
# Die Timer nur beim allerersten Mal einschalten. Wer einen abgeschaltet hat, bekommt
# ihn durch einen späteren Lauf nicht ungefragt zurück.
first_update_timer=0
[ -f "$SYSTEMD_DIR/dashboard-update.timer" ] || first_update_timer=1
first_server_timer=0
[ -f "$SYSTEMD_DIR/server-update.timer" ] || first_server_timer=1

render_unit dashboard.service
render_unit dashboard-update.service
render_unit dashboard-update.timer
render_unit server-update.service
render_unit server-update.timer
as_root systemctl daemon-reload
as_root systemctl enable --quiet dashboard
as_root systemctl restart dashboard
enable_timer() {
  if [ "$2" = 1 ]; then
    as_root systemctl enable --now --quiet "$1"
  else
    as_root systemctl try-restart "$1"
  fi
}
enable_timer dashboard-update.timer "$first_update_timer"
enable_timer server-update.timer "$first_server_timer"

# 5. Kurzer Test ---------------------------------------------------------------
for _ in $(seq 1 20); do
  if curl -fs "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then break; fi
  sleep 1
done

if curl -fs "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then
  # Merken, welcher Commit jetzt wirklich eingespielt ist. update.sh vergleicht damit und
  # holt den Build nach, falls der Code schon gepullt, aber nie installiert wurde.
  if [ "$frontend_built" = 1 ]; then
    rev="$(as_user git -C "$APP_DIR" rev-parse HEAD 2>/dev/null || true)"
    if [ -n "$rev" ]; then
      printf '%s\n' "$rev" | as_user tee "$APP_DIR/.installed-commit" >/dev/null || true
    fi
  fi
  step "Fertig! Das Dashboard läuft."
  echo "  Auf dem Pi:      http://localhost:$PORT"
  if command -v tailscale >/dev/null 2>&1 && tailscale ip -4 >/dev/null 2>&1; then
    echo "  Über Tailscale:  http://$(hostname):$PORT  (oder http://$(tailscale ip -4 | head -n1):$PORT)"
  else
    echo "  Tailscale ist noch nicht eingerichtet, siehe README.md."
  fi
  if systemctl is-enabled --quiet dashboard-update.timer 2>/dev/null; then
    echo "  Auto-Update:     an (täglich um 4 Uhr, sofort: ./deploy/update.sh)"
  else
    echo "  Auto-Update:     aus (einschalten: sudo systemctl enable --now dashboard-update.timer)"
  fi
  if systemctl is-enabled --quiet server-update.timer 2>/dev/null; then
    echo "  System-Update:   an (täglich um 4:30, Neustart nur wenn nötig)"
  else
    echo "  System-Update:   aus (einschalten: sudo systemctl enable --now server-update.timer)"
  fi
else
  warn "Der Dienst antwortet nicht. Logs ansehen mit: journalctl -u dashboard -n 50"
  exit 1
fi
