#!/usr/bin/env bash
# Richtet das Dashboard auf dem Raspberry Pi ein, oder aktualisiert es.
# Einfach nach jedem `git pull` erneut ausführen.
#
#   cd ~/ServerDashboard
#   ./deploy/install.sh
#
# Optional:
#   DASHBOARD_PORT=8080 ./deploy/install.sh       anderer Port
#   DASHBOARD_HOST=127.0.0.1 ./deploy/install.sh  nur lokal (z. B. mit `tailscale serve`)
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_USER="$(id -un)"
HOST="${DASHBOARD_HOST:-0.0.0.0}"
PORT="${DASHBOARD_PORT:-8000}"

step() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m%s\033[0m\n' "$*"; }

step "Dashboard in $APP_DIR (Benutzer: $APP_USER, Port: $PORT)"

# 1. Systempakete --------------------------------------------------------------
if ! dpkg -s python3-venv >/dev/null 2>&1; then
  step "Installiere python3-venv"
  sudo apt-get update
  sudo apt-get install -y python3 python3-venv
fi

# 2. Backend -------------------------------------------------------------------
step "Python-Umgebung und Abhängigkeiten"
python3 -m venv "$APP_DIR/backend/.venv"
"$APP_DIR/backend/.venv/bin/pip" install --quiet --upgrade pip
"$APP_DIR/backend/.venv/bin/pip" install --quiet -r "$APP_DIR/backend/requirements.txt"
mkdir -p "$APP_DIR/data"

# 3. Frontend bauen (Vite braucht Node.js 20.19+ oder 22.12+) -------------------
node_ok() {
  command -v node >/dev/null 2>&1 &&
    node -e 'const [a,b]=process.versions.node.split(".").map(Number);
             process.exit(a>22 || (a===22&&b>=12) || (a===20&&b>=19) ? 0 : 1)'
}

if node_ok; then
  step "Frontend bauen"
  (cd "$APP_DIR/frontend" && npm ci --no-audit --no-fund && npm run build)
elif [ -f "$APP_DIR/frontend/dist/index.html" ]; then
  warn "Node.js fehlt oder ist zu alt, nutze das vorhandene frontend/dist."
else
  warn "Node.js 22 fehlt (oder ist zu alt), das Frontend kann nicht gebaut werden."
  warn "Entweder Node 22 installieren:"
  warn "  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs"
  warn "oder am PC 'npm run build' ausführen und frontend/dist auf den Pi kopieren."
  exit 1
fi

# 4. systemd-Dienst ------------------------------------------------------------
step "systemd-Dienst einrichten"
sed -e "s|__APP_DIR__|$APP_DIR|g" \
    -e "s|__USER__|$APP_USER|g" \
    -e "s|__HOST__|$HOST|g" \
    -e "s|__PORT__|$PORT|g" \
    "$APP_DIR/deploy/dashboard.service" | sudo tee /etc/systemd/system/dashboard.service >/dev/null
sudo systemctl daemon-reload
sudo systemctl enable --quiet dashboard
sudo systemctl restart dashboard

# 5. Kurzer Test ---------------------------------------------------------------
for _ in $(seq 1 20); do
  if curl -fs "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then break; fi
  sleep 1
done

if curl -fs "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then
  step "Fertig! Das Dashboard läuft."
  echo "  Auf dem Pi:      http://localhost:$PORT"
  if command -v tailscale >/dev/null 2>&1 && tailscale ip -4 >/dev/null 2>&1; then
    echo "  Über Tailscale:  http://$(hostname):$PORT  (oder http://$(tailscale ip -4 | head -n1):$PORT)"
  else
    echo "  Tailscale ist noch nicht eingerichtet, siehe README.md."
  fi
else
  warn "Der Dienst antwortet nicht. Logs ansehen mit: journalctl -u dashboard -n 50"
  exit 1
fi
