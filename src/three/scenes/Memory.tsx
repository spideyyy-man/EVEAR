import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Shirt } from '../Shirt'
import { PRODUCTS } from '../../lib/products'
import { smooth } from '../../lib/glyphs'
import { view } from '../../lib/scenes'
import { useNarrowView } from '../useNarrowView'

/**
 * Scene 15 — the memory. The story closes where it began.
 *
 *   0.00–0.35  one thread crosses the frame, left to right
 *   0.30–0.75  the hero shirt and five more arrive around it, staggered
 *   0.70–1.00  the collection settles still, like a campaign photograph
 *
 * The thread is the same accent thread from the opening. It connects the
 * first frame to the last, and it is the only thing here that moves on its
 * own at the end.
 */
export function Memory() {
  const narrow = useNarrowView()
  const thread = useRef<THREE.Mesh>(null)
  const group = useRef<THREE.Group>(null)
  const refs = useRef<(THREE.Group | null)[]>([])

  const threadGeo = useMemo(() => {
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 140; i++) {
      const t = i / 140
      pts.push(
        new THREE.Vector3(
          -4.6 + t * 9.2,
          Math.sin(t * 5.2) * 0.34 + Math.sin(t * 1.6) * 0.08,
          Math.cos(t * 4.1) * 0.16,
        ),
      )
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.35)
    return new THREE.TubeGeometry(curve, 220, 0.011, 8, false)
  }, [])

  const threadMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#9b8061',
        roughness: 0.32,
        metalness: 0.1,
        sheen: 1,
        sheenRoughness: 0.35,
        sheenColor: new THREE.Color('#c4b09a'),
        transparent: true,
        opacity: 1,
      }),
    [],
  )

  // Final composition: hero centre and forward, the collection behind and
  // around it, at campaign-photograph distances.
  const final = [
    { pos: [-3.0, -1.32, -2.2] as [number, number, number], rot: 0.3, scale: 1.02 },
    { pos: [-1.7, -1.28, -1.0] as [number, number, number], rot: 0.14, scale: 1.1 },
    { pos: [-0.65, -1.25, -0.25] as [number, number, number], rot: 0.06, scale: 1.16 },
    { pos: [0.4, -1.28, 0.55] as [number, number, number], rot: -0.04, scale: 1.28 },
    { pos: [1.6, -1.26, -0.45] as [number, number, number], rot: -0.16, scale: 1.12 },
    { pos: [2.95, -1.32, -1.9] as [number, number, number], rot: -0.32, scale: 1.05 },
  ]

  // Entrance: from above the frame, converging to the final row. Above is the
  // only way that never crosses another garment or leaves the floor plane.
  const from = [
    { x: -5.4, y: 1.9, z: -2.4 },
    { x: -3.4, y: 2.3, z: -1.1 },
    { x: -1.2, y: 2.5, z: -0.2 },
    { x: 0.9, y: 2.6, z: 0.7 },
    { x: 3.0, y: 2.4, z: -0.4 },
    { x: 5.2, y: 2.0, z: -2.1 },
  ]

  useFrame((state) => {
    const l = view.local
    const t = state.clock.elapsedTime

    // The thread: enters, settles above the garments, then rests.
    if (thread.current) {
      const travel = smooth(0, 0.4, l)
      const rest = smooth(0.75, 1, l)
      thread.current.position.x = -1.2 * (1 - travel)
      thread.current.position.y = 2.42 - travel * 0.18 + (1 - rest) * Math.sin(t * 0.6) * 0.015
      thread.current.rotation.z = (1 - travel) * 0.22 + Math.sin(t * 0.5) * 0.006 * (1 - rest)
      threadMat.opacity = 0.25 + 0.75 * smooth(0, 0.12, l)
    }

    if (group.current) {
      group.current.rotation.y = Math.sin(t * 0.08) * 0.02 * (1 - smooth(0.7, 1, l))
    }

    // Each garment arrives on its own path, then stands still.
    refs.current.forEach((g, i) => {
      if (!g) return
      const at = final[i]
      const st = 0.22 + i * 0.065
      const e = smooth(st, st + 0.24, l)
      const ease = 1 - Math.pow(1 - e, 3)
      const fr = from[i]
      const arc = Math.sin(ease * Math.PI) * 0.55
      g.position.set(
        THREE.MathUtils.lerp(fr.x, at.pos[0], ease),
        THREE.MathUtils.lerp(fr.y, at.pos[1], ease) + arc,
        THREE.MathUtils.lerp(fr.z, at.pos[2], ease),
      )
      g.rotation.y = THREE.MathUtils.lerp(at.rot * 2.6, at.rot, ease)
      const settle = 1 - Math.abs(Math.sin(e * Math.PI)) * 0.02
      g.scale.setScalar(at.scale * (0.78 + 0.22 * ease) * settle)
      g.visible = e > 0.002
    })
  })

  return (
    <group scale={narrow ? 0.66 : 1}>
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 4.5, 5]} intensity={2.6} color="#f2efe8" castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} />
      <directionalLight position={[-4, 1.2, 3.5]} intensity={1.0} color="#d5cabb" />
      <pointLight position={[0, 2.6, 2.5]} intensity={10} color="#f2efe8" distance={18} />

      {/* warm sand walls: the room is bright now, no black anywhere */}
      <mesh position={[0, 0.8, -4.6]} receiveShadow>
        <planeGeometry args={[26, 12]} />
        <meshStandardMaterial color="#d5cabb" roughness={0.95} />
      </mesh>
      <mesh position={[0, -1.55, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[34, 22]} />
        <meshStandardMaterial color="#d5cabb" roughness={0.6} metalness={0.08} />
      </mesh>
      {[-6.5, 6.5].map((x) => (
        <mesh
          key={x}
          position={[x, 0.8, -1.2]}
          rotation={[0, x < 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
          receiveShadow
        >
          <planeGeometry args={[9, 12]} />
          <meshStandardMaterial color="#d5cabb" roughness={0.95} />
        </mesh>
      ))}

      <mesh ref={thread} geometry={threadGeo} material={threadMat} position={[-1.2, 1.55, 0.4]} />

      <group ref={group}>
        {PRODUCTS.map((p, i) => (
          <group
            key={p.slug}
            ref={(el) => {
              refs.current[i] = el
            }}
            position={final[i].pos}
            rotation={[0, final[i].rot, 0]}
          >
            <Shirt
              colour={p.colours[[0, 1, 0, 1, 2, 1][i] % p.colours.length].hex}
              silhouette={p.silhouette}
              sway={0.25}
              scale={1}
              mark={i % 2 === 0}
            />
          </group>
        ))}
      </group>
    </group>
  )
}
