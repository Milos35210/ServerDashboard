# Home Server & Kalender Dashboard

Ein zentrales Dashboard für den Raspberry Pi: Uhr, Kalender, Systemwerte des Pi, der
KI-Assistent JARVIS und später Docker- und Pi-hole-Übersicht. Es läuft als Web-App direkt auf dem Pi und ist von jedem
Gerät in deinem Tailscale-Netz (PC, Handy, Tablet) im Browser erreichbar.

## Aufbau

```
ServerDashboard/
├── backend/                 FastAPI (Python)
│   ├── main.py              Start: lädt Widgets, API, liefert das Frontend aus
│   ├── core/                Konfiguration, SQLite, Widget-Schnittstelle
│   ├── widgets/             Backend-Teil der Widgets (calendar/, system/)
│   ├── ai/                  KI-Assistent: Gemini-Anbindung, Werkzeuge aus Widget-Aktionen
│   └── tests/
├── frontend/                React + Vite
│   └── src/
│       ├── components/      Seitenleiste, Dashboard-Raster, Widget-Rahmen, Diagramme, jarvis/
│       ├── lib/             Gemeinsame Abfragen (Serverwerte, Dienste)
│       └── widgets/         Clock/, Calendar/, Kpis/, CpuHistory/, Temperature/, System/
├── config/dashboard.json    Welche Widgets wo angezeigt werden
├── deploy/                  install.sh, systemd-Dienst, Kiosk-Modus
└── data/                    SQLite-Datenbank (wird automatisch angelegt, nicht im Git)
```

Auf dem Pi läuft **ein** Dienst: Das Backend beantwortet `/api/...` und liefert gleichzeitig
das fertig gebaute Frontend aus `frontend/dist` aus. Es braucht also kein Electron und keinen
extra Webserver.

**Tech Stack:** Python 3.11+, FastAPI, SQLite · React 19, Vite · systemd · Tailscale

## Am PC entwickeln

Zwei Terminals:

```bash
# 1) Backend
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
.venv/bin/python main.py            # läuft auf http://localhost:8000

# 2) Frontend mit Live-Reload
cd frontend
npm install
npm run dev                         # http://localhost:5173, /api wird ans Backend weitergeleitet
```

Tests: `cd backend && .venv/bin/python -m pytest` · Lint: `cd frontend && npm run lint`

## Auf dem Raspberry Pi installieren

Voraussetzung: Raspberry Pi OS (Bookworm oder neuer), Git, und für den Frontend-Build
Node.js 20.19+ bzw. 22.12+. Bei Raspberry Pi OS Bookworm ist das mitgelieferte Node zu alt,
dann Node 22 installieren:

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
```

Dann:

```bash
git clone https://github.com/Milos35210/ServerDashboard.git ~/ServerDashboard
cd ~/ServerDashboard
./deploy/install.sh
```

Das Skript legt die Python-Umgebung an, baut das Frontend, richtet den systemd-Dienst
`dashboard` ein und startet ihn. Er startet beim Booten und nach Abstürzen automatisch.

### Updates

Neue Commits auf `main` landen so auf dem Pi:

```bash
cd ~/ServerDashboard
./deploy/update.sh                  # holt Neues von GitHub, baut und startet neu
```

Ist nichts Neues da, passiert nichts. Ein `git pull` allein reicht nicht: Die Widget-Liste
liest das Backend sofort neu, das Frontend wird aber erst durch `install.sh` gebaut. Wurde der
Code schon gepullt, aber nie eingespielt (oder ist der Build abgebrochen), merkt `update.sh`
das und holt den Build nach. Dasselbe läuft außerdem **jeden Tag um 4 Uhr**
automatisch über den systemd-Timer `dashboard-update.timer`, den `install.sh` einrichtet.
War der Pi um 4 Uhr aus, holt er es nach dem Einschalten nach.

```bash
journalctl -u dashboard-update -n 50                  # was das letzte Auto-Update gemacht hat
systemctl list-timers dashboard-update                # wann es das nächste Mal läuft
sudo systemctl disable --now dashboard-update.timer   # Auto-Update aus (enable --now = wieder an)
```

Bitte auf dem Pi nichts im Repo ändern oder committen, sonst bricht das Update ab und sagt
warum. Port und Host aus dem ersten `install.sh`-Lauf bleiben bei Updates erhalten.

### System-Update mit Neustart

Um **4:30** kommt das ganze System dran: `deploy/server-update.sh` installiert alle
Paket-Updates (`apt full-upgrade`, ohne Rückfragen) und startet den Pi danach neu, aber
**nur wenn nötig**, also wenn Ubuntu `/var/run/reboot-required` anlegt (neuer Kernel,
systemd, libc, ...) oder `piboot-try --test` neue Boot-Dateien meldet. Dann startet es mit
`piboot-try --reboot` direkt in die neuen Dateien, ohne doppelten Boot. Läuft das
Dashboard-Update von 4 Uhr da noch, wartet es darauf. Schlägt das Update fehl, gibt es
keinen Neustart. War der Pi um 4:30 aus, wird nichts nachgeholt, damit er nie tagsüber
überraschend neu startet. `install.sh` richtet den Timer `server-update.timer` ein.

```bash
sudo ./deploy/server-update.sh --no-reboot          # sofort updaten, nur sagen ob Neustart nötig
sudo ./deploy/server-update.sh                      # sofort updaten und ggf. neu starten
journalctl -u server-update -n 80                   # was das letzte nächtliche Update gemacht hat
systemctl list-timers dashboard-update server-update
sudo systemctl disable --now server-update.timer    # System-Update aus (enable --now = wieder an)
```

Die Uhrzeiten gelten in der Zeitzone des Pi. Ubuntu-Images stehen oft auf UTC, prüfen mit
`timedatectl`, umstellen mit `sudo timedatectl set-timezone Europe/Berlin`. Docker-Container
wie Caddy oder Immich starten nach dem Neustart von selbst, wenn sie eine Restart-Policy
haben (`restart: always` / `unless-stopped`). Ihre Images aktualisiert das Skript nicht.

Nützliche Befehle:

```bash
sudo systemctl status dashboard     # läuft er?
journalctl -u dashboard -f          # Logs live ansehen
sudo systemctl restart dashboard    # neu starten
```

## Zugriff von unterwegs: Tailscale

1. **Auf dem Pi** Tailscale installieren und anmelden. `--ssh` schaltet Tailscale SSH ein:
   ```bash
   curl -fsSL https://tailscale.com/install.sh | sh
   sudo tailscale up --ssh
   ```
2. **Auf PC und Handy** die Tailscale-App installieren und mit demselben Konto anmelden.
3. **Dashboard öffnen:** `http://<pi-name>:8000` (z. B. `http://raspberrypi:8000`).
   Der Name funktioniert dank MagicDNS. Alternativ die Tailscale-IP aus `tailscale ip -4`.
4. **SSH:** `ssh <benutzer>@<pi-name>`. Läuft über Tailscale, Port 22 muss nirgends
   freigegeben werden.

Optional HTTPS mit echtem Zertifikat (in der Tailscale-Admin-Konsole unter DNS „HTTPS
Certificates“ aktivieren):

```bash
DASHBOARD_HOST=127.0.0.1 ./deploy/install.sh   # Dashboard nur noch lokal auf dem Pi
sudo tailscale serve --bg --https=8443 8000    # -> https://<pi-name>.<tailnet>.ts.net:8443
sudo tailscale serve status                    # zeigt alles, was der Pi gerade freigibt
```

Port 8443 statt dem Standard-Port 443, weil dort oft schon etwas anderes läuft (z. B. Immich).
Ein `tailscale serve --bg 8000` ohne `--https=...` würde das ersetzen. Abschalten nur des
Dashboards: `sudo tailscale serve --https=8443 off` (nie `tailscale serve reset`, das löscht alles).

**Sicherheit:** Das Dashboard hat (noch) kein Login. Deshalb **kein** Portforwarding am Router
und **kein** `tailscale funnel`, sonst wäre es öffentlich im Internet. Im eigenen Tailnet
sehen es nur deine Geräte.

## Bildschirm am Pi (optional, Kiosk-Modus)

Wenn ein Monitor am Pi hängt, zeigt Chromium das Dashboard nach dem Booten im Vollbild:

```bash
mkdir -p ~/.config/labwc
echo "$HOME/ServerDashboard/deploy/kiosk.sh &" >> ~/.config/labwc/autostart
sudo reboot
```

## Layout anpassen

`config/dashboard.json` legt fest, welche Seiten es gibt und welche Widgets wo stehen.
Jede Seite unter `pages` bekommt einen Reiter in der Seitenleiste, die erste ist die
Startseite. Die Adresse zeigt die Seite (`#/kalender`, `#/server`), Zurück-Knopf und
Lesezeichen funktionieren also.

```json
"pages": [
  { "id": "uebersicht", "title": "Übersicht", "icon": "grid", "widgets": [ ... ] },
  { "id": "kalender", "title": "Kalender", "icon": "calendar", "fill": true, "jarvis": true,
    "widgets": [ ... ] }
]
```

- `fill`: Das (eine) Widget der Seite füllt die ganze Fensterhöhe, gut für den Kalender.
- `jarvis`: Der JARVIS-Knopf steht auf dieser Seite zusätzlich oben rechts.
- Alte Configs mit nur `"widgets": [...]` statt `pages` gehen weiter, das ist dann eine
  einzige Seite „Übersicht“.

Pro Seite hat das Raster 12 Spalten, eine Zeile ist 56 px hoch. `x`/`y` sind Spalte/Zeile
(ab 1), `w`/`h` Breite/Höhe in Feldern. Lässt du `y` weg, rutscht das Widget automatisch in
die nächste freie Zeile. Widget-IDs müssen über alle Seiten eindeutig sein.
Änderungen gelten nach einem Neuladen im Browser, ohne Neustart.

```json
{ "id": "clock", "type": "clock", "x": 1, "y": 1, "w": 4, "h": 3,
  "settings": { "showSeconds": true, "showDate": true } }
```

Auf schmalen Bildschirmen (Handy) stehen die Widgets automatisch untereinander, in der
Reihenfolge aus der Datei.

Mit `"collapsible": true` wird ein Widget aufklappbar: Zugeklappt ist es nur eine Leiste
(eine Rasterzeile), ein Klick auf die Kopfzeile klappt es auf die volle Höhe `h` auf.
Der Browser merkt sich, ob es offen ist.

Mit `"frame": false` zeichnet ein Widget keine eigene Kachel und keine Überschrift. Das nutzt
die Kennzahlen-Leiste oben, die selbst vier Kacheln mitbringt. `"header": false` behält die
Kachel und lässt nur die Überschrift weg. `"title"` überschreibt die Überschrift eines Widgets.

### Seitenleiste, Begrüßung und Dienste

Ganz oben in `config/dashboard.json` stehen:

```json
"title": "Milos-Server",
"name": "Milos",
"links": [
  { "title": "Fotos (Immich)", "url": "https://foto.milos-server.de", "icon": "photo" }
],
"services": [
  { "title": "Immich", "check": "https://foto.milos-server.de" }
]
```

- `title` steht oben in der Seitenleiste und im Browser-Tab, `name` in der Begrüßung.
- `links` sind die Sprünge zu anderen Diensten in der Seitenleiste. Icons: `photo`, `shield`,
  `server`, `calendar`, `grid`, `link`.
- `services` prüft das Backend alle 30 Sekunden: Antwortet die Adresse unter `check`,
  steht in der Seitenleiste „läuft“, sonst „nicht erreichbar“ (und das steht dann auch
  oben unter der Begrüßung).

## Server-Werte

Mehrere Widgets zeigen die Werte des Pi, auf dem das Backend läuft. Sie holen die Daten
gemeinsam (alle 3 Sekunden, nicht wenn der Tab im Hintergrund ist):

| Widget (`type`) | Zeigt |
|---|---|
| `system-kpis` | Leiste mit CPU, RAM, Temperatur, Speicher und kleinen Verlaufslinien (10 Min.), `settings.link` macht die Kacheln zu Links (z. B. `#/server`) |
| `cpu-history` | CPU-Auslastung jetzt und als Kurve, `settings.minutes` (höchstens 60) |
| `temperature` | CPU-Temperatur als Ring, `settings.warnAt` (Standard 75 °C) |
| `system` | Hostname, Laufzeit, Last, RAM und alle Laufwerke im Detail. `settings.cpu: false` lässt CPU und Temperatur weg, wenn die schon auf der Seite stehen |

Damit nichts doppelt steht: Die Übersicht zeigt nur die Kennzahlen-Leiste, die Server-Seite
Verlauf, Temperatur-Ring und `system` ohne CPU.

Das Backend misst die CPU alle 2 Sekunden und legt alle 10 Sekunden einen Punkt im Verlauf ab,
eine Stunde lang und nur im Arbeitsspeicher. Nach einem Neustart des Dienstes füllt sich die
Kurve also erst wieder. Ab 90 % wird ein Balken rot, ab 75 °C die Temperatur.

Die Rohdaten gibt es unter `/api/widgets/system/stats` und `/api/widgets/system/history`,
für die KI als Aktionen `system/get_stats` und `system/get_history`.

### Kalender

Ohne `settings` zeigt der Kalender die Monatsansicht, dort trägst du Termine ein und löschst
sie (auf der Seite „Kalender“). Mit `"settings": { "view": "agenda" }` zeigt er nur die
nächsten Termine (`"limit"`, Standard 5), mit `"link": "#/kalender"` führt ein Klick auf
einen Termin zur Kalender-Seite.

## Neues Widget bauen

Ein Widget besteht aus einem Frontend-Teil und, wenn es Daten braucht, einem Backend-Teil.

**Frontend:** Ordner `frontend/src/widgets/MeinWidget/` mit

```js
// index.js
import MeinWidget from './MeinWidget.jsx'
export default { type: 'mein-widget', title: 'Mein Widget', component: MeinWidget }
```

Die Komponente bekommt `settings` (aus der Konfig) als Prop. Daten holt sie mit
`api.get('/widgets/mein-widget/...')` aus `src/api.js`.

**Backend (optional):** Ordner `backend/widgets/mein_widget/` mit einer `__init__.py`:

```python
from fastapi import APIRouter
from core.widget import Action, Widget

router = APIRouter()

@router.get("/status")
def status():
    return {"ok": True}

widget = Widget(id="mein-widget", title="Mein Widget", router=router, actions=[...])
```

Die Endpunkte liegen dann unter `/api/widgets/mein-widget/...`. Zum Schluss in
`config/dashboard.json` eintragen. Beide Teile werden automatisch gefunden.

## Aktionen

Jedes Widget kann **Aktionen** anbieten, also Funktionen mit beschriebenen Parametern
(z. B. `calendar/create_event`). Sie sind einheitlich erreichbar:

```bash
curl http://raspberrypi:8000/api/actions                       # alle Aktionen + Parameter
curl -X POST http://raspberrypi:8000/api/actions/calendar/create_event \
     -H 'Content-Type: application/json' \
     -d '{"title": "Zahnarzt", "start": "2026-12-03T10:00"}'
```

Genau diese Beschreibungen bekommt JARVIS als Werkzeuge (siehe unten). Ein neues Widget mit
Aktionen kann JARVIS also sofort bedienen, ohne dass man an der KI etwas ändert.

Die komplette API-Dokumentation gibt es unter `http://<pi-name>:8000/docs`.

## KI-Assistent JARVIS

Links in der Seitenleiste sitzt der Knopf **„Frag JARVIS“** (oder `Strg+K`, auf der
Kalender-Seite zusätzlich oben rechts). Er öffnet eine
Vollbild-Ansicht mit neuronaler Kugel. Man spricht oder tippt, z. B.:

- „Trag morgen um 15 Uhr Friseur ein“
- „Was steht diese Woche an?“ · „Verschieb den Zahnarzt auf Freitag 10 Uhr“
- „Wie warm ist der Pi gerade?“ · „Wie war die CPU in der letzten Stunde?“

Dahinter steckt Gemini (Google). Die Sprachaufnahme geht als Audio ans Backend und von dort
an Gemini, das versteht sie direkt. Das klappt so in jedem Browser, auch in Firefox. Die
Antwort wird angezeigt und vom Browser vorgelesen (abschaltbar über den Lautsprecher-Knopf).

### Einrichten

1. Auf [aistudio.google.com/apikey](https://aistudio.google.com/apikey) einen API-Schlüssel
   anlegen („Create API key“). Der kostenlose Tarif reicht für den Anfang.
2. Auf dem Pi im Projektordner eine Datei `.env` anlegen (wandert nicht ins Git, Vorlage:
   `.env.example`):

   ```bash
   cd ~/ServerDashboard
   cp .env.example .env
   nano .env            # GEMINI_API_KEY=... eintragen
   chmod 600 .env
   sudo systemctl restart dashboard
   ```

3. Fertig. Ohne Schlüssel zeigt JARVIS einen Hinweis statt zu antworten.

Optional in der `.env`: `GEMINI_MODEL=gemini-3.5-flash` für ein schlaueres (etwas
langsameres) Modell. Standard ist `gemini-3.1-flash-lite`.

**Mikrofon:** Browser geben das Mikrofon nur auf https-Seiten frei, also über
`https://dashboard.<deine-domain>` (Caddy), nicht über `http://<pi-name>:8000`. Tippen geht
überall.

**Kosten:** Im kostenlosen Tarif nichts, dafür gibt es ein Limit an Anfragen pro Minute und
Tag. Im kostenlosen Tarif darf Google die Anfragen zur Verbesserung seiner Modelle nutzen.
Wer das nicht will, schaltet das Projekt in AI Studio auf den bezahlten Tarif um, am Code
ändert sich dabei nichts.

In `config/dashboard.json` lassen sich Name und Farbe ändern (`theme`: `blue` oder `gold`):

```json
"assistant": { "name": "JARVIS", "theme": "blue" }
```

Endpunkte: `GET /api/ai/status` (eingerichtet?) und `POST /api/ai/ask` mit
`{"text": "..."}` oder `{"audio": "<base64>", "mime_type": "audio/webm"}`, optional
`"history"` mit dem bisherigen Gespräch.

## Ideen für weitere Widgets

- **Netzwerk:** Tailscale-Geräte und Verbindungen
- **Container:** laufende Docker-Services (ähnlich Portainer)
- **DNS & Ad-Blocking:** Statistiken aus Pi-hole
- **Kalender-Sync:** Google- oder iCloud-Kalender per ICS/CalDAV
