import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { glyphGeometry } from '../../lib/glyphs'
import { view } from '../../lib/scenes'

/**
 * Scene 02 — the E as a solid object in a daylight studio.
 *
 * One soft key above and left, one low fill from the right, one separation
 * light behind at low intensity. No light faces the camera, so the letter
 * keeps its surface and never blows out to white.
 *
 * There is no floor plane: a radial contact shadow grounds the letter on the
 * background colour, so the shot has no hard horizon line across it.
 */
export function LetterArch() {
  const geo = useMemo(() => glyphGeometry('E', 0.45), [])
  const edges = useMemo(() => new THREE.EdgesGeometry(geo, 24), [geo])
  const group = useRef<THREE.Group>(null)

  const material = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#9b8061',
        metalness: 0.28,
        roughness: 0.42,
        clearcoat: 0.15,
        clearcoatRoughness: 0.5,
        envMapIntensity: 0.9,
        side: THREE.DoubleSide,
      }),
    [],
  )

  // soft radial shadow, made once
  const shadowMap = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 256
    const ctx = c.getContext('2d')
    if (!ctx) return null
    const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 126)
    g.addColorStop(0, 'rgba(40,39,34,0.34)')
    g.addColorStop(0.5, 'rgba(40,39,34,0.15)')
    g.addColorStop(1, 'rgba(40,39,34,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 256, 256)
    const map = new THREE.CanvasTexture(c)
    map.colorSpace = THREE.SRGBColorSpace
    return map
  }, [])

  useFrame(() => {
    const l = view.local
    if (!group.current) return
    // A continuous reveal: the camera dollies in, the letter never jumps size.
    group.current.rotation.y = (1 - l) * 0.14 - 0.02
    group.current.position.z = Math.sin(l * Math.PI) * -0.35
  })

  return (
    <group>
      <ambientLight intensity={0.6} />
      {/* soft key, above and slightly left */}
      <directionalLight position={[-3.4, 5.2, 4.6]} intensity={2.2} color="#f2efe8" />
      {/* low fill from the right, enough to keep the front face bronze */}
      <directionalLight position={[4.5, 1.4, 3.4]} intensity={0.7} color="#e8e3d9" />
      {/* separation from behind, just enough to part it from the wall */}
      <directionalLight position={[1.5, 2.8, -6]} intensity={0.9} color="#f2efe8" />

      <group ref={group} position={[0, -0.95, -0.5]} scale={[2.35, 2.35, 2.35]}>
        <mesh geometry={geo} material={material} castShadow receiveShadow />
        <lineSegments geometry={edges}>
          <lineBasicMaterial color="#777a65" transparent opacity={0.35} depthWrite={false} />
        </lineSegments>
      </group>

      {/* the ground it stands on: light, no edge */}
      {shadowMap && (
        <mesh position={[0, -1.0, 0.3]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[4.2, 2.7]} />
          <meshBasicMaterial map={shadowMap} transparent opacity={0.6} depthWrite={false} />
        </mesh>
      )}
    </group>
  )
}
