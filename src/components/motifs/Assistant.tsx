import { useCallback } from 'react'
import { useMotifCanvas, type MotifCtx } from './useMotifCanvas'

const MONO = '"JetBrains Mono Variable", monospace'
const ink = (a: number) => `rgba(244,244,246,${a})`

const TOOLS = ['weather', 'set_alarm', 'add_task', 'play_music', 'set_timer', 'open_app']

interface Request {
  said: string
  /** index in TOOLS */
  tool: number
  /** what it fills in; '' is a detail nobody gave */
  fields: [string, string][]
  /** the last line: what it did, or what it asks */
  end: string
  asks: boolean
}

/** one request with everything in it, and one with a detail missing */
const REQUESTS: Request[] = [
  {
    said: 'Mujhe on Saturday listen to podcast ka reminder laga do',
    tool: 2,
    fields: [
      ['title', 'listen to podcast'],
      ['when', 'Saturday'],
    ],
    end: 'Task added',
    asks: false,
  },
  {
    said: 'Timer start kar do mere liye',
    tool: 4,
    fields: [['length', '']],
    end: 'For how long?',
    asks: true,
  },
]

const TYPE = 0.4 // the request starts typing
const CPS = 34 // characters a second
const PICK = 2.3 // it looks along the tools
const LOOK = 0.13 // time on each one
const FILL = 3.5 // the details go in
const END = 4.9 // done, or a question back
const PART = 7.2 // one request
const LOOP = PART * REQUESTS.length

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const ease = (x: number) => {
  const k = clamp(x)
  return k * k * (3 - 2 * k)
}

/**
 * Amigo — a messy request is typed, one tool is picked and its details are
 * filled in. The second request leaves a detail out, so it asks. Illustrative only.
 */
export default function Assistant({ accent = '#3d8bff' }: { accent?: string }) {
  const draw = useCallback(
    ({ c, w, h, t }: MotifCtx) => {
      const T = t % LOOP
      const n = Math.floor(T / PART)
      const p = T - n * PART
      const req = REQUESTS[n]
      const show = Math.min(ease(p / 0.35), 1 - ease((p - (PART - 0.45)) / 0.4))
      const fs = Math.max(9, Math.min(11.5, Math.min(w, h) * 0.023))
      const tf = Math.max(12, Math.min(19, w * 0.034))
      const pad = w < 420 ? 14 : 18
      const short = h < 320 // a phone: everything sits closer together
      const label = `600 ${fs}px ${MONO}`

      c.textBaseline = 'middle'
      c.textAlign = 'left'

      // ---- key ----
      c.font = label
      c.fillStyle = accent
      c.beginPath()
      c.arc(22, 24, 4.5, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = ink(0.7)
      c.fillText('A 2B MODEL  ·  ON THE PHONE', 34, 25)

      c.globalAlpha = show

      // ---- what you say, wrapped word by word so a narrow tile still holds it ----
      const sayY = Math.max(h * 0.15, 46)
      c.fillStyle = ink(0.45)
      c.fillText('YOU SAY', pad, sayY)
      c.font = `500 ${tf}px ${MONO}`
      const space = c.measureText(' ').width
      const lineH = tf * 1.5
      const typed = (p - TYPE) * CPS
      let x = pad
      let y = sayY + fs + tf * 1.1
      let at = 0
      for (const word of req.said.split(' ')) {
        const ww = c.measureText(word).width
        if (x > pad && x + ww > w - pad) {
          x = pad
          y += lineH
        }
        const part = word.slice(0, Math.max(0, Math.floor(typed - at)))
        if (part) {
          c.fillStyle = ink(0.95)
          c.fillText(part, x, y)
          if (part.length < word.length || at + word.length === req.said.length) {
            // the caret, until the tool is picked
            if (p < PICK && Math.floor(p * 3) % 2 === 0) {
              c.fillStyle = accent
              c.fillRect(x + c.measureText(part).width + 3, y - tf * 0.55, 2, tf * 1.1)
            }
          }
        }
        x += ww + space
        at += word.length + 1
      }

      // ---- the tools: it looks along them and stops at one ----
      const toolsY = Math.max(h * 0.4, y + lineH)
      c.font = label
      c.fillStyle = ink(0.45)
      c.fillText('TOOLS', pad, toolsY)
      const chipW = (name: string) => c.measureText(name).width + fs * 1.9
      const gap = fs * 0.7
      // one row: on a narrow tile the tools neither request needs drop out
      const tools = [...TOOLS]
      const rowW = () => tools.reduce((sum, name) => sum + chipW(name) + gap, -gap)
      while (rowW() > w - pad * 2) {
        const spare = tools.findLastIndex((name) => !REQUESTS.some((r) => TOOLS[r.tool] === name))
        if (spare < 0) break
        tools.splice(spare, 1)
      }
      const target = tools.indexOf(TOOLS[req.tool])
      const looking = p >= PICK ? Math.min(target, Math.floor((p - PICK) / LOOK)) : -1
      const pickedAt = PICK + target * LOOK
      const picked = ease((p - pickedAt) / 0.25)
      const chipH = fs * 2.5
      let cx = pad
      const cy = toolsY + fs + chipH * 0.8
      tools.forEach((name, i) => {
        const cw = chipW(name)
        const mine = i === target && p >= pickedAt
        const lit = i === looking
        c.beginPath()
        c.roundRect(cx, cy - chipH / 2, cw, chipH, chipH / 2)
        if (mine) {
          c.globalAlpha = show * picked
          c.fillStyle = accent
          c.fill()
          c.globalAlpha = show
        }
        c.strokeStyle = mine || lit ? accent : ink(0.2)
        c.lineWidth = 1.2
        c.stroke()
        c.fillStyle = mine ? '#04102a' : lit ? ink(0.95) : ink(p >= pickedAt ? 0.3 : 0.6)
        c.fillText(name, cx + fs * 0.95, cy + 1)
        cx += cw + gap
      })

      // ---- the details, then the result; kept left of the corner the bot stands in ----
      const cardW = Math.min(w * 0.62, 400)
      const rowH = short ? fs * 2.4 : Math.max(fs * 2.9, h * 0.075)
      const top = short ? cy + chipH / 2 + 8 : Math.max(h * 0.63, cy + chipH)
      req.fields.forEach(([name, value], i) => {
        const k = ease((p - FILL - i * 0.35) / 0.35)
        if (k <= 0) return
        const ry = top + i * (rowH + (short ? 4 : 6))
        c.globalAlpha = show * k
        c.beginPath()
        c.roundRect(pad, ry, cardW, rowH, 9)
        c.fillStyle = ink(0.05)
        c.fill()
        if (!value) {
          c.strokeStyle = accent
          c.lineWidth = 1.2
          c.setLineDash([4, 4])
          c.stroke()
          c.setLineDash([])
        }
        c.fillStyle = ink(0.45)
        c.fillText(name, pad + fs, ry + rowH / 2 + 1)
        c.fillStyle = value ? ink(0.95) : accent
        c.fillText(value || 'not said', pad + fs * 5.6, ry + rowH / 2 + 1)
      })

      const done = ease((p - END) / 0.35)
      if (done > 0) {
        const ey = top + req.fields.length * (rowH + (short ? 4 : 6)) + rowH * (short ? 0.4 : 0.55)
        c.globalAlpha = show * done
        c.fillStyle = accent
        c.font = `700 ${tf * 0.86}px ${MONO}`
        c.fillText(req.asks ? req.end : `✓ ${req.end}`, pad, ey)
        c.font = label
      }
      c.globalAlpha = 1

      // ---- where the story is ----
      const steps = ['READ', 'PICK', 'FILL', req.asks ? 'ASK' : 'DO']
      const step = p < PICK ? 0 : p < FILL ? 1 : p < END ? 2 : 3
      let sx = pad
      steps.forEach((s, i) => {
        c.fillStyle = i === step ? ink(0.92) : ink(0.32)
        c.fillText(s, sx, h - 25)
        sx += c.measureText(s).width + fs * 1.5
      })
      c.textBaseline = 'alphabetic'
    },
    [accent],
  )

  return (
    <canvas
      ref={useMotifCanvas(draw, undefined, 6)}
      className="motif-canvas"
      aria-label="A request in mixed Hindi and English is typed, one tool is picked and its details are filled in. A second request leaves out the length of a timer, so the assistant asks for it"
    />
  )
}
