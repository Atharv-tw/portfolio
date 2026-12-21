import { useEffect, useState } from 'react'
import { useApp } from '../store'
import './Preloader.css'

const BOOT_DURATION = 1400
const LOAD_TIMEOUT = 4500
const REVEAL_DURATION = 850

export default function Preloader({ reduced }: { reduced: boolean }) {
  const entered = useApp((s) => s.entered)
  const enter = useApp((s) => s.enter)
  const [progress, setProgress] = useState(0)
  const [gone, setGone] = useState(false)

  useEffect(() => {
    if (entered) return
    if (reduced) {
      enter()
      return
    }

    const start = performance.now()
    const step = (now: number) => {
      const elapsed = now - start
      const loaded = document.readyState === 'complete'
      // A slow subresource shouldn't keep the page covered indefinitely.
      if (elapsed >= BOOT_DURATION && (loaded || elapsed >= LOAD_TIMEOUT)) {
        setProgress(100)
        enter()
        return
      }
      setProgress(Math.max(0, Math.min(92, (elapsed / BOOT_DURATION) * 100)))
      frame = requestAnimationFrame(step)
    }
    let frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [enter, entered, reduced])

  useEffect(() => {
    if (!entered) return
    const timer = window.setTimeout(() => setGone(true), REVEAL_DURATION)
    return () => window.clearTimeout(timer)
  }, [entered])

  if (reduced || gone) return null

  return (
    <div
      className={`preloader env-light${entered ? ' is-leaving' : ''}`}
      style={{ transitionDuration: `${REVEAL_DURATION}ms` }}
      role="status"
      aria-label="Loading portfolio"
      aria-hidden={entered}
    >
      <div className="preloader-mark" aria-hidden="true">
        <span>AT</span><span>/</span>
      </div>
      <div className="preloader-progress mono-label" aria-hidden="true">
        <span className="preloader-num">{Math.floor(progress).toString().padStart(3, '0')}</span>
        <span className="preloader-bar">
          <span className="preloader-bar-fill" style={{ transform: `scaleX(${progress / 100})` }} />
        </span>
        BOOTING
      </div>
    </div>
  )
}
