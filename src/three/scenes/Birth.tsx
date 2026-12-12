import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { view } from '../../lib/scenes'
import { useNarrowView } from '../useNarrowView'

/**
 * Scene 01 — the opening frame.
 *
 * One bronze thread enters from the right edge and crosses the chalk field,
 * left to right. No wordmark here: the mark gets its own shot (scene 02), so
 * the opening headline never sits over a second headline.
 */
export function Birth() {
  const narrow = useNarrowView()
  const cord = useRef<THREE.Group>(null)
  const tail = useRef<THREE.Group>(null)

  const { main, second } = useMemo(() => {
    const make = (amp: number, freq: number, phase: number, r: number) => {
      const pts: THREE.Vector3[] = []
      for (let i = 0; i <= 140; i++) {
        const t = i / 140
        pts.push(
          new THREE.Vector3(
            -6 + t * 12,
            Math.sin(t * freq + phase) * amp + Math.sin(t * 1.4 + phase) * 0.05,
            Math.cos(t * 2.2) * 0.05,
          ),
        )
      }
      return new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.4),
        240,
        r,
        8,
        false,
      )
    }
    return { main: make(0.3, 3.4, 0, 0.012), second: make(0.42, 2.6, 1.7, 0.007) }
  }, [])

  const bronze = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#9b8061',
        roughness: 0.4,
        metalness: 0.05,
        sheen: 0.6,
        sheenRoughness: 0.5,
        sheenColor: new THREE.Color('#c4b09a'),
      }),
    [],
  )
  const oat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#b9ae9c', roughness: 0.62, metalness: 0 }),
    [],
  )

  useFrame((state) => {
    const l = view.local
    const t = state.clock.elapsedTime
    // enters from the right, crosses, and drifts just enough to feel alive
    if (cord.current) {
      cord.current.position.x = (1 - Math.min(1, l / 0.7)) * 7.5
      cord.current.position.y = 0.92 + Math.sin(t * 0.5) * 0.012
    }
    if (tail.current) {
      tail.current.position.x = (1 - Math.min(1, Math.max(0, (l - 0.18) / 0.7))) * 9.5
      tail.current.position.y = 0.6 + Math.cos(t * 0.42) * 0.01
    }
  })

  return (
    <group scale={narrow ? 0.6 : 1}>
      <ambientLight intensity={0.6} />
      <directionalLight position={[-3.2, 5, 4]} intensity={1.9} color="#f2efe8" />
      <directionalLight position={[4, 0.8, 3]} intensity={0.45} color="#e8e3d9" />

      <group ref={cord}>
        <mesh geometry={main} material={bronze} />
      </group>
      <group ref={tail}>
        <mesh geometry={second} material={oat} />
      </group>
    </group>
  )
}
