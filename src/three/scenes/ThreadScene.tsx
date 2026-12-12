import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { smooth } from '../../lib/glyphs'
import { view } from '../../lib/scenes'

/**
 * Scene 04 — one thread becomes cloth.
 *
 *   0.00–0.26  a single thread travels in from the left and twists
 *   0.26–0.74  the rest join one at a time: warp falls from above, weft
 *              slides in from the side, each on its own timing
 *   0.74–1.00  the grid locks together and turns towards the angle that the
 *              cloth scene starts from
 *
 * The cloth is made of the threads themselves, so the surface appears without
 * a flat panel underneath it. Every strand is a fixed geometry that only moves
 * its group, so the scene costs almost nothing per frame.
 */

const PER_AXIS = 17
const SPAN = 1.05 // half width and half height of the finished weave

const ease = (t: number) => t * t * (3 - 2 * t)

type Strand = {
  geometry: THREE.BufferGeometry
  from: [number, number, number]
  to: [number, number, number]
  start: number
  spin: number
}

function strandGeometry(vertical: boolean): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= 6; i++) {
    const t = i / 6
    const a = -SPAN + t * SPAN * 2
    const wobble = Math.sin(t * Math.PI * 2) * 0.009
    pts.push(
      vertical
        ? new THREE.Vector3(wobble, a, Math.sin(t * Math.PI) * 0.008)
        : new THREE.Vector3(a, wobble, Math.sin(t * Math.PI) * 0.008),
    )
  }
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.3)
  return new THREE.TubeGeometry(curve, 12, 0.023, 6, false)
}

export function ThreadScene() {
  const weave = useRef<THREE.Group>(null)
  const thread = useRef<THREE.Group>(null)
  const strands = useRef<(THREE.Group | null)[]>([])

  const { main, strands: strandList } = useMemo(() => {
    // the first thread: a long, slow twist that crosses the whole frame
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 120; i++) {
      const t = i / 120
      pts.push(
        new THREE.Vector3(
          -2.5 + t * 5.0,
          Math.sin(t * 6.4) * 0.2 + Math.sin(t * 2.0) * 0.05,
          Math.cos(t * 4.6) * 0.12,
        ),
      )
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.35)
    const main = new THREE.TubeGeometry(curve, 200, 0.014, 8, false)

    const vertical = strandGeometry(true)
    const horizontal = strandGeometry(false)
    const list: Strand[] = []

    // warp: each vertical thread falls from above to its own place, left to right
    for (let i = 0; i < PER_AXIS; i++) {
      const k = i / (PER_AXIS - 1)
      const x = -SPAN + k * SPAN * 2
      const z = (i % 2 === 0 ? 1 : -1) * 0.006
      list.push({
        geometry: vertical,
        from: [x, 1.55 + (i % 4) * 0.16, z],
        to: [x, 0, z],
        start: 0.27 + k * 0.2,
        spin: (i % 2 === 0 ? 1 : -1) * (0.14 + k * 0.08),
      })
    }
    // weft: each horizontal thread slides in from the left, bottom to top
    for (let i = 0; i < PER_AXIS; i++) {
      const k = i / (PER_AXIS - 1)
      const y = -SPAN + k * SPAN * 2
      const z = (i % 2 === 0 ? -1 : 1) * 0.012
      list.push({
        geometry: horizontal,
        from: [-1.85 - (i % 4) * 0.16, y, z],
        to: [0, y, z],
        start: 0.38 + k * 0.2,
        spin: (i % 2 === 0 ? -1 : 1) * (0.12 + k * 0.06),
      })
    }
    return { main, strands: list }
  }, [])

  const silk = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#9b8061',
        roughness: 0.26,
        metalness: 0.14,
        sheen: 1,
        sheenRoughness: 0.3,
        sheenColor: new THREE.Color('#f2efe8'),
        clearcoat: 0.3,
        clearcoatRoughness: 0.4,
        transparent: true,
      }),
    [],
  )

  const strandMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#b9ae9c',
        roughness: 0.52,
        metalness: 0.04,
        sheen: 0.9,
        sheenRoughness: 0.35,
        sheenColor: new THREE.Color('#f2efe8'),
      }),
    [],
  )

  useFrame((state) => {
    const l = view.local
    const t = state.clock.elapsedTime

    // beat one: the single thread crosses the frame, then gives way
    if (thread.current) {
      const travel = ease(smooth(0, 0.26, l))
      thread.current.position.x = -2.7 * (1 - travel)
      thread.current.position.y = 0.02 + Math.sin(t * 0.7) * 0.016
      thread.current.rotation.z = Math.sin(t * 0.55) * 0.025 + (1 - travel) * 0.3
    }
    silk.opacity = 0.2 + 0.8 * smooth(0, 0.1, l) - smooth(0.34, 0.58, l)

    // beat two: each thread joins on its own timing
    strands.current.forEach((g, i) => {
      if (!g) return
      const s = strandList[i]
      const e = ease(smooth(s.start, s.start + 0.2, l))
      g.visible = e > 0.002
      g.position.set(
        THREE.MathUtils.lerp(s.from[0], s.to[0], e),
        THREE.MathUtils.lerp(s.from[1], s.to[1], e),
        THREE.MathUtils.lerp(s.from[2], s.to[2], e),
      )
      // the thread drops straight once it lands; only the last part of the
      // fall keeps a small settle, so the grid never looks tangled
      g.rotation.z = s.spin * Math.max(0, 0.45 - e) * 0.6
      g.scale.setScalar(0.8 + 0.2 * e)
    })

    // beat three: the grid locks and turns to the angle the cloth shot starts on
    const r = smooth(0.7, 0.98, l)
    if (weave.current) {
      weave.current.rotation.y = -0.5 + r * 1.1
      weave.current.rotation.x = 0.18 - r * 0.4
      weave.current.rotation.z = r * 0.1
      weave.current.scale.setScalar(0.9 + r * 0.1)
    }
  })

  return (
    <group>
      <ambientLight intensity={0.55} />
      <directionalLight position={[-2.4, 2.8, 3.4]} intensity={2.2} color="#f2efe8" />
      <directionalLight position={[3, 1.2, 2]} intensity={0.7} color="#e8e3d9" />

      <group ref={thread}>
        <mesh geometry={main} material={silk} />
      </group>

      <group ref={weave}>
        {strandList.map((s, i) => (
          <group
            key={i}
            ref={(el) => {
              strands.current[i] = el
            }}
            position={s.from}
          >
            <mesh geometry={s.geometry} material={strandMat} />
          </group>
        ))}
      </group>
    </group>
  )
}
