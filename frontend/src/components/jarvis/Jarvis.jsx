// JARVIS: Knopf oben rechts im Dashboard und Vollbild mit Weltall und neuronaler Kugel.
// Sprechen (Aufnahme geht als Audio ans Backend, Gemini versteht sie) oder tippen.
// Die Antwort wird angezeigt und vorgelesen, Aktionen (z. B. Termin anlegen) als Chips.

import { useEffect, useRef, useState } from 'react'
import { api } from '../../api.js'
import { notifyChanged } from '../../lib/changes.js'
import Icon from '../icons.jsx'
import { createOrb } from './orb.js'
import { createSpace } from './space.js'
import { blobToBase64, canSpeak, micAvailable, speak, startRecording, stopSpeaking } from './recorder.js'
import './Jarvis.css'

const ACTION_LABELS = {
  create_event: 'Termin angelegt',
  update_event: 'Termin geändert',
  delete_event: 'Termin gelöscht',
  list_events: 'Termine nachgesehen',
  get_stats: 'Serverwerte gelesen',
  get_history: 'Verlauf gelesen',
}

const TITLES = {
  idle: 'Wie kann ich helfen?',
  listen: 'Ich höre zu …',
  think: 'Einen Moment …',
  error: 'Das hat nicht geklappt',
}

const VOICE_KEY = 'jarvis-voice'
// Leinwand ist 170 % so groß wie der Platz der Kugel (siehe Jarvis.css), Kugel selbst wie 112 %
const ORB_FIT = 1.12 / 1.7
const MAX_HISTORY = 16

function readVoicePref() {
  try {
    return localStorage.getItem(VOICE_KEY) !== '0'
  } catch {
    return true
  }
}

function actionLabel(a) {
  const label = ACTION_LABELS[a.action] || `${a.widget}: ${a.action}`
  return a.ok ? label : `${label} fehlgeschlagen`
}

/** Lesende Aktionen ändern nichts, nur nach den anderen müssen Widgets neu laden */
const changesData = (action) => !/^(get|list)_/.test(action)

export default function Jarvis({ title, onOpenChange }) {
  const [status, setStatus] = useState(null)
  const [open, setOpen] = useState(false)
  const [phase, setPhase] = useState('idle') // idle | listen | think | answer | error
  const [speaking, setSpeaking] = useState(false)
  const [heard, setHeard] = useState('')
  const [answer, setAnswer] = useState('')
  const [actions, setActions] = useState([])
  const [error, setError] = useState('')
  const [hint, setHint] = useState('')
  const [text, setText] = useState('')
  const [voiceOn, setVoiceOn] = useState(readVoicePref)
  const [turns, setTurns] = useState(0)

  const dialog = useRef(null)
  const trigger = useRef(null)
  const orbCanvas = useRef(null)
  const spaceCanvas = useRef(null)
  const orb = useRef(null)
  const recording = useRef(null)
  const history = useRef([])
  const voice = useRef(voiceOn)
  const requestNo = useRef(0)

  const name = status?.name || 'JARVIS'
  const theme = status?.theme === 'gold' ? 'gold' : 'blue'
  const enabled = Boolean(status?.enabled)
  const mic = micAvailable()
  const orbPhase = speaking ? 'speak' : phase === 'listen' || phase === 'think' ? phase : 'idle'

  useEffect(() => {
    api
      .get('/ai/status')
      .then(setStatus)
      .catch(() => setStatus({ enabled: false, unreachable: true }))
  }, [])

  // Strg+K (Mac: Cmd+K) öffnet und schließt
  useEffect(() => {
    function onKey(e) {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (dialog.current?.open) dialog.current.close()
        else trigger.current?.click()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Vollbild zeigen, Kugel und Weltall nur solange es offen ist
  useEffect(() => {
    if (!open) return
    if (!dialog.current.open) dialog.current.showModal()
    const o = createOrb(orbCanvas.current, { theme, phase: 'idle', fit: ORB_FIT })
    const s = createSpace(spaceCanvas.current, { theme })
    orb.current = o
    return () => {
      o.destroy()
      s.destroy()
      orb.current = null
    }
  }, [open, theme])

  useEffect(() => {
    orb.current?.setPhase(orbPhase)
  }, [orbPhase, open])

  function stopRecording(cancel) {
    const rec = recording.current
    recording.current = null
    if (rec) cancel ? rec.cancel() : rec.stop()
    orb.current?.setLevel(0)
  }

  async function ask(payload) {
    const no = ++requestNo.current
    setPhase('think')
    setError('')
    setHint('')
    setAnswer('')
    setActions([])
    if (payload.text) setHeard(payload.text)
    try {
      const res = await api.post('/ai/ask', { ...payload, history: history.current })
      if (no !== requestNo.current) return
      const said = res.heard || payload.text || ''
      setHeard(said)
      setAnswer(res.answer)
      setActions(res.actions || [])
      setPhase('answer')
      history.current = [
        ...history.current,
        { role: 'user', text: said || '(Sprachnachricht)' },
        { role: 'assistant', text: res.answer },
      ].slice(-MAX_HISTORY)
      setTurns(history.current.length)
      const changed = new Set((res.actions || []).filter((a) => a.ok && changesData(a.action)).map((a) => a.widget))
      changed.forEach(notifyChanged)
      if (voice.current && dialog.current?.open) {
        speak(res.answer, { onStart: () => setSpeaking(true), onEnd: () => setSpeaking(false) })
      }
    } catch (err) {
      if (no !== requestNo.current) return
      setError(err.message.replace(/^\d+: /, ''))
      setPhase('error')
    }
  }

  async function listen() {
    if (recording.current) return
    stopSpeaking()
    setSpeaking(false)
    setError('')
    setHint('')
    setHeard('')
    setAnswer('')
    setActions([])
    setPhase('listen')
    const pending = { stop() {}, cancel() {} } // Platzhalter, bis das Mikrofon läuft
    recording.current = pending
    const rec = await startRecording({
      onLevel: (v) => orb.current?.setLevel(v),
      onDone: async ({ blob, mimeType, spoke }) => {
        recording.current = null
        orb.current?.setLevel(0)
        if (!spoke) {
          setPhase('idle')
          setHint('Ich habe nichts gehört. Nochmal aufs Mikrofon tippen oder einfach schreiben.')
          return
        }
        ask({ audio: await blobToBase64(blob), mime_type: mimeType })
      },
      onError: (message) => {
        recording.current = null
        setError(message)
        setPhase('error')
      },
    })
    if (!rec) return
    if (recording.current === pending) recording.current = rec
    else rec.cancel() // wurde schon abgebrochen, während das Mikrofon startete
  }

  function openPanel() {
    setOpen(true)
    onOpenChange?.(true)
    if (enabled && mic && phase !== 'think') listen()
  }

  function handleClose() {
    stopRecording(true)
    stopSpeaking()
    setSpeaking(false)
    setOpen(false)
    onOpenChange?.(false)
    if (phase === 'listen') setPhase('idle')
  }

  function toggleMic() {
    if (phase === 'listen') stopRecording(false)
    else listen()
  }

  function onType(e) {
    setText(e.target.value)
    // Wer tippt, will nicht gleichzeitig sprechen
    if (phase === 'listen') {
      stopRecording(true)
      setPhase('idle')
    }
  }

  function submit(e) {
    e.preventDefault()
    const question = text.trim()
    if (!question || phase === 'think') return
    stopRecording(true)
    stopSpeaking()
    setText('')
    ask({ text: question })
  }

  function toggleVoice() {
    const next = !voiceOn
    setVoiceOn(next)
    voice.current = next
    if (!next) stopSpeaking()
    try {
      localStorage.setItem(VOICE_KEY, next ? '1' : '0')
    } catch {
      // ohne Merken
    }
  }

  function reset() {
    requestNo.current++
    stopRecording(true)
    stopSpeaking()
    setSpeaking(false)
    history.current = []
    setTurns(0)
    setHeard('')
    setAnswer('')
    setActions([])
    setError('')
    setHint('')
    setPhase('idle')
  }

  const heading = phase === 'answer' ? null : TITLES[phase]
  const hasConversation = Boolean(heard || answer || turns)
  const setupNote = !status
    ? null
    : status.unreachable
      ? 'Das Backend antwortet nicht.'
      : !enabled
        ? 'Noch kein KI-Schlüssel eingerichtet: GEMINI_API_KEY in die .env auf dem Pi eintragen und den Dienst neu starten (steht in der README).'
        : null
  const micNote =
    enabled && !mic
      ? window.isSecureContext
        ? 'Dieser Browser kann nicht aufnehmen. Schreiben geht aber.'
        : 'Das Mikrofon geht nur über eine https-Adresse (deine Domain). Hier kannst du schreiben.'
      : null

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`jarvis-trigger theme-${theme}`}
        onClick={openPanel}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K"
      >
        <span className="jarvis-mini" aria-hidden="true">
          <span className="jarvis-mini-ring" />
          <span className="jarvis-mini-ring is-inner" />
          <span className="jarvis-mini-core" />
        </span>
        <span className="jarvis-trigger-text">
          <span className="jarvis-trigger-title">Frag {name}</span>
          <span className="jarvis-trigger-sub">{mic ? 'sprechen oder tippen' : 'tippen'} · Strg+K</span>
        </span>
      </button>

      <dialog ref={dialog} className={`jarvis theme-${theme}`} aria-label={name} onClose={handleClose}>
        {open && (
          <div className={`jarvis-stage is-${phase}`}>
            <canvas ref={spaceCanvas} className="jarvis-space" aria-hidden="true" />

            <header className="jarvis-head">
              <div className="jarvis-brand">
                <span className="jarvis-dot" aria-hidden="true" />
                <span className="jarvis-name">{name}</span>
                {title && <span className="jarvis-host">· {title}</span>}
              </div>
              <div className="jarvis-tools">
                {canSpeak() && (
                  <button
                    type="button"
                    className="jarvis-round"
                    onClick={toggleVoice}
                    aria-pressed={voiceOn}
                    title={voiceOn ? 'Vorlesen aus' : 'Vorlesen an'}
                    aria-label="Antworten vorlesen"
                  >
                    <Icon name={voiceOn ? 'sound' : 'mute'} />
                  </button>
                )}
                {hasConversation && (
                  <button type="button" className="jarvis-pill" onClick={reset}>
                    <Icon name="refresh" />
                    <span>Neues Gespräch</span>
                  </button>
                )}
                <button type="button" className="jarvis-pill" onClick={() => dialog.current.close()}>
                  <Icon name="close" />
                  <span>Zurück</span>
                </button>
              </div>
            </header>

            <main className="jarvis-main">
              <div className="jarvis-orb">
                <canvas
                  ref={orbCanvas}
                  role="img"
                  aria-label={`Leuchtende neuronale Kugel, ${name} ist ${heading ? heading.replace(' …', '') : 'bereit'}`}
                />
              </div>

              <div className="jarvis-text" aria-live="polite">
                {heading && <h2 className="jarvis-title">{heading}</h2>}
                {heard && <p className="jarvis-heard">„{heard}“</p>}
                {answer && <p className="jarvis-answer">{answer}</p>}
                {actions.length > 0 && (
                  <ul className="jarvis-actions" aria-label="Ausgeführt">
                    {actions.map((a, i) => (
                      <li key={i} className={a.ok ? '' : 'is-failed'} title={a.error || undefined}>
                        {actionLabel(a)}
                      </li>
                    ))}
                  </ul>
                )}
                {phase === 'error' && <p className="jarvis-error">{error}</p>}
                {hint && <p className="jarvis-hint">{hint}</p>}
                {setupNote && <p className="jarvis-hint">{setupNote}</p>}
                {micNote && <p className="jarvis-hint">{micNote}</p>}
              </div>
            </main>

            <footer className="jarvis-foot">
              <form className="jarvis-form" onSubmit={submit}>
                <label className="sr-only" htmlFor="jarvis-input">
                  Frage an {name}
                </label>
                <input
                  id="jarvis-input"
                  className="jarvis-input"
                  type="text"
                  autoComplete="off"
                  placeholder={mic ? 'Oder hier tippen …' : 'Frag mich etwas …'}
                  value={text}
                  onChange={onType}
                  disabled={!enabled}
                  maxLength={4000}
                />
                <button
                  type="submit"
                  className="jarvis-round"
                  aria-label="Senden"
                  disabled={!enabled || !text.trim() || phase === 'think'}
                >
                  <Icon name="send" />
                </button>
              </form>
              {mic && (
                <button
                  type="button"
                  className={`jarvis-mic${phase === 'listen' ? ' is-on' : ''}`}
                  onClick={toggleMic}
                  disabled={!enabled || phase === 'think'}
                >
                  <Icon name={phase === 'listen' ? 'stop' : 'mic'} />
                  <span>{phase === 'listen' ? 'Fertig' : 'Sprechen'}</span>
                </button>
              )}
            </footer>
          </div>
        )}
      </dialog>
    </>
  )
}
