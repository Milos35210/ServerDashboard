#!/usr/bin/env bash
# Automatisches Update: schaut auf GitHub nach neuen Commits auf main. Gibt es welche,
# holt es sie und führt deploy/install.sh aus (Abhängigkeiten, Frontend-Build, Neustart).
# Dasselbe, wenn der Code zwar schon da, aber noch nicht eingespielt ist (z. B. nach einem
# `git pull` ohne install.sh). Sonst passiert nichts.
#
# Von Hand sofort aktualisieren:
#   cd ~/ServerDashboard && ./deploy/update.sh
#
# Außerdem läuft es jeden Tag um 4 Uhr über den systemd-Timer dashboard-update.timer,
# den install.sh einrichtet. Nützlich auf dem Pi:
#   journalctl -u dashboard-update -n 50                  was das letzte Auto-Update gemacht hat
#   systemctl list-timers dashboard-update                wann es das nächste Mal läuft
#   sudo systemctl disable --now dashboard-update.timer   Auto-Update ausschalten
set -euo pipefail

# Alles steckt in main(), damit Bash das Skript komplett eingelesen hat, bevor git es
# beim Update eventuell durch eine neue Version ersetzt.
main() {
  local app_dir app_user app_home branch
  app_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
  app_user="$(stat -c %U "$app_dir")"
  app_home="$(getent passwd "$app_user" | cut -d: -f6)"
  branch="${DASHBOARD_BRANCH:-main}"

  # git immer als Besitzer des Repos ausführen, auch wenn der Timer als root startet.
  repo_git() {
    if [ "$(id -u)" -eq 0 ] && [ "$app_user" != root ]; then
      runuser -u "$app_user" -- env HOME="$app_home" git -C "$app_dir" "$@"
    else
      git -C "$app_dir" "$@"
    fi
  }

  local current
  current="$(repo_git symbolic-ref --quiet --short HEAD || true)"
  if [ "$current" != "$branch" ]; then
    echo "Übersprungen: Auf dem Pi ist '${current:-ein einzelner Commit}' ausgecheckt, nicht '$branch'."
    return 0
  fi

  if ! repo_git fetch --quiet origin "$branch"; then
    echo "GitHub ist gerade nicht erreichbar, kein Update." >&2
    return 1
  fi

  local local_rev remote_rev installed_rev
  local_rev="$(repo_git rev-parse HEAD)"
  remote_rev="$(repo_git rev-parse "origin/$branch")"
  # Welcher Commit zuletzt erfolgreich eingespielt wurde (schreibt install.sh). Nur auf den
  # Git-Stand zu schauen reicht nicht: Nach einem `git pull` ohne install.sh, oder wenn der
  # Build abgebrochen ist, ist der Code neu, das Frontend aber noch alt.
  installed_rev="$(cat "$app_dir/.installed-commit" 2>/dev/null || true)"

  if [ "$local_rev" = "$remote_rev" ]; then
    if [ "$installed_rev" = "$local_rev" ]; then
      echo "Schon aktuell (${local_rev:0:7}), nichts zu tun."
      return 0
    fi
    echo "Code ist schon auf ${local_rev:0:7}, aber noch nicht eingespielt. Hole das jetzt nach."
  else
    if ! repo_git merge-base --is-ancestor HEAD "origin/$branch"; then
      echo "Kein Update möglich: Auf dem Pi gibt es Commits, die nicht auf GitHub sind." >&2
      echo "Prüfen mit: cd $app_dir && git status && git log --oneline origin/$branch..HEAD" >&2
      return 1
    fi

    echo "Neue Version ${local_rev:0:7} -> ${remote_rev:0:7}:"
    repo_git log --oneline --no-decorate "HEAD..origin/$branch"

    if ! repo_git merge --ff-only --quiet "origin/$branch"; then
      echo "Kein Update möglich: Lokale Änderungen auf dem Pi sind im Weg." >&2
      echo "Prüfen mit: cd $app_dir && git status" >&2
      return 1
    fi
  fi

  "$app_dir/deploy/install.sh"
  echo "Update auf ${remote_rev:0:7} fertig."
}

main "$@"
