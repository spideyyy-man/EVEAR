import { useEffect, useRef, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { motion, useSpring, useTransform } from 'framer-motion'
import { still } from '../../lib/still'

const CLOSE = 2.2
const MAX = 3
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/**
 * Brings a photograph closer. A mouse looks where the cursor is; on touch, two taps or a pinch
 * come closer and a drag looks around; the button does the same for a keyboard, with the arrows.
 */
export function Loupe({
  on,
  setOn,
  ready,
  children,
}: {
  on: boolean
  setOn: (on: boolean) => void
  /** false while the photograph is still travelling */
  ready: RefObject<boolean>
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef({ gap: 0, zoom: 1 })
  const tap = useRef({ t: 0, x: 0, y: 0, moved: 0 })
  /** where the visitor wants to look: zoom, and the point 0..1 that stays put */
  const goal = useRef({ z: 1, x: 0.5, y: 0.5 })

  const z = useSpring(1, { visualDuration: 0.45, bounce: 0 })
  const fx = useSpring(0.5, { visualDuration: 0.22, bounce: 0 })
  const fy = useSpring(0.5, { visualDuration: 0.22, bounce: 0 })
  const x = useTransform(() => `${(0.5 - fx.get()) * (z.get() - 1) * 100}%`)
  const y = useTransform(() => `${(0.5 - fy.get()) * (z.get() - 1) * 100}%`)

  const look = (next: Partial<{ z: number; x: number; y: number }>, instant = still()) => {
    const g = Object.assign(goal.current, next)
    g.x = clamp(g.x, 0, 1)
    g.y = clamp(g.y, 0, 1)
    for (const [value, to] of [[z, g.z], [fx, g.x], [fy, g.y]] as const) {
      if (instant) value.jump(to)
      else value.set(to)
    }
  }

  useEffect(() => {
    if (!on) look({ z: 1 })
    else if (goal.current.z === 1) look({ z: CLOSE })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on])

  const at = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, w: r.width, h: r.height }
  }
  const gap = () => {
    const [a, b] = [...fingers.current.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }

  const down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || !ready.current) return
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (fingers.current.size === 2) pinch.current = { gap: gap(), zoom: goal.current.z }
    if (fingers.current.size === 1) tap.current.moved = 0
  }

  const move = (e: PointerEvent) => {
    if (!ready.current) return
    const p = at(e)
    if (e.pointerType === 'mouse') {
      // the outer edge of the frame already shows the outer edge of the photograph
      look({ x: (p.x - 0.12) / 0.76, y: (p.y - 0.12) / 0.76 })
      if (!on) setOn(true)
      return
    }
    const last = fingers.current.get(e.pointerId)
    if (!last) return
    const dx = e.clientX - last.x
    const dy = e.clientY - last.y
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    tap.current.moved += Math.hypot(dx, dy)
    const g = goal.current
    if (fingers.current.size === 2) {
      look({ z: clamp((pinch.current.zoom * gap()) / pinch.current.gap, 1, MAX) }, true)
      if (!on && g.z > 1.05) setOn(true)
    } else if (g.z > 1) {
      look({ x: g.x - dx / (p.w * (g.z - 1)), y: g.y - dy / (p.h * (g.z - 1)) }, true)
    }
  }

  const up = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || !fingers.current.delete(e.pointerId)) return
    if (goal.current.z < 1.15 && on) return setOn(false)
    if (e.type !== 'pointerup' || tap.current.moved > 12) return
    const second =
      e.timeStamp - tap.current.t < 320 && Math.hypot(e.clientX - tap.current.x, e.clientY - tap.current.y) < 40
    tap.current = { ...tap.current, t: second ? 0 : e.timeStamp, x: e.clientX, y: e.clientY }
    if (!second) return
    if (!on) {
      const p = at(e)
      look({ x: p.x, y: p.y, z: CLOSE })
    }
    setOn(!on)
  }

  const arrows = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[e.key]
    if (!step || !on) return
    e.preventDefault()
    look({ x: goal.current.x + step[0], y: goal.current.y + step[1] })
  }

  return (
    <div
      ref={box}
      className="absolute inset-0 cursor-zoom-in overflow-hidden select-none"
      style={{ touchAction: on ? 'none' : 'pan-y' }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setOn(false)}
    >
      <motion.div className="absolute inset-0" style={{ x, y, scale: z }}>
        {children}
      </motion.div>
      {/* a mouse needs no button; it appears there only for the keyboard */}
      <span data-late className="absolute bottom-3 left-3">
        <button
          type="button"
          aria-pressed={on}
          onClick={() => setOn(!on)}
          onKeyDown={arrows}
          onPointerDown={(e) => e.stopPropagation()}
          className="meta min-h-11 cursor-pointer bg-[#F3EFE6] px-3.5 text-[#111318] [@media(hover:hover)]:pointer-events-none [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:focus-visible:opacity-100"
        >
          {on ? 'Step back' : 'Look closer'}
        </button>
      </span>
    </div>
  )
}
