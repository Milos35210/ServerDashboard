"""Erreichbarkeit der Dienste auf dem Server (Immich, Pi-hole, Caddy, ...).

Die Dienste stehen in config/dashboard.json unter "services":

    {"title": "Immich", "check": "https://foto.milos-server.de"}

Ein Dienst gilt als erreichbar, sobald er überhaupt antwortet (auch mit 401 oder 404).
"""

import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

TIMEOUT_SECONDS = 3
CACHE_SECONDS = 30

_cache: dict[str, tuple[float, bool]] = {}


def check_url(url: str, timeout: float = TIMEOUT_SECONDS) -> bool:
    """True, wenn unter der Adresse ein Server antwortet (Statuscode unter 500)."""
    try:
        request = urllib.request.Request(url, method="GET", headers={"User-Agent": "home-dashboard"})
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status < 500
    except urllib.error.HTTPError as e:
        return e.code < 500
    except (urllib.error.URLError, OSError, ValueError):
        return False


def _cached_check(url: str) -> bool:
    now = time.monotonic()
    hit = _cache.get(url)
    if hit and now - hit[0] < CACHE_SECONDS:
        return hit[1]
    ok = check_url(url)
    _cache[url] = (now, ok)
    return ok


def service_status(services: list[dict]) -> list[dict]:
    """Die Dienste aus der Config, jeweils mit "up": true/false."""
    valid = [s for s in services if isinstance(s, dict) and s.get("check")]
    if not valid:
        return []
    with ThreadPoolExecutor(max_workers=min(8, len(valid))) as pool:
        results = list(pool.map(lambda s: _cached_check(s["check"]), valid))
    return [{"title": s.get("title") or s["check"], "up": up} for s, up in zip(valid, results)]
