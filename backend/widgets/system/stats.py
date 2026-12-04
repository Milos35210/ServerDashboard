"""Liest die Systemwerte des Rechners, auf dem das Backend läuft (also des Pi)."""

import socket
import time

import psutil

from .models import CpuStats, DiskStats, MemoryStats, SystemStats

# Mountpoints, die niemanden interessieren (Boot-Partition, Snap-Pakete)
_SKIP_PREFIXES = ("/boot", "/snap")
# Bevorzugte Temperatursensoren: Raspberry Pi, Intel, AMD
_PREFERRED_SENSORS = ("cpu_thermal", "coretemp", "k10temp")


def prime() -> None:
    """Startwert für die CPU-Messung.

    psutil.cpu_percent() misst die Auslastung seit dem letzten Aufruf. Ohne
    diesen ersten Aufruf beim Start käme bei der ersten Abfrage 0 % heraus.
    """
    psutil.cpu_percent(interval=None)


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
            percent=psutil.cpu_percent(interval=None),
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
