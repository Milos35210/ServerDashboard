import { useEffect, useEffectEvent, useRef } from 'react'
import { createSpace } from './jarvis/space.js'

/** Weltall hinter dem ganzen Dashboard, derselbe Himmel wie bei JARVIS */
export default function SpaceBackground({ paused = false }) {
  const canvas = useRef(null)
  const space = useRef(null)

  useEffect(() => {
    // 30 Bilder pro Sekunde reichen für den langsamen Himmel und schonen Laptop und Akku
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

  // Beim Scrollen kurz anhalten: dann muss der Browser nur die Kacheln bewegen
  const resume = useEffectEvent(() => space.current?.setPaused(paused))
  useEffect(() => {
    let timer = 0
    function onScroll() {
      space.current?.setPaused(true)
      clearTimeout(timer)
      timer = setTimeout(resume, 250)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      clearTimeout(timer)
    }
  }, [])

  return <canvas ref={canvas} className="space-bg" aria-hidden="true" />
}
