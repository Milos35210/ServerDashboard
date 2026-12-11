// Gemeinsame Abfragen fürs ganze Dashboard. Mehrere Widgets zeigen dieselben
// Serverwerte (Kennzahlen, Diagramm, Temperatur, Server-Kachel). Statt dass jedes
// selbst fragt, holt ein Abo die Daten einmal und verteilt sie an alle.

import { useSyncExternalStore } from 'react'
import { api } from '../api.js'

function createPoller(path, intervalMs) {
  let state = { data: null, error: null }
  const listeners = new Set()
  let timer = null

  const emit = () => listeners.forEach((l) => l())

  function load() {
    if (document.hidden) return // Tab im Hintergrund: nicht abfragen
    api
      .get(path)
      .then((data) => {
        state = { data, error: null }
        emit()
      })
      .catch((err) => {
        state = { ...state, error: err.message }
        emit()
      })
  }

  function start() {
    load()
    timer = setInterval(load, intervalMs)
    document.addEventListener('visibilitychange', load)
  }

  function stop() {
    clearInterval(timer)
    timer = null
    document.removeEventListener('visibilitychange', load)
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      if (listeners.size === 1) start()
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0) stop()
      }
    },
    getSnapshot: () => state,
  }
}

const statsPoller = createPoller('/widgets/system/stats', 3000)
const historyPoller = createPoller('/widgets/system/history?minutes=60', 10000)
const servicesPoller = createPoller('/services', 30000)

/** Aktuelle Systemwerte des Pi: { data, error }, alle 3 Sekunden frisch */
export function useSystemStats() {
  return useSyncExternalStore(statsPoller.subscribe, statsPoller.getSnapshot)
}

/** Verlauf der letzten Stunde (ein Punkt alle 10 Sekunden): { data, error } */
export function useSystemHistory() {
  return useSyncExternalStore(historyPoller.subscribe, historyPoller.getSnapshot)
}

/** Erreichbarkeit der Dienste aus config/dashboard.json: { data, error } */
export function useServices() {
  return useSyncExternalStore(servicesPoller.subscribe, servicesPoller.getSnapshot)
}

export const number = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })
export const decimal = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Wie `df -h`: 1 GB = 1024³ Bytes */
export function gb(bytes) {
  return `${number.format(bytes / 1024 ** 3)} GB`
}
