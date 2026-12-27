import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Project } from '../content/resume'
import { usePrefersReducedMotion } from '../lib/hooks'
import { useApp } from '../store'
import './CardVideo.css'

/** Whether a project has a demo to play, as a file or on YouTube. */
export const hasFootage = ({ media }: Project) => Boolean(media.loop || media.video || media.youtube)

/** True while the element is on screen, `margin` around the viewport included. */
function useOnScreen(ref: RefObject<HTMLElement | null>, margin: string, threshold = 0) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver((entries) => setOn(entries[entries.length - 1].isIntersecting), {
      rootMargin: margin,
      threshold,
    })
    io.observe(el)
    return () => io.disconnect()
  }, [ref, margin, threshold])
  return on
}

function FileLoop({ src, poster, playing }: { src: string; poster?: string; playing: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const video = ref.current
    if (!video) return
    // a browser that refuses to autoplay leaves the poster up
    if (playing) video.play().catch(() => {})
    else video.pause()
  }, [playing])
  return <video ref={ref} src={src} poster={poster} muted loop playsInline preload="none" tabIndex={-1} />
}

const YT = 'https://www.youtube-nocookie.com'
/** YouTube shows the video's title for the first moments of playback; the still covers it */
const TITLE_MS = 5000

/**
 * A YouTube demo without YouTube's interface. The player is driven through its
 * postMessage API, and is only shown while it is really playing: paused,
 * blocked or still loading, the video's own still stands in its place.
 */
function YouTubeLoop({ id, playing }: { id: string; playing: boolean }) {
  const ref = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(false)
  const [running, setRunning] = useState(false)
  const [showing, setShowing] = useState(false)

  const command = (func: string, args: unknown[] = []) =>
    ref.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), YT)

  useEffect(() => {
    let heard = false
    let duration = 0
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== YT || e.source !== ref.current?.contentWindow || typeof e.data !== 'string') return
      let info: { playerState?: number; currentTime?: number; duration?: number } | undefined
      try {
        info = JSON.parse(e.data).info
      } catch {
        return
      }
      if (!heard) {
        heard = true
        setReady(true)
      }
      if (!info || typeof info !== 'object') return
      if (info.duration) duration = info.duration
      // 1 playing, 3 buffering
      if (info.playerState !== undefined && info.playerState !== 3) setRunning(info.playerState === 1)
      // back to the start just before the end, so its end screen never comes up
      if (info.currentTime && duration > 5 && info.currentTime > duration - 1) command('seekTo', [0, true])
    }
    window.addEventListener('message', onMessage)
    // the player reports nothing until it is told someone is listening
    const knock = window.setInterval(() => {
      if (heard) window.clearInterval(knock)
      else ref.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id, channel: 'widget' }), YT)
    }, 400)
    return () => {
      window.removeEventListener('message', onMessage)
      window.clearInterval(knock)
    }
  }, [id])

  useEffect(() => {
    if (ready) command(playing ? 'playVideo' : 'pauseVideo')
  }, [ready, playing])

  useEffect(() => {
    if (!running || !playing) {
      setShowing(false)
      return
    }
    // muted playback turns the automatic captions on, over the demo
    command('unloadModule', ['captions'])
    const timer = window.setTimeout(() => setShowing(true), TITLE_MS)
    return () => window.clearTimeout(timer)
  }, [running, playing])

  const params = new URLSearchParams({
    enablejsapi: '1',
    origin: window.location.origin,
    mute: '1',
    controls: '0',
    disablekb: '1',
    fs: '0',
    iv_load_policy: '3',
    playsinline: '1',
    rel: '0',
  })
  return (
    <iframe
      ref={ref}
      className={showing ? 'is-showing' : undefined}
      src={`${YT}/embed/${id}?${params}`}
      title="Demo video"
      allow="autoplay; encrypted-media"
      referrerPolicy="strict-origin-when-cross-origin"
      tabIndex={-1}
    />
  )
}

/**
 * A project's demo on its card: silent, looping, no controls. It plays only
 * while the card is in view and no project is open over it, and nothing is
 * downloaded before the card is near. With reduced motion it is a still.
 */
export default function CardVideo({ project }: { project: Project }) {
  const { loop, video, youtube, poster } = project.media
  const ref = useRef<HTMLDivElement>(null)
  const reduced = usePrefersReducedMotion()
  const near = useOnScreen(ref, '60% 0px')
  const inView = useOnScreen(ref, '0px', 0.25)
  const covered = useApp((s) => s.caseOpenId !== null)
  const [wasNear, setWasNear] = useState(false)
  if (near && !wasNear) setWasNear(true)

  const file = loop ?? video
  const playing = inView && !covered && !reduced

  return (
    <div className="card-video" ref={ref} aria-hidden="true">
      {file ? (
        <FileLoop src={file} poster={poster} playing={playing} />
      ) : youtube ? (
        <>
          <img
            className="card-video-still"
            src={poster ?? `https://i.ytimg.com/vi/${youtube}/maxresdefault.jpg`}
            alt=""
            loading="lazy"
            decoding="async"
          />
          {wasNear && !reduced && <YouTubeLoop id={youtube} playing={playing} />}
        </>
      ) : null}
    </div>
  )
}
