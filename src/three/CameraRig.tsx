import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { view } from '../lib/scenes'

type Key = {
  pos: [number, number, number]
  look: [number, number, number]
  posEnd?: [number, number, number]
  lookEnd?: [number, number, number]
  fov?: number
}

/**
 * One camera for the whole film. Each scene has an entry framing and an exit
 * framing. Together they form a single path, so the camera moves with one
 * constant speed and never stops at a scene border.
 */
const KEYS: Key[] = [
  // 01 birth of the wordmark
  { pos: [0, 0, 6.4], look: [0, 0, 0], posEnd: [0, 0.02, 5.9], fov: 36 },
  // 02 inside the letter
  { pos: [0.25, 0.5, 8.4], look: [0.25, 0.25, 0], posEnd: [0.2, 0.5, 5.6], lookEnd: [0.2, 0.3, -1], fov: 44 },
  // 03 meaning
  { pos: [0, 0.05, 7.6], look: [0, 0, 0], posEnd: [0, 0.1, 7.1], fov: 34 },
  // 04 thread: close on one thread, then far enough back to read the weave
  { pos: [0.02, 0.04, 2.45], look: [0, 0, 0], posEnd: [0.1, 0.14, 3.45], lookEnd: [0, 0.02, 0], fov: 42 },
  // 05 fabric
  { pos: [1.3, 0.5, 4.7], look: [0.05, 0.05, 0], posEnd: [0.6, 1.3, 3.2], lookEnd: [0, -0.3, 0], fov: 38 },
  // 06 shirt takes shape
  { pos: [0, 0.12, 4.05], look: [0, 0.08, 0], posEnd: [0.42, 0.14, 3.85], fov: 34 },
  // 07 detail
  { pos: [0.34, 0.44, 1.95], look: [0.06, 0.28, 0.18], posEnd: [0.02, 0.36, 1.68], lookEnd: [0.0, 0.28, 0.2], fov: 34 },
  // 08 human
  { pos: [-1.9, 0.2, 4.1], look: [0, -0.05, 0], posEnd: [2.15, 0.7, 3.4], lookEnd: [0, 0.25, 0], fov: 34 },
  // 09 more than clothing
  { pos: [0, 0.25, 8.4], look: [0, 0.1, 0], posEnd: [-0.7, 0.3, 7.9], fov: 32 },
  // 10 different perspectives
  { pos: [0, 0.08, 7.4], look: [0, 0, 0], posEnd: [0.8, 0.15, 7.0], fov: 33 },
  // 11 collection reveal: close on one shirt, then a long pull back
  { pos: [0.28, 0.84, 4.2], look: [0, 0.7, 0.3], posEnd: [0, 0.5, 11.2], lookEnd: [0, 0.22, 0], fov: 36 },
  // 12 your choice
  { pos: [-0.6, 0.05, 5.0], look: [-0.15, 0, 0], posEnd: [1.7, 0.35, 3.6], lookEnd: [0.1, 0.05, 0], fov: 34 },
  // 13 doorway
  { pos: [0, 0.95, 10.4], look: [0, 0.9, 0], posEnd: [0, 1.0, 5.2], lookEnd: [0, 1.05, 0], fov: 40 },
  // 14 showroom: picks up where the threshold left the camera, then settles
  { pos: [0, 1.45, 6.8], look: [0, 1.02, 0], posEnd: [0, 1.42, 6.3], fov: 42 },
  // 15 memory: pull back through the threshold room to the full collection
  { pos: [0, 0.9, 8.0], look: [0, -0.1, -0.6], posEnd: [-0.7, 1.0, 8.7], lookEnd: [0, -0.2, -0.6], fov: 40 },
]

const reducedMotion =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function jitter(a: THREE.Vector3[], v: THREE.Vector3) {
  // two equal neighbours break a centripetal curve, so nudge the copy
  const p = v.clone()
  const last = a[a.length - 1]
  if (last && last.distanceToSquared(p) < 1e-8) p.z += 0.001
  a.push(p)
}

export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)

  const { path, lookPath } = useMemo(() => {
    const pts: THREE.Vector3[] = []
    const looks: THREE.Vector3[] = []
    KEYS.forEach((k) => {
      jitter(pts, new THREE.Vector3(...k.pos))
      jitter(looks, new THREE.Vector3(...k.look))
      jitter(pts, new THREE.Vector3(...(k.posEnd ?? k.pos)))
      jitter(looks, new THREE.Vector3(...(k.lookEnd ?? k.look)))
    })
    return {
      path: new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5),
      lookPath: new THREE.CatmullRomCurve3(looks, false, 'centripetal', 0.5),
    }
  }, [])

  const pos = useRef(new THREE.Vector3(...KEYS[0].pos))
  const look = useRef(new THREE.Vector3(...KEYS[0].look))
  const fov = useRef(KEYS[0].fov ?? 38)
  const tmpPos = useMemo(() => new THREE.Vector3(), [])
  const tmpLook = useMemo(() => new THREE.Vector3(), [])
  const offset = useMemo(() => new THREE.Vector3(), [])

  // Filming a wide composition on a tall screen needs distance, not a distorted
  // depth. Move back along the line of sight and the subject stays centred.
  const fit = useMemo(() => {
    const aspect = size.width / Math.max(size.height, 1)
    return aspect < 1.15 ? Math.min(1.9, 1.16 / Math.pow(aspect, 0.62)) : 1
  }, [size.width, size.height])

  useEffect(() => {
    camera.near = 0.05
    camera.far = 80
    camera.updateProjectionMatrix()
  }, [camera])

  useFrame((_, delta) => {
    const n = KEYS.length
    const index = Math.min(view.index, n - 1)
    const local = Math.min(Math.max(view.local, 0), 1)

    // Each scene holds its own shot for most of its length. The last part of
    // the scene carries the camera to the next framing, so the change of shot
    // is a move, never a cut. The two share the same point, so it stays smooth.
    // 34% of each scene is the move. On a 900px shot that is ~2.4s of scroll
    // travel, which is the transition contract: no cuts, no snapping.
    const TAIL = 0.34
    let p: number
    if (index === n - 1) {
      p = 2 * index + local
    } else {
      const s = local < 1 - TAIL ? (local / (1 - TAIL)) : 1 + (local - (1 - TAIL)) / TAIL
      p = 2 * index + s
    }
    const u = Math.min(1, p / (2 * n - 1))
    path.getPoint(u, tmpPos)
    lookPath.getPoint(u, tmpLook)

    if (fit !== 1) {
      offset.copy(tmpPos).sub(tmpLook).multiplyScalar(fit)
      tmpPos.copy(tmpLook).add(offset)
    }

    // a faint breath, so the camera never feels locked to a rail
    if (!reducedMotion) {
      const t = performance.now() * 0.001
      tmpPos.x += Math.sin(t * 0.21) * 0.018
      tmpPos.y += Math.cos(t * 0.17) * 0.014
    }

    // a light damp keeps scroll noise out; the path already carries the easing
    const damp = 1 - Math.exp(-delta * 8)
    pos.current.lerp(tmpPos, damp)
    look.current.lerp(tmpLook, damp)

    camera.position.copy(pos.current)
    camera.lookAt(look.current)

    const targetFov = KEYS[Math.min(view.index, n - 1)].fov ?? 38
    if (Math.abs(fov.current - targetFov) > 0.02) {
      fov.current = THREE.MathUtils.lerp(fov.current, targetFov, 1 - Math.exp(-delta * 4))
      camera.fov = fov.current
      camera.updateProjectionMatrix()
    }
  })

  return null
}
