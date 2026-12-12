import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Mannequin, Shirt } from '../Shirt'
import { PRODUCTS } from '../../lib/products'
import { smooth } from '../../lib/glyphs'
import { view } from '../../lib/scenes'

const ivory = PRODUCTS[0].colours[0].hex

/**
 * Scene 06 — the woven panel stands up and becomes a shirt.
 * The cloth fades in flat, then the sleeves and body take their shape, with a
 * small settle at the end.
 */
export function ShapeScene() {
  const group = useRef<THREE.Group>(null)
  useFrame(() => {
    const l = view.local
    if (!group.current) return
    const form = smooth(0.06, 0.66, l)
    const appear = smooth(0, 0.34, l)
    const settle = smooth(0.66, 0.92, l)

    // It arrives as a small, folded mass of cloth and opens into the shirt.
    group.current.scale.setScalar(0.64 + form * 0.36 + (1 - settle) * 0.01)
    group.current.rotation.y = -0.3 + l * 0.5
    group.current.rotation.x = (1 - form) * 0.7
    group.current.position.y = -0.62 - (1 - form) * 0.12

    group.current.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      mats.forEach((mat) => {
        const m = mat as THREE.MeshStandardMaterial
        m.transparent = true
        m.opacity = appear
        m.depthWrite = appear > 0.96
      })
    })
  })

  return (
    <group>
      {/* key from the left, so the right sleeve sits in shade and its edge
          stays visible against the pale room. No light faces the camera. */}
      <ambientLight intensity={0.42} />
      <directionalLight position={[-3.0, 3.2, 3.2]} intensity={3.2} color="#f2efe8" castShadow />
      <directionalLight position={[3.2, 1.0, 2.2]} intensity={0.85} color="#d5cabb" />
      <directionalLight position={[0, 1.0, 4.6]} intensity={0.35} color="#f2efe8" />
      {/* rim from behind keeps the shoulder line clear of the wall */}
      <directionalLight position={[-2.4, 2.8, -2.8]} intensity={2.0} color="#f2efe8" />
      <directionalLight position={[2.8, 0.8, -1.6]} intensity={0.8} color="#d5cabb" />
      <pointLight position={[0, 0.95, 2.3]} intensity={2.0} color="#f2efe8" distance={7} />
      <group ref={group} position={[0, -0.56, 0]}>
        <Shirt colour={ivory} sway={0.9} />
      </group>
      <Backdrop />
    </group>
  )
}

/** Scene 07 — macro details: collar, buttons, stitching. */
export function DetailScene() {
  const group = useRef<THREE.Group>(null)
  useFrame(() => {
    const l = view.local
    if (!group.current) return
    group.current.rotation.y = -0.22 + l * 0.2
    group.current.position.x = Math.sin(l * Math.PI) * 0.03
  })

  return (
    <group>
      <ambientLight intensity={0.3} />
      <directionalLight position={[1.6, 2.4, 2.2]} intensity={1.8} color="#f2efe8" castShadow />
      <pointLight position={[-1.2, 1.1, 0.8]} intensity={1.2} color="#d5cabb" />
      <directionalLight position={[0, -2, 1]} intensity={0.5} color="#ffffff" />

      <group ref={group} position={[0, -0.78, 0]}>
        <Shirt colour={ivory} sway={0.12} mark />
      </group>
    </group>
  )
}

/** Scene 08 — worn by a figure. The camera follows the silhouette front to side. */
export function HumanScene() {
  const group = useRef<THREE.Group>(null)
  const archMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#454139', roughness: 0.72, metalness: 0.22 }),
    [],
  )
  const archEdge = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#777a65', roughness: 0.4, metalness: 0.8 }),
    [],
  )
  useFrame((state) => {
    if (!group.current) return
    const t = state.clock.elapsedTime
    group.current.rotation.y = Math.sin(t * 0.12) * 0.04
    group.current.position.y = -0.9 + Math.sin(t * 0.4) * 0.008
  })

  return (
    <group>
      <SpotRig />
      <group ref={group} position={[0, -0.9, 0]}>
        <Mannequin tone="#454139" />
        <Shirt colour={ivory} sway={0.5} />
      </group>
      <Floor y={-2.1} colour="#b9ae9c" />
      {/* a measured arch behind the figure: height, depth and a horizon
          edge, where before there was only a dark floor line */}
      <mesh position={[-1.55, 0.35, -2.6]} material={archMat}>
        <boxGeometry args={[0.34, 4.6, 0.34]} />
      </mesh>
      <mesh position={[1.55, 0.35, -2.6]} material={archMat}>
        <boxGeometry args={[0.34, 4.6, 0.34]} />
      </mesh>
      <mesh position={[0, 2.62, -2.6]} material={archMat}>
        <boxGeometry args={[3.44, 0.34, 0.34]} />
      </mesh>
      <mesh position={[-1.36, 0.35, -2.42]} material={archEdge}>
        <boxGeometry args={[0.02, 4.2, 0.02]} />
      </mesh>
      <mesh position={[1.36, 0.35, -2.42]} material={archEdge}>
        <boxGeometry args={[0.02, 4.2, 0.02]} />
      </mesh>
      <mesh position={[0, -1.92, -2.6]}>
        <boxGeometry args={[5.4, 0.18, 0.9]} />
        <meshStandardMaterial color="#282722" roughness={0.6} metalness={0.25} />
      </mesh>
    </group>
  )
}

/** Scene 09 — architectural environment, the garment is the anchor. */
export function ExpressionScene() {
  const key = useRef<THREE.DirectionalLight>(null)
  const group = useRef<THREE.Group>(null)

  const wallMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#454139', roughness: 0.78, metalness: 0.12 }),
    [],
  )
  const wallMat2 = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#454139', roughness: 0.7, metalness: 0.2 }),
    [],
  )

  useFrame((state) => {
    const l = view.local
    if (key.current) {
      key.current.intensity = 1.4 + Math.sin(l * Math.PI) * 2.6
      key.current.color.setHSL(0.1 - l * 0.06, 0.18, 0.92)
    }
    if (group.current) group.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.1) * 0.06
    void l
  })

  return (
    <group>
      <ambientLight intensity={0.16} />
      <directionalLight ref={key} position={[2.6, 4, 3]} intensity={2} color="#f2efe8" castShadow />
      <pointLight position={[-4, 1.4, 1]} intensity={22} color="#d5cabb" distance={14} />

      {/* architecture */}
      <mesh position={[0, 1.2, -6.5]} material={wallMat}>
        <boxGeometry args={[26, 12, 0.4]} />
      </mesh>
      <mesh position={[-5.4, 0.4, -2]} rotation={[0, 0.32, 0]} material={wallMat2}>
        <boxGeometry args={[0.35, 8, 10]} />
      </mesh>
      <mesh position={[5.6, 0.4, -2.4]} rotation={[0, -0.28, 0]} material={wallMat2}>
        <boxGeometry args={[0.35, 8, 10]} />
      </mesh>
      {/* a single column, off centre, for composition */}
      <mesh position={[2.9, 0.8, -3.4]} material={wallMat2}>
        <boxGeometry args={[0.5, 9, 0.5]} />
      </mesh>

      <Floor y={-1.56} />

      <group ref={group} position={[0, -0.6, 0]}>
        <Mannequin tone="#454139" />
        <Shirt colour={ivory} sway={0.6} />
      </group>
    </group>
  )
}

/** Scene 10 — different silhouettes, different personalities. */
export function PerspectivesScene() {
  const group = useRef<THREE.Group>(null)
  const picks = [PRODUCTS[3], PRODUCTS[0], PRODUCTS[5]]

  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (!group.current) return
    group.current.children.forEach((child, i) => {
      const l = view.local
      const enter = smooth(0.05 + i * 0.09, 0.4 + i * 0.09, l)
      child.position.y = -0.55 + Math.sin(t * 0.5 + i) * 0.05
      child.scale.setScalar(1.12 * (0.86 + enter * 0.14))
      child.rotation.y = (i - 1) * 0.28 + Math.sin(t * 0.2 + i) * 0.05
      child.position.x = (i - 1) * 2.55
      child.position.z = i === 1 ? 0.6 : -0.6
    })
  })

  return (
    <group>
      <ambientLight intensity={0.34} />
      <directionalLight position={[2, 3, 6]} intensity={3.2} color="#f2efe8" />
      <directionalLight position={[-5, 0, 2]} intensity={0.9} color="#d5cabb" />
      <group ref={group}>
        {picks.map((p, i) => (
          <group key={p.slug} position={[(i - 1) * 2.55, -0.55, i === 1 ? 0.6 : -0.6]}>
            <Shirt colour={p.colours[0].hex} silhouette={p.silhouette} sway={0.5} mark={i !== 2} />
          </group>
        ))}
      </group>
      <Floor y={-1.7} />
    </group>
  )
}

/* ------------------------------------------------------------------ */

function SpotRig() {
  const a = useRef<THREE.SpotLight>(null)
  const b = useRef<THREE.SpotLight>(null)
  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (a.current) a.current.intensity = 70 + Math.sin(t * 0.3) * 6
    if (b.current) b.current.intensity = 34 + Math.cos(t * 0.24) * 4
  })
  return (
    <>
      <ambientLight intensity={0.14} />
      <spotLight
        ref={a}
        position={[0.4, 5.4, 3]}
        angle={0.52}
        penumbra={1}
        distance={18}
        intensity={70}
        color="#f2efe8"
        castShadow
      />
      <spotLight
        ref={b}
        position={[-4, 2.6, 2]}
        angle={0.7}
        penumbra={1}
        distance={18}
        intensity={34}
        color="#d5cabb"
      />
      <pointLight position={[3.4, 1.2, -2]} intensity={8} color="#b9ae9c" />
    </>
  )
}

export function Floor({ y = -1.6, colour = '#d5cabb' }: { y?: number; colour?: string }) {
  return (
    <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[40, 40]} />
      <meshStandardMaterial color={colour} roughness={0.38} metalness={0.45} />
    </mesh>
  )
}

function Backdrop() {
  const mat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#dfd8ca', roughness: 0.9, metalness: 0 }),
    [],
  )
  return (
    <mesh position={[0, 1.4, -5]} material={mat}>
      <planeGeometry args={[34, 28]} />
    </mesh>
  )
}
