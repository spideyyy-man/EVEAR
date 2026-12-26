import { useEffect, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { along, canStand, pace, plotWalk, route, type Spot, type Walk } from '../../lib/walk'
import { still } from '../../lib/still'

export type Goal = {
  to: Spot
  /** what to look at on arrival; without it the visitor keeps facing the way they walked */
  look?: [number, number, number]
  eye?: number
  /** a step or a lean rather than a walk around the furniture */
  direct?: boolean
  /** lens shift that keeps the subject clear of the card: share of the width, share of the height */
  shift?: [number, number]
}

/** Where the visitor has turned their head on top of where the walk looks, and the keys they hold down. */
export type Head = {
  yaw: number
  pitch: number
  /** held keys: ahead or back, and turning */
  ahead: number
  turn: number
  /** written back: the way the visitor faces */
  facing: number
}

export const EYE = 1.58
const { damp, clamp, smoothstep } = THREE.MathUtils

const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

/** A mass on a critically damped spring: starts soft, stops soft, never overshoots, keeps its speed when the target jumps. */
class Follow {
  v = 0
  constructor(public x: number) {}
  step(gap: number, k: number, dt: number, limit = Infinity) {
    // the exact solution, so a slow frame cannot make it ring
    const e = Math.exp(-k * dt)
    const b = this.v - k * gap
    const v = (this.v - k * b * dt) * e
    const x = this.x + gap - (gap - b * dt) * e
    this.v = clamp(v, -limit, limit)
    this.x = Math.abs(v) > limit ? this.x + this.v * dt : x
  }
  rest(x: number) {
    this.x = x
    this.v = 0
  }
}

/** Moves the camera as a person carries it: weight, momentum, eyes that lead into a turn. */
export function Walker({
  goal,
  head,
  position,
  onArrive,
}: {
  goal: Goal
  head: RefObject<Head>
  position: RefObject<Spot>
  onArrive: () => void
}) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const walk = useRef<{ path: Walk; done: number; arrived: boolean } | null>(null)
  const me = useRef<{ x: Follow; z: Follow; yaw: Follow; pitch: Follow; eye: Follow; headYaw: Follow; headPitch: Follow; speed: number; stride: number; own: boolean; sx: number; sy: number }>(null)
  me.current ??= {
    x: new Follow(position.current.x),
    z: new Follow(position.current.z),
    yaw: new Follow(0),
    pitch: new Follow(0),
    eye: new Follow(EYE),
    headYaw: new Follow(0),
    headPitch: new Follow(0),
    speed: 0,
    stride: 0,
    own: false,
    sx: 0,
    sy: 0,
  }
  const arrive = useRef(onArrive)
  useEffect(() => {
    arrive.current = onArrive
  })

  useEffect(() => {
    const m = me.current!
    // the walk takes over from wherever the visitor had turned their head, without a jump
    m.yaw.x += m.headYaw.x
    m.yaw.v += m.headYaw.v
    m.pitch.x += m.headPitch.x
    m.headYaw.rest(0)
    m.headPitch.rest(0)
    head.current.yaw = head.current.pitch = 0
    m.own = false
    const from = { x: m.x.x, z: m.z.x }
    if (still()) {
      m.x.rest(goal.to.x)
      m.z.rest(goal.to.z)
      m.eye.rest(goal.eye ?? EYE)
      if (goal.look) {
        const [x, y, z] = goal.look
        m.yaw.rest(Math.atan2(goal.to.x - x, goal.to.z - z))
        m.pitch.rest(Math.atan2(y - m.eye.x, Math.hypot(x - goal.to.x, z - goal.to.z)))
      }
      Object.assign(position.current, goal.to)
      walk.current = null
      arrive.current()
      return
    }
    walk.current = { path: plotWalk(goal.direct ? [from, goal.to] : route(from, goal.to)), done: 0, arrived: false }
  }, [goal, head, position])

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05)
    if (dt <= 0) return
    const m = me.current!
    const h = head.current
    const w = walk.current
    let yaw = m.yaw.x
    let pitch = m.pitch.x

    if (h.ahead || h.turn) {
      // the visitor walks for themselves
      walk.current = null
      if (!m.own) {
        m.own = true
        m.yaw.x += m.headYaw.x
        m.headYaw.rest(0)
        h.yaw = 0
      }
    }

    if (m.own) {
      m.speed = damp(m.speed, h.ahead * 1.45, 4.5, dt)
      m.yaw.v = damp(m.yaw.v, h.turn * 1.5, 6, dt)
      m.yaw.x += m.yaw.v * dt
      m.pitch.step(-0.03 - m.pitch.x, 2, dt)
      const f = m.yaw.x + m.headYaw.x
      const dx = -Math.sin(f) * m.speed * dt
      const dz = -Math.cos(f) * m.speed * dt
      // slide along what is in the way rather than stop dead
      if (canStand({ x: m.x.x + dx, z: m.z.x + dz })) {
        m.x.x += dx
        m.z.x += dz
      } else if (canStand({ x: m.x.x + dx, z: m.z.x })) m.x.x += dx
      else if (canStand({ x: m.x.x, z: m.z.x + dz })) m.z.x += dz
      else m.speed = damp(m.speed, 0, 12, dt)
      m.x.v = m.z.v = 0
    } else if (w) {
      const left = w.path.length - w.done
      m.speed = pace(m.speed, left, dt)
      w.done = Math.min(w.path.length, w.done + m.speed * dt)
      const p = along(w.path, w.done)
      const k = goal.direct ? 5 : 7
      m.x.step(p.x - m.x.x, k, dt)
      m.z.step(p.z - m.z.x, k, dt)

      // eyes go a good step ahead of the feet, then to what the visitor came for
      const next = along(w.path, Math.min(w.path.length, w.done + 1.3))
      const ax = next.x - m.x.x
      const az = next.z - m.z.x
      const reach = Math.hypot(ax, az)
      const wander = reach > 0.25 ? Math.atan2(-ax, -az) : yaw
      if (goal.look) {
        const [x, y, z] = goal.look
        const toYaw = Math.atan2(m.x.x - x, m.z.x - z)
        const toPitch = Math.atan2(y - m.eye.x, Math.hypot(x - m.x.x, z - m.z.x))
        const drawn = goal.direct ? 1 : 1 - smoothstep(left, 0.7, Math.max(1.6, w.path.length * 0.62))
        yaw = wander + turn(wander, toYaw) * drawn
        pitch = -0.045 * (1 - drawn) + toPitch * drawn
      } else {
        yaw = wander
        pitch = -0.045
      }
      if (left < 0.35 && !w.arrived) {
        w.arrived = true
        arrive.current()
      }
      m.yaw.step(turn(m.yaw.x, yaw), 2.9, dt, 1.35)
      m.pitch.step(pitch - m.pitch.x, 3, dt)
    }

    if (still()) {
      m.headYaw.rest(h.yaw)
      m.headPitch.rest(h.pitch)
    } else {
      m.headYaw.step(h.yaw - m.headYaw.x, 11, dt)
      m.headPitch.step(h.pitch - m.headPitch.x, 11, dt)
      m.eye.step((goal.eye ?? EYE) - m.eye.x, 2.6, dt)
    }

    position.current.x = m.x.x
    position.current.z = m.z.x
    const speed = m.own ? Math.abs(m.speed) : Math.hypot(m.x.v, m.z.v)
    // a step is 72 cm; the head rises and falls a centimetre, as it does on a steady hand
    m.stride += (speed * dt * Math.PI) / 0.72
    const sway = still() ? 0 : smoothstep(speed, 0.15, 1.3)
    const t = clock.elapsedTime
    const breath = still() ? 0 : Math.sin(t * 1.25) * 0.0016 + Math.sin(t * 0.47) * 0.0012
    const drift = still() ? 0 : Math.sin(t * 0.31) * 0.0011 + Math.sin(t * 0.73 + 1) * 0.0007
    const facing = m.yaw.x + m.headYaw.x
    camera.position.set(
      m.x.x + Math.cos(facing) * Math.sin(m.stride) * 0.006 * sway,
      m.eye.x + Math.cos(m.stride * 2) * 0.0055 * sway + breath,
      m.z.x - Math.sin(facing) * Math.sin(m.stride) * 0.006 * sway,
    )
    camera.rotation.set(clamp(m.pitch.x + m.headPitch.x + drift * 0.6, -1.1, 1.1), facing + drift, 0, 'YXZ')
    h.facing = facing

    const [sx, sy] = goal.shift ?? [0, 0]
    const ease = still() ? 1e6 : 2
    m.sx = damp(m.sx, sx, ease, dt)
    m.sy = damp(m.sy, sy, ease, dt)
    camera.fov = size.width < size.height ? 60 : 44
    camera.setViewOffset(size.width, size.height, m.sx * size.width, m.sy * size.height, size.width, size.height)
  })

  return null
}
