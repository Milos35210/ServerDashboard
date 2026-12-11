import { useEffect, useRef } from 'react'
import { createSpace } from './jarvis/space.js'

/** Weltall hinter dem ganzen Dashboard, derselbe Himmel wie bei JARVIS */
export default function SpaceBackground({ paused = false }) {
  const canvas = useRef(null)
  const space = useRef(null)

  useEffect(() => {
    // 30 Bilder pro Sekunde reichen für den langsamen Himmel und schonen Pi-Display und Akku
    const s = createSpace(canvas.current, { fps: 30 })
    space.current = s
    return () => {
      s.destroy()
      space.current = null
    }
  }, [])

  useEffect(() => {
    space.current?.setPaused(paused)
  }, [paused])

  return <canvas ref={canvas} className="space-bg" aria-hidden="true" />
}
