import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { wordmarkGeometry } from '../../lib/glyphs'
import { view } from '../../lib/scenes'
import { useNarrowView } from '../useNarrowView'

/**
 * Scene 13 — the threshold: a stone doorway onto a lit room.
 *
 * The light beyond is architecture, not a glow plane. Trays sit at low output,
 * the bronze inlay carries no emission, and the sign is solid metal in the
 * key light.
 */
export function Doorway() {
  const narrow = useNarrowView()
  const sign = useRef<THREE.Group>(null)

  const stone = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#b9ae9c', roughness: 0.78, metalness: 0.04 }),
    [],
  )
  const edge = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#9b8061', roughness: 0.55, metalness: 0.35 }),
    [],
  )
  const letters = useMemo(
    () =>
      wordmarkGeometry(0.18).map((geo) => ({
        geo,
        mat: new THREE.MeshPhysicalMaterial({
          color: '#454139',
          metalness: 0.1,
          roughness: 0.55,
          clearcoat: 0.2,
        }),
      })),
    [],
  )

  useFrame(() => {
    const l = view.local
    if (!sign.current) return
    sign.current.position.y = 1.35 + Math.sin(l * 2) * 0.012
    sign.current.rotation.y = (1 - l) * 0.1
  })

  return (
    <group scale={narrow ? 0.62 : 1}>
      <ambientLight intensity={0.5} />
      <directionalLight position={[-3, 6, 4]} intensity={1.9} color="#f2efe8" />
      <directionalLight position={[4, 1.2, 2]} intensity={0.6} color="#e8e3d9" />

      {/* doorway */}
      <group position={[0, 0, 0]}>
        <mesh position={[-1.62, 1.05, 0]} material={stone} castShadow>
          <boxGeometry args={[0.52, 4.6, 0.8]} />
        </mesh>
        <mesh position={[1.62, 1.05, 0]} material={stone} castShadow>
          <boxGeometry args={[0.52, 4.6, 0.8]} />
        </mesh>
        <mesh position={[0, 3.2, 0]} material={stone} castShadow>
          <boxGeometry args={[3.76, 0.52, 0.8]} />
        </mesh>
        <mesh position={[-1.345, 1.05, 0.41]} material={edge}>
          <boxGeometry args={[0.012, 4.2, 0.012]} />
        </mesh>
        <mesh position={[1.345, 1.05, 0.41]} material={edge}>
          <boxGeometry args={[0.012, 4.2, 0.012]} />
        </mesh>
      </group>

      {/* the lit room beyond the threshold */}
      <group position={[0, 0, -3.2]}>
        <mesh position={[0, 1.3, -2.2]} receiveShadow>
          <planeGeometry args={[7, 5]} />
          <meshStandardMaterial color="#e8e3d9" roughness={0.95} />
        </mesh>
        <mesh position={[-2.2, 1.3, -0.6]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[3.2, 5]} />
          <meshStandardMaterial color="#d5cabb" roughness={0.95} />
        </mesh>
        <mesh position={[2.2, 1.3, -0.6]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[3.2, 5]} />
          <meshStandardMaterial color="#d5cabb" roughness={0.95} />
        </mesh>
        <mesh position={[0, -1.22, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[7, 4.4]} />
          <meshStandardMaterial color="#d5cabb" roughness={0.7} metalness={0} />
        </mesh>
        <mesh position={[0, 3.75, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <planeGeometry args={[7, 4.4]} />
          <meshStandardMaterial color="#f2efe8" roughness={0.9} />
        </mesh>
        {/* ceiling trays, low output: light, not a light source on camera */}
        {[-1.6, 0, 1.6].map((x) => (
          <mesh key={x} position={[x, 3.72, -1.2]} rotation={[Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.34, 2.6]} />
            <meshStandardMaterial color="#f2efe8" emissive="#e8e3d9" emissiveIntensity={0.25} roughness={0.5} />
          </mesh>
        ))}
        <pointLight position={[0, 2.4, -1.5]} intensity={2.4} color="#f2efe8" distance={14} />
        <directionalLight position={[1.5, 3.2, -1]} intensity={0.5} color="#f2efe8" />
      </group>

      {/* the monogram, suspended in the opening */}
      <group ref={sign} position={[0, 2.12, 0.55]} scale={0.34}>
        {letters.map((l, i) => (
          <mesh key={i} geometry={l.geo} material={l.mat} />
        ))}
      </group>

      {/* floor */}
      <mesh position={[0, -1.24, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[44, 44]} />
        <meshStandardMaterial color="#b9ae9c" roughness={0.6} metalness={0} />
      </mesh>
    </group>
  )
}
