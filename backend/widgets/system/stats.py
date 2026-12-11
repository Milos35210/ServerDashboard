"""Liest die Systemwerte des Rechners, auf dem das Backend läuft (also des Pi).

Ein kleiner Hintergrund-Thread misst alle 2 Sekunden die CPU und legt alle
10 Sekunden einen Punkt im Verlauf ab (eine Stunde lang, nur im Speicher).
So ist das Diagramm sofort gefüllt, wenn jemand das Dashboard öffnet.
"""

import socket
import threading
import time
from collections import deque
from statistics import mean

import psutil

from .models import CpuStats, DiskStats, HistoryPoint, MemoryStats, SystemHistory, SystemStats

SAMPLE_SECONDS = 2
HISTORY_EVERY = 5  # alle 5 Messungen (= 10 s) ein Punkt im Verlauf
HISTORY_POINTS = 360  # 360 x 10 s = 1 Stunde

# Mountpoints, die niemanden interessieren (Boot-Partition, Snap-Pakete)
_SKIP_PREFIXES = ("/boot", "/snap")
# Bevorzugte Temperatursensoren: Raspberry Pi, Intel, AMD
_PREFERRED_SENSORS = ("cpu_thermal", "coretemp", "k10temp")


class _Sampler:
    """Misst die CPU regelmäßig und merkt sich den Verlauf.

    psutil.cpu_percent() misst die Auslastung seit dem letzten Aufruf. Deshalb
    ruft nur dieser Thread es auf, die API liest den zuletzt gemessenen Wert.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._thread: threading.Thread | None = None
        self._pending: list[float] = []
        self.cpu: float | None = None
        self.history: deque[HistoryPoint] = deque(maxlen=HISTORY_POINTS)

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        psutil.cpu_percent(interval=None)  # Startwert, sonst ist die erste Messung 0 %
        self._thread = threading.Thread(target=self._run, name="system-sampler", daemon=True)
        self._thread.start()

    def _run(self) -> None:
        while True:
            time.sleep(SAMPLE_SECONDS)
            try:
                self.sample()
            except Exception:  # noqa: BLE001 - der Thread darf nie sterben
                pass

    def sample(self) -> None:
        cpu = psutil.cpu_percent(interval=None)
        with self._lock:
            self.cpu = cpu
            self._pending.append(cpu)
            if len(self._pending) < HISTORY_EVERY:
                return
            avg = round(mean(self._pending), 1)
            self._pending.clear()
        point = HistoryPoint(
            t=int(time.time()),
            cpu=avg,
            memory=psutil.virtual_memory().percent,
            temperature=_cpu_temperature(),
        )
        with self._lock:
            self.history.append(point)

    def points(self, minutes: int) -> list[HistoryPoint]:
        since = time.time() - minutes * 60
        with self._lock:
            return [p for p in self.history if p.t >= since]


sampler = _Sampler()


def prime() -> None:
    """Startet beim Hochfahren des Dashboards die regelmäßige Messung."""
    sampler.start()


def read_history(minutes: int = 60) -> SystemHistory:
    return SystemHistory(interval_seconds=SAMPLE_SECONDS * HISTORY_EVERY, points=sampler.points(minutes))


def _cpu_temperature() -> float | None:
    read = getattr(psutil, "sensors_temperatures", None)  # gibt es nicht auf jedem System
    if read is None:
        return None
    try:
        sensors = read()
    except OSError:
        return None
    for name in (*_PREFERRED_SENSORS, *sensors):
        entries = sensors.get(name)
        if entries:
            return round(entries[0].current, 1)
    return None


def _disks() -> list[DiskStats]:
    """Echte, beschreibbare Laufwerke: SD-Karte und z. B. angesteckte USB-Platten."""
    disks: list[DiskStats] = []
    seen_devices: set[str] = set()
    for part in psutil.disk_partitions(all=False):
        if part.device in seen_devices or "ro" in part.opts.split(","):
            continue
        if part.mountpoint.startswith(_SKIP_PREFIXES):
            continue
        try:
            usage = psutil.disk_usage(part.mountpoint)
        except OSError:
            continue  # z. B. Platte gerade abgezogen
        seen_devices.add(part.device)
        disks.append(
            DiskStats(
                mountpoint=part.mountpoint,
                device=part.device,
                total=usage.total,
                used=usage.used,
                free=usage.free,
                percent=usage.percent,
            )
        )
    # Systemlaufwerk "/" immer zuerst
    disks.sort(key=lambda d: (d.mountpoint != "/", d.mountpoint))
    return disks


def read_stats() -> SystemStats:
    mem = psutil.virtual_memory()
    return SystemStats(
        hostname=socket.gethostname(),
        uptime_seconds=int(time.time() - psutil.boot_time()),
        cpu=CpuStats(
            percent=sampler.cpu if sampler.cpu is not None else psutil.cpu_percent(interval=None),
            cores=psutil.cpu_count() or 1,
            load=[round(x, 2) for x in psutil.getloadavg()],
            temperature=_cpu_temperature(),
        ),
        memory=MemoryStats(
            total=mem.total,
            used=mem.total - mem.available,
            available=mem.available,
            percent=mem.percent,
        ),
        disks=_disks(),
    )
