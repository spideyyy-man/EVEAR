import { useEffect, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { along, gait, plotWalk, route, type Spot, type Walk } from '../../lib/walk'
import { still } from '../air'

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

/** Where the visitor has turned their head, on top of where the walk looks. */
export type Head = { yaw: number; pitch: number; /** written back: the way the visitor faces */ facing: number }

export const EYE = 1.58
const { damp, clamp, smoothstep } = THREE.MathUtils

const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

/** Moves the camera the way a person moves: steps off, looks where they go, then at what they came for. */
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
  const walk = useRef<{ path: Walk; u: number; done: number; arrived: boolean } | null>(null)
  const me = useRef({ yaw: 0, pitch: 0, spinYaw: 0, spinPitch: 0, eye: EYE, stride: 0, speed: 0, lookYaw: 0, lookPitch: 0, sx: 0, sy: 0 })
  const arrive = useRef(onArrive)
  useEffect(() => {
    arrive.current = onArrive
  })

  useEffect(() => {
    const m = me.current
    // the head stays where the visitor turned it, and the walk takes over from there
    m.yaw += head.current.yaw
    m.pitch += head.current.pitch
    head.current.yaw = head.current.pitch = 0
    const from = position.current
    if (still()) {
      Object.assign(from, goal.to)
      m.eye = goal.eye ?? EYE
      if (goal.look) {
        const [x, y, z] = goal.look
        m.yaw = Math.atan2(from.x - x, from.z - z)
        m.pitch = Math.atan2(y - m.eye, Math.hypot(x - from.x, z - from.z))
      }
      m.lookYaw = m.yaw
      m.lookPitch = m.pitch
      walk.current = null
      arrive.current()
      return
    }
    const path = plotWalk(goal.direct ? [{ ...from }, goal.to] : route({ ...from }, goal.to))
    walk.current = { path, u: 0, done: 0, arrived: false }
  }, [goal, head, position])

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05)
    if (dt <= 0) return
    const m = me.current
    const here = position.current
    const w = walk.current
    let speed = 0
    let attention = 1

    if (w) {
      w.u = Math.min(1, w.u + dt / w.path.seconds)
      const d = gait(w.u) * w.path.length
      speed = (d - w.done) / dt
      w.done = d
      const p = along(w.path, d)
      here.x = p.x
      here.z = p.z
      attention = goal.look ? (goal.direct ? 1 : smoothstep(w.u, 0.3, 0.8)) : 0
      if (w.path.length > 0.3 && attention < 1) {
        m.lookYaw = Math.atan2(-p.dx, -p.dz)
        m.lookPitch = -0.05
      }
      if (w.u > 0.78 && !w.arrived) {
        w.arrived = true
        arrive.current()
      }
      if (w.u === 1) walk.current = null
    }

    let yaw = m.lookYaw
    let pitch = m.lookPitch
    if (goal.look && attention > 0) {
      const [x, y, z] = goal.look
      const toYaw = Math.atan2(here.x - x, here.z - z)
      const toPitch = Math.atan2(y - m.eye, Math.hypot(x - here.x, z - here.z))
      yaw += turn(yaw, toYaw) * attention
      pitch += (toPitch - pitch) * attention
      if (!walk.current) {
        m.lookYaw = toYaw
        m.lookPitch = toPitch
      }
    }
    // a critically damped neck: no snap when it starts, no overshoot when it stops
    if (still()) {
      m.yaw = yaw
      m.pitch = pitch
    } else {
      const k = 6.5
      m.spinYaw += (k * k * turn(m.yaw, yaw) - 2 * k * m.spinYaw) * dt
      m.yaw += m.spinYaw * dt
      m.spinPitch += (k * k * (pitch - m.pitch) - 2 * k * m.spinPitch) * dt
      m.pitch += m.spinPitch * dt
    }

    const eye = goal.eye ?? EYE
    m.eye = still() ? eye : damp(m.eye, eye, 3, dt)
    m.speed = damp(m.speed, speed, 8, dt)
    m.stride += (m.speed * dt * Math.PI) / 0.72 // one step is 72 cm
    const sway = still() ? 0 : Math.min(1, m.speed / 1.4)
    const breath = still() ? 0 : Math.sin(clock.elapsedTime * 1.3) * 0.0022

    camera.position.set(
      here.x + Math.cos(m.yaw) * Math.sin(m.stride) * 0.007 * sway,
      m.eye - Math.abs(Math.cos(m.stride)) * 0.016 * sway + breath,
      here.z - Math.sin(m.yaw) * Math.sin(m.stride) * 0.007 * sway,
    )
    camera.rotation.set(
      clamp(m.pitch + head.current.pitch, -1.1, 1.1),
      m.yaw + head.current.yaw,
      Math.sin(m.stride) * 0.0014 * sway,
      'YXZ',
    )

    head.current.facing = m.yaw + head.current.yaw

    const [sx, sy] = goal.shift ?? [0, 0]
    const ease = still() ? 1e6 : 2.6
    m.sx = damp(m.sx, sx, ease, dt)
    m.sy = damp(m.sy, sy, ease, dt)
    const portrait = size.width < size.height
    camera.fov = portrait ? 60 : 47
    camera.setViewOffset(size.width, size.height, m.sx * size.width, m.sy * size.height, size.width, size.height)
  })

  return null
}
