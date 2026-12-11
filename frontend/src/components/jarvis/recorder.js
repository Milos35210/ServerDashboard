// Sprachaufnahme im Browser: nimmt auf, misst die Lautstärke (für die Kugel) und
// hört von selbst auf, wenn nach dem Sprechen eine kurze Pause kommt.
//
// Mikrofon gibt es nur über https (z. B. https://dashboard.milos-server.de) oder localhost.

const PREFERRED_TYPES = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/webm', 'audio/ogg', 'audio/mp4']

export function micAvailable() {
  return Boolean(window.isSecureContext && navigator.mediaDevices?.getUserMedia && window.MediaRecorder)
}

/**
 * Startet eine Aufnahme. Rückgabe: { stop(), cancel() } sofort, das Ergebnis kommt über onDone.
 *
 * onLevel(0..1)            Lautstärke, etwa 60-mal pro Sekunde
 * onDone({ blob, mimeType, spoke })  spoke = ob überhaupt jemand gesprochen hat
 * onError(message)
 */
export async function startRecording({ onLevel, onDone, onError, silenceMs = 1400, maxMs = 20000, waitMs = 8000 }) {
  let stream
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    })
  } catch (err) {
    onError(
      err?.name === 'NotAllowedError'
        ? 'Kein Zugriff aufs Mikrofon. Im Browser erlauben (Schloss-Symbol in der Adresszeile).'
        : 'Mikrofon lässt sich nicht starten.',
    )
    return null
  }

  const mimeType = PREFERRED_TYPES.find((t) => MediaRecorder.isTypeSupported?.(t)) || ''
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
  const chunks = []
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data)

  const audioCtx = new (window.AudioContext || window.webkitAudioContext)()
  const source = audioCtx.createMediaStreamSource(stream)
  const analyser = audioCtx.createAnalyser()
  analyser.fftSize = 1024
  source.connect(analyser)
  const buf = new Float32Array(analyser.fftSize)

  const started = performance.now()
  let spoke = false
  let lastLoud = started
  let raf = 0
  let cancelled = false
  let noise = 0.01 // Grundrauschen, passt sich in der ersten halben Sekunde an

  function cleanup() {
    cancelAnimationFrame(raf)
    stream.getTracks().forEach((t) => t.stop())
    audioCtx.close().catch(() => {})
  }

  recorder.onstop = () => {
    cleanup()
    if (cancelled) return
    onDone({
      blob: new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' }),
      mimeType: recorder.mimeType || mimeType,
      spoke,
    })
  }

  function tick(now) {
    analyser.getFloatTimeDomainData(buf)
    let sum = 0
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
    const rms = Math.sqrt(sum / buf.length)
    if (now - started < 500) noise = Math.max(noise, rms * 1.2)
    const threshold = Math.max(0.015, noise * 2.5)
    if (rms > threshold) {
      spoke = true
      lastLoud = now
    }
    onLevel(Math.min(1, rms * 9))

    const elapsed = now - started
    const quietFor = now - lastLoud
    if ((spoke && quietFor > silenceMs) || elapsed > maxMs || (!spoke && elapsed > waitMs)) {
      if (recorder.state === 'recording') recorder.stop()
      return
    }
    raf = requestAnimationFrame(tick)
  }

  recorder.start()
  raf = requestAnimationFrame(tick)

  return {
    stop() {
      if (recorder.state === 'recording') recorder.stop()
    },
    cancel() {
      cancelled = true
      if (recorder.state === 'recording') recorder.stop()
      else cleanup()
    },
  }
}

export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

// --- Vorlesen ---

export function canSpeak() {
  return 'speechSynthesis' in window
}

function germanVoice() {
  const voices = window.speechSynthesis.getVoices()
  return (
    voices.find((v) => v.lang === 'de-DE' && /google|natural|neural|online/i.test(v.name)) ||
    voices.find((v) => v.lang?.startsWith('de')) ||
    null
  )
}

/** Liest Text vor. onEnd kommt auch, wenn das Vorlesen abgebrochen wird. */
export function speak(text, { onStart, onEnd } = {}) {
  if (!canSpeak() || !text) {
    onEnd?.()
    return
  }
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'de-DE'
  const voice = germanVoice()
  if (voice) u.voice = voice
  u.rate = 1.05
  u.onstart = () => onStart?.()
  u.onend = () => onEnd?.()
  u.onerror = () => onEnd?.()
  window.speechSynthesis.speak(u)
}

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel()
}
