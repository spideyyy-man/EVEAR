import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { still } from './air'
import { CINEMATIC_COUNT, clamp01, easeCamera, view } from '../lib/scenes'

type Key = {
  pos: [number, number, number]
  look: [number, number, number]
  posEnd: [number, number, number]
  lookEnd: [number, number, number]
  fov: number
  fovEnd?: number
}

const KEYS: Key[] = [
  // 00 Story opening: Wide-angle tunnel fly-through (fov 54 -> 44)
  {
    pos: [0, -0.14, 7.2],
    look: [0, -0.02, -16.0],
    posEnd: [0, 0.04, 5.6],
    lookEnd: [0, 0.16, 0],
    fov: 54,
    fovEnd: 44,
  },
  // 01 EVER logo: Monumental chamber reveal (0.00..0.65) + banked exit toward emerging yarn (0.65..1.00)
  {
    pos: [0, 0.04, 5.6],
    look: [0, 0.16, 0],
    posEnd: [0, 0.06, 4.95],
    lookEnd: [0, 0.18, 0],
    fov: 44,
    fovEnd: 38,
  },
  // 02 Thread & weaving: Banked unraveling -> level macro 45deg loom
  {
    pos: [1.35, -0.12, 4.15],
    look: [0.55, -0.04, 0],
    posEnd: [0.0, 0.04, 3.05],
    lookEnd: [0.0, 0.04, 0],
    fov: 38,
    fovEnd: 34,
  },
  // 03 Fabric reveal
  {
    pos: [0.0, 0.04, 3.05],
    look: [0.0, 0.04, 0],
    posEnd: [0.0, 0.05, 3.65],
    lookEnd: [0.0, 0.05, 0],
    fov: 34,
    fovEnd: 36,
  },
  // 04 Shirt formation
  {
    pos: [0.0, 0.05, 3.65],
    look: [0.0, 0.05, 0],
    posEnd: [0.0, 0.04, 4.1],
    lookEnd: [0.0, 0.04, 0],
    fov: 36,
    fovEnd: 38,
  },
  // 05 Shirt presentation: Regal 3/4 editorial portrait arc
  {
    pos: [0.0, 0.04, 4.1],
    look: [0.0, 0.04, 0],
    posEnd: [0.22, 0.08, 3.92],
    lookEnd: [0.0, 0.06, 0],
    fov: 38,
    fovEnd: 35,
  },
  // 06 Collection arrival
  {
    pos: [0.22, 0.08, 3.92],
    look: [0.0, 0.06, 0],
    posEnd: [0, 0.16, 7.65],
    lookEnd: [0, 0.1, -0.25],
    fov: 35,
    fovEnd: 40,
  },
  // 07 Store entrance -> exact handoff to Showroom OVERVIEW_START_POS [0, 0.14, 3.35] (fov 40)
  {
    pos: [0, 0.16, 7.65],
    look: [0, 0.1, -0.25],
    posEnd: [0, 0.14, 3.35],
    lookEnd: [0, 0.1, -3.52],
    fov: 40,
    fovEnd: 40,
  },
  // 08 3D showroom (owned by Showroom.tsx during 8.00..8.98)
  { pos: [0, 0.14, 3.35], look: [0, 0.1, -3.52], posEnd: [0, 0.18, 3.65], lookEnd: [0, 0.08, -3.52], fov: 40 },
  // 09 Final ending: smooth transition from Showroom exit into composed portrait frame
  {
    pos: [0, 0.14, 3.55],
    look: [0, 0.06, 0],
    posEnd: [0, 0.08, 4.45],
    lookEnd: [0, 0.02, 0],
    fov: 40,
    fovEnd: 36,
  },
]

function hermite(v0: number, d0: number, v1: number, d1: number, h: number, s: number) {
  const s2 = s * s
  const s3 = s2 * s
  return (
    (2 * s3 - 3 * s2 + 1) * v0 +
    (s3 - 2 * s2 + s) * h * d0 +
    (-2 * s3 + 3 * s2) * v1 +
    (s3 - s2) * h * d1
  )
}

function lerpTuple(
  out: THREE.Vector3,
  a: [number, number, number],
  b: [number, number, number],
  t: number,
) {
  out.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)
}

export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)

  const tmpPos = useMemo(() => new THREE.Vector3(), [])
  const tmpLook = useMemo(() => new THREE.Vector3(), [])
  const offset = useMemo(() => new THREE.Vector3(), [])

  const pointerTarget = useRef({ x: 0, y: 0 })
  const pointerSmooth = useRef({ x: 0, y: 0 })

  const fit = useMemo(() => {
    const aspect = size.width / Math.max(size.height, 1)
    return aspect < 1.15 ? Math.min(1.9, 1.16 / Math.pow(aspect, 0.62)) : 1
  }, [size.width, size.height])

  useEffect(() => {
    camera.near = 0.05
    camera.far = 95
    camera.updateProjectionMatrix()
  }, [camera])

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const nx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1
      const ny = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1
      pointerTarget.current.x = THREE.MathUtils.clamp(nx, -1, 1)
      pointerTarget.current.y = THREE.MathUtils.clamp(-ny, -1, 1)
    }
    const onPointerLeave = () => {
      pointerTarget.current.x = 0
      pointerTarget.current.y = 0
    }
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerleave', onPointerLeave, { passive: true })
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerleave', onPointerLeave)
    }
  }, [])

  useFrame((_, delta) => {
    const progress = THREE.MathUtils.clamp(view.progress, 0, CINEMATIC_COUNT)
    if (progress >= 8.0 && progress < 8.98) {
      // Showroom.tsx owns the interactive gallery & inspection camera directly
      return
    }

    // Damped mouse parallax (±0.14 XY in tunnel/chamber, smoothly attenuated afterward)
    const damp = 1 - Math.exp(-5.5 * Math.min(delta, 0.05))
    pointerSmooth.current.x += (pointerTarget.current.x - pointerSmooth.current.x) * damp
    pointerSmooth.current.y += (pointerTarget.current.y - pointerSmooth.current.y) * damp

    const i = progress >= 8.98 ? 9 : Math.min(Math.floor(progress), CINEMATIC_COUNT - 1)
    const l = clamp01(progress - i)
    const curr = KEYS[i]
    const next = KEYS[Math.min(i + 1, CINEMATIC_COUNT - 1)]

    let targetFov = curr.fov
    let rollRad = 0

    if (i === 0) {
      // Scene 00: Wide-angle tunnel fly-through (fov 54 -> 44, subtle roll 0 -> -3.2deg -> 0)
      const kPos = easeCamera(l)
      const kLook = easeCamera(clamp01((l - 0.35) / 0.65))
      lerpTuple(tmpPos, curr.pos, curr.posEnd, kPos)
      lerpTuple(tmpLook, curr.look, curr.lookEnd, kLook)
      targetFov = THREE.MathUtils.lerp(curr.fov, curr.fovEnd ?? next.fov, kPos)
      rollRad = -THREE.MathUtils.degToRad(3.2) * Math.sin(l * Math.PI)
    } else if (i === 1) {
      // Scene 01: Monumental chamber reveal (0.00..0.65) + banked exit toward yarn (0.65..1.00)
      if (l <= 0.65) {
        const k = easeCamera(l / 0.65)
        lerpTuple(tmpPos, curr.pos, curr.posEnd, k)
        lerpTuple(tmpLook, curr.look, curr.lookEnd, k)
        targetFov = THREE.MathUtils.lerp(curr.fov, curr.fovEnd ?? 38, k)
        rollRad = 0
      } else {
        const bankU = (l - 0.65) / 0.35
        const k = easeCamera(bankU)
        lerpTuple(tmpPos, curr.posEnd, next.pos, k)
        lerpTuple(tmpLook, curr.lookEnd, next.look, k)
        targetFov = THREE.MathUtils.lerp(curr.fovEnd ?? 38, next.fov, k)
        rollRad = -THREE.MathUtils.degToRad(3.5) * Math.sin(bankU * Math.PI)
      }
    } else if (i === 2) {
      // Scene 02: [1.35, -0.12, 4.15] -> [0.30, 0.08, 3.50] (-4.5deg editorial roll) -> [0, 0.04, 3.05] (fov 38 -> 34)
      if (l <= 0.3) {
        const u = l / 0.3
        const k = easeCamera(u)
        lerpTuple(tmpPos, curr.pos, [0.3, 0.08, 3.5], k)
        lerpTuple(tmpLook, curr.look, [0.06, 0.04, 0], k)
        targetFov = THREE.MathUtils.lerp(curr.fov, 36.2, k)
        rollRad = -THREE.MathUtils.degToRad(4.5) * Math.sin(u * Math.PI)
      } else {
        const k = easeCamera((l - 0.3) / 0.7)
        lerpTuple(tmpPos, [0.3, 0.08, 3.5], curr.posEnd, k)
        lerpTuple(tmpLook, [0.06, 0.04, 0], curr.lookEnd, k)
        targetFov = THREE.MathUtils.lerp(36.2, curr.fovEnd ?? 34, k)
      }
    } else if (i === 3) {
      // Scene 03: [0, 0.04, 3.05] -> [-0.12, 0.06, 3.45] -> [0, 0.05, 3.65] (fov 34 -> 36)
      if (l <= 0.45) {
        const k = easeCamera(l / 0.45)
        lerpTuple(tmpPos, curr.pos, [-0.12, 0.06, 3.45], k)
        lerpTuple(tmpLook, curr.look, [-0.03, 0.05, 0], k)
        targetFov = THREE.MathUtils.lerp(curr.fov, 35.2, k)
      } else {
        const k = easeCamera((l - 0.45) / 0.55)
        lerpTuple(tmpPos, [-0.12, 0.06, 3.45], curr.posEnd, k)
        lerpTuple(tmpLook, [-0.03, 0.05, 0], curr.lookEnd, k)
        targetFov = THREE.MathUtils.lerp(35.2, curr.fovEnd ?? 36, k)
      }
    } else if (i === 4) {
      // Scene 04: [0, 0.05, 3.65] -> [0, 0.04, 4.10] (0.00..0.85) -> hold settled (0.85..1.00) (fov 36 -> 38)
      if (l <= 0.85) {
        const k = easeCamera(l / 0.85)
        lerpTuple(tmpPos, curr.pos, curr.posEnd, k)
        lerpTuple(tmpLook, curr.look, curr.lookEnd, k)
        targetFov = THREE.MathUtils.lerp(curr.fov, curr.fovEnd ?? 38, k)
      } else {
        tmpPos.set(...curr.posEnd)
        tmpLook.set(...curr.lookEnd)
        targetFov = curr.fovEnd ?? 38
      }
    } else if (i === 5) {
      // Scene 05: Regal 3/4 editorial portrait arc [0, 0.04, 4.10] -> [-0.52, 0.12, 4.02] -> [0.22, 0.08, 3.92] (fov 38 -> 35)
      if (l <= 0.48) {
        const k = easeCamera(l / 0.48)
        lerpTuple(tmpPos, curr.pos, [-0.52, 0.12, 4.02], k)
        lerpTuple(tmpLook, curr.look, [0, 0.05, 0], k)
        targetFov = THREE.MathUtils.lerp(curr.fov, 36.4, k)
      } else {
        const k = easeCamera((l - 0.48) / 0.52)
        lerpTuple(tmpPos, [-0.52, 0.12, 4.02], curr.posEnd, k)
        lerpTuple(tmpLook, [0, 0.05, 0], curr.lookEnd, k)
        targetFov = THREE.MathUtils.lerp(36.4, curr.fovEnd ?? 35, k)
      }
    } else if (i === 6) {
      // Scene 06: 0.00..0.32 pull back [0.22, 0.08, 3.92] -> [0, 0.16, 7.65] (fov 35 -> 40), then hold settled
      if (l <= 0.32) {
        const k = easeCamera(l / 0.32)
        lerpTuple(tmpPos, curr.pos, curr.posEnd, k)
        lerpTuple(tmpLook, curr.look, curr.lookEnd, k)
        targetFov = THREE.MathUtils.lerp(curr.fov, curr.fovEnd ?? 40, k)
      } else {
        tmpPos.set(...curr.posEnd)
        tmpLook.set(...curr.lookEnd)
        targetFov = curr.fovEnd ?? 40
      }
    } else if (i === 7) {
      // Scene 07: pull back behind monolithic portal (0.00..0.34), then glide C1-smoothly through portal into Showroom
      if (l <= 0.34) {
        const k = easeCamera(l / 0.34)
        lerpTuple(tmpPos, curr.pos, [0, 0.34, 11.2], k)
        lerpTuple(tmpLook, curr.look, [0, 0.32, -2.0], k)
        targetFov = 40
      } else {
        let camY: number
        let camZ: number
        if (l <= 0.62) {
          const h = 0.28
          const s = (l - 0.34) / h
          camY = hermite(0.34, 0, 0.24, -0.24, h, s)
          camZ = hermite(11.2, 0, 7.6, -13.8, h, s)
        } else if (l <= 0.84) {
          const h = 0.22
          const s = (l - 0.62) / h
          camY = hermite(0.24, -0.24, 0.17, -0.2, h, s)
          camZ = hermite(7.6, -13.8, 4.6, -11.2, h, s)
        } else {
          const h = 0.16
          const s = clamp01((l - 0.84) / h)
          camY = hermite(0.17, -0.2, 0.14, 0, h, s)
          camZ = hermite(4.6, -11.2, 3.35, 0, h, s)
        }
        const u = easeCamera(clamp01((l - 0.34) / 0.66))
        tmpPos.set(0, camY, camZ)
        lerpTuple(tmpLook, [0, 0.32, -2.0], curr.lookEnd, u)
        targetFov = 40 + 4 * Math.sin(u * Math.PI)
      }
    } else if (i === 9) {
      // Scene 09: Smooth transition from Showroom exit (z = 3.55, fov 40) into composed portrait frame (fov 36)
      const k = easeCamera(clamp01(l / 0.55))
      lerpTuple(tmpPos, curr.pos, curr.posEnd, k)
      lerpTuple(tmpLook, curr.look, curr.lookEnd, k)
      targetFov = THREE.MathUtils.lerp(curr.fov, curr.fovEnd ?? 36, k)
    } else if (i < CINEMATIC_COUNT - 1) {
      if (l < 0.75) {
        const k = easeCamera(l / 0.75)
        lerpTuple(tmpPos, curr.pos, curr.posEnd, k)
        lerpTuple(tmpLook, curr.look, curr.lookEnd, k)
      } else {
        const k = easeCamera((l - 0.75) / 0.25)
        lerpTuple(tmpPos, curr.posEnd, next.pos, k)
        lerpTuple(tmpLook, curr.lookEnd, next.look, k)
        targetFov = THREE.MathUtils.lerp(curr.fov, next.fov, k)
      }
    } else {
      const k = easeCamera(l)
      lerpTuple(tmpPos, curr.pos, curr.posEnd, k)
      lerpTuple(tmpLook, curr.look, curr.lookEnd, k)
    }

    // Apply subtle parallax (±0.14 XY) in tunnel & chamber scenes, fading cleanly to 0 before Scene 02
    const parallaxStrength = 1 - clamp01((progress - 1.55) / 0.45)
    if (parallaxStrength > 0.001 && !still()) {
      const px = pointerSmooth.current.x * 0.14 * parallaxStrength
      const py = pointerSmooth.current.y * 0.14 * parallaxStrength
      tmpPos.x += px
      tmpPos.y += py
      tmpLook.x += px * 0.28
      tmpLook.y += py * 0.28
    }

    if (fit !== 1) {
      offset.copy(tmpPos).sub(tmpLook).multiplyScalar(fit)
      tmpPos.copy(tmpLook).add(offset)
    }

    camera.position.copy(tmpPos)
    camera.lookAt(tmpLook)
    if (Math.abs(rollRad) > 1e-5) {
      camera.rotateZ(rollRad)
    }

    if (Math.abs(camera.fov - targetFov) > 0.01) {
      camera.fov = targetFov
      camera.updateProjectionMatrix()
    }
  })

  return null
}
