#!/usr/bin/env bash
# System-Update für den ganzen Pi: installiert alle Paket-Updates (apt full-upgrade) und
# startet danach neu, aber nur, wenn ein Update das verlangt (neuer Kernel, neue
# Boot-Dateien, systemd, libc, ...). Sonst läuft der Pi einfach weiter.
#
# Läuft jede Nacht um 4:30 über den systemd-Timer server-update.timer, den install.sh
# einrichtet. Ist das Dashboard-Update von 4 Uhr dann noch nicht fertig, wartet es darauf.
#
# Von Hand:
#   sudo ~/ServerDashboard/deploy/server-update.sh               Update, Neustart falls nötig
#   sudo ~/ServerDashboard/deploy/server-update.sh --no-reboot   Update, nur sagen ob Neustart nötig
#
# Nützlich auf dem Pi:
#   journalctl -u server-update -n 80                  was das letzte nächtliche Update gemacht hat
#   systemctl list-timers server-update                wann es das nächste Mal läuft
#   sudo systemctl disable --now server-update.timer   nächtliches System-Update ausschalten
#
# Docker-Container (Caddy, Immich, ...) laufen nach dem Neustart von selbst wieder an, wenn
# sie mit "restart: always" oder "unless-stopped" gestartet wurden. Ihre Images aktualisiert
# dieses Skript nicht, das bleibt Handarbeit (bei Immich bitte vorher die Release-Notes lesen).
set -euo pipefail

# Alles steckt in main(), damit Bash das Skript komplett eingelesen hat, bevor das
# Dashboard-Update es eventuell durch eine neue Version ersetzt.
main() {
  local allow_reboot=1
  case "${1:-}" in
    "") ;;
    --no-reboot) allow_reboot=0 ;;
    -h|--help)
      sed -n '2,20p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
      return 0
      ;;
    *)
      echo "Unbekannte Option: $1 (erlaubt: --no-reboot)" >&2
      return 2
      ;;
  esac

  if [ "$(id -u)" -ne 0 ]; then
    echo "Bitte mit sudo starten: sudo $0 $*" >&2
    return 1
  fi

  # Keine Rückfragen: Bei geänderten Konfigdateien die eigene Version behalten, needrestart
  # nur auflisten statt Dienste mitten im Update neu zu starten (der Neustart unten erledigt
  # das, wenn es wirklich nötig ist). Wartet bis zu 10 Minuten, falls gerade ein anderes
  # apt läuft (z. B. unattended-upgrades).
  export DEBIAN_FRONTEND=noninteractive
  export NEEDRESTART_MODE=l
  local apt_opts=(
    -y -q
    -o DPkg::Lock::Timeout=600
    -o Dpkg::Options::=--force-confdef
    -o Dpkg::Options::=--force-confold
  )

  echo "==> System-Update startet ($(date '+%d.%m.%Y %H:%M'))"

  # Falls ein früheres Update mittendrin abgebrochen ist (z. B. Stromausfall)
  dpkg --configure -a

  echo "==> Paketlisten holen"
  if ! apt-get "${apt_opts[@]}" update; then
    echo "Paketlisten konnten nicht geladen werden (kein Internet?), kein Update, kein Neustart." >&2
    return 1
  fi

  echo "==> Updates installieren"
  if ! apt-get "${apt_opts[@]}" full-upgrade; then
    echo "Das Update ist fehlgeschlagen. Zur Sicherheit kein Neustart." >&2
    echo "Nachsehen mit: journalctl -u server-update -n 200" >&2
    return 1
  fi

  echo "==> Nicht mehr gebrauchte Pakete und alte Kernel aufräumen"
  apt-get "${apt_opts[@]}" autoremove || echo "Aufräumen hat nicht geklappt, egal." >&2

  # Neustart nötig? Ubuntu legt /var/run/reboot-required an (die Datei daneben sagt, welche
  # Pakete das wollen). Auf dem Raspberry Pi kopiert flash-kernel neue Boot-Dateien
  # (Kernel, Firmware) nach /boot/firmware/new/, `piboot-try --test` meldet das.
  local boot_assets=0 reboot_needed=0
  if command -v piboot-try >/dev/null 2>&1 && piboot-try --test >/dev/null 2>&1; then
    boot_assets=1
    reboot_needed=1
    echo "Neue Boot-Dateien (Kernel/Firmware) warten auf den ersten Start."
  fi
  if [ -f /var/run/reboot-required ]; then
    reboot_needed=1
    echo "Ubuntu verlangt einen Neustart wegen:"
    sed 's/^/  /' /var/run/reboot-required.pkgs 2>/dev/null | sort -u || true
  fi

  if [ "$reboot_needed" = 0 ]; then
    echo "==> Fertig, kein Neustart nötig."
    return 0
  fi
  if [ "$allow_reboot" = 0 ]; then
    echo "==> Fertig. Ein Neustart ist nötig, wurde mit --no-reboot aber ausgelassen."
    if [ "$boot_assets" = 1 ]; then
      echo "    Später neu starten mit: sudo piboot-try --reboot"
    else
      echo "    Später neu starten mit: sudo reboot"
    fi
    return 0
  fi

  echo "==> Starte den Pi jetzt neu."
  if [ "$boot_assets" = 1 ]; then
    # Startet direkt mit den neuen Boot-Dateien. Ein normales `reboot` würde zweimal booten
    # (erst die alten Dateien, dann nochmal zum Ausprobieren der neuen). Klappt der Start mit
    # den neuen nicht, nimmt der Pi automatisch wieder die alten.
    piboot-try --reboot || systemctl reboot
  else
    systemctl reboot
  fi
}

main "$@"
