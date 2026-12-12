import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { GLYPHS, WORDMARK, WORDMARK_WIDTH, glyphGeometry } from '../../lib/glyphs'
import { view } from '../../lib/scenes'
import { useNarrowView } from '../useNarrowView'

/**
 * Scene 03 — E and VER part in space. E is commerce, VER is wear.
 *
 * Solid letters on a stone plinth in a bright room: bronze for the mark, ink
 * for the wearer. No halo plane, no emissive trim — only a soft key, a fill
 * and a low separation light.
 */
export function Meaning() {
  const narrow = useNarrowView()
  const left = useRef<THREE.Group>(null)
  const right = useRef<THREE.Group>(null)

  const letters = useMemo(() => {
    let x = -WORDMARK_WIDTH / 2
    const out: { key: string; geo: THREE.BufferGeometry; centre: number }[] = []
    WORDMARK.split('').forEach((char, index) => {
      const glyph = GLYPHS[char as 'E']
      if (!glyph) return
      out.push({
        key: `${char}-${index}`,
        geo: glyphGeometry(char as 'E', 0.22),
        centre: x + glyph.width / 2,
      })
      x += glyph.width + 0.17
    })
    return out
  }, [])

  const mark = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#9b8061',
        metalness: 0.12,
        roughness: 0.48,
        clearcoat: 0.15,
        clearcoatRoughness: 0.5,
        envMapIntensity: 0.6,
      }),
    [],
  )
  const body = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#282722',
        metalness: 0.06,
        roughness: 0.52,
        clearcoat: 0.12,
        clearcoatRoughness: 0.55,
        envMapIntensity: 0.5,
      }),
    [],
  )
  const stone = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#b9ae9c',
        roughness: 0.78,
        metalness: 0.02,
        envMapIntensity: 0.4,
      }),
    [],
  )
  const trim = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#9b8061', roughness: 0.6, metalness: 0.2 }),
    [],
  )

  useFrame(() => {
    const l = Math.min(view.local, 1)
    const split = Math.sin(l * Math.PI) * 0.85
    if (left.current) {
      left.current.position.set(-split, split * 0.03, -split * 0.08)
      left.current.rotation.y = -0.14 + split * 0.04
      left.current.rotation.z = split * 0.05
    }
    if (right.current) {
      right.current.position.set(split * 1.15, -split * 0.02, split * 0.06)
      right.current.rotation.y = 0.1 - split * 0.03
      right.current.rotation.z = -split * 0.02
    }
  })

  const e = letters[0]
  const rest = letters.slice(1)

  return (
    <group scale={narrow ? 0.42 : 1} position={[0, -0.5, 0]}>
      <ambientLight intensity={0.6} />
      <directionalLight
        position={[-3.4, 5.4, 4]}
        intensity={2.0}
        color="#f2efe8"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
      />
      <directionalLight position={[4.4, 0.8, 2.6]} intensity={0.6} color="#e8e3d9" />
      <directionalLight position={[0, 3, -5]} intensity={0.8} color="#d5cabb" />

      {/* stone plinth the letters stand on */}
      <mesh material={stone} position={[0, -0.09, 0]} castShadow receiveShadow>
        <boxGeometry args={[6.4, 0.18, 1.5]} />
      </mesh>
      <mesh material={trim} position={[0, -0.02, 0.76]}>
        <boxGeometry args={[6.42, 0.022, 0.022]} />
      </mesh>

      {/* matte oat floor */}
      <mesh position={[0, -0.185, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[24, 24]} />
        <meshStandardMaterial color="#d5cabb" roughness={0.9} metalness={0} />
      </mesh>

      <group ref={left}>
        <mesh geometry={e.geo} material={mark} position={[e.centre, 0, 0]} castShadow receiveShadow />
      </group>

      <group ref={right}>
        {rest.map((letter) => (
          <mesh
            key={letter.key}
            geometry={letter.geo}
            material={body}
            position={[letter.centre, 0, 0]}
            castShadow
            receiveShadow
          />
        ))}
      </group>
    </group>
  )
}
