import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { getWeaveGrain, getWeaveNormal } from '../../lib/textures'
import { smooth } from '../../lib/glyphs'
import { view } from '../../lib/scenes'

/** Scene 05 — fabric in wind. Macro weave, then the sheet pulls back into a cloth surface. */
export function FabricScene() {
  const mesh = useRef<THREE.Mesh>(null)
  const sweep = useRef<THREE.SpotLight>(null)
  const frame = useRef(0)
  const normalMap = useMemo(getWeaveNormal, [])
  const grain = useMemo(getWeaveGrain, [])

  // A finer grid looks a little better but does four times the work on every
  // frame. This size keeps the cloth soft and the frame rate high.
  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(2.9, 2.5, 52, 40)
    geo.userData.rest = Float32Array.from(geo.attributes.position.array)
    return geo
  }, [])

  const material = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#d5cabb',
        roughness: 0.88,
        metalness: 0,
        sheen: 1,
        sheenRoughness: 0.55,
        sheenColor: new THREE.Color('#e8e3d9'),
        normalMap,
        normalScale: new THREE.Vector2(1.9, 1.9),
        roughnessMap: grain,
        side: THREE.DoubleSide,
      }),
    [normalMap, grain],
  )

  useFrame((state, delta) => {
    const geo = geometry
    const pos = geo.attributes.position as THREE.BufferAttribute
    const rest = geo.userData.rest as Float32Array
    const t = state.clock.elapsedTime
    // At the end the cloth folds in on itself, so the next shot can open on it
    // as the shirt. The ripple calms as it folds.
    const gather = smooth(0.66, 1, view.local)
    const calm = 1 - gather * 0.75
    for (let i = 0; i < pos.count; i++) {
      const x = rest[i * 3]
      const y = rest[i * 3 + 1]
      // Deep travelling folds layered over the ripple, with the fold depth
      // growing toward the edges like a real sheet of cloth in air.
      const edge = 0.45 + Math.min(1, Math.abs(x) / 1.45 * 0.7 + Math.abs(y) / 1.25 * 0.45)
      const z =
        (Math.sin(x * 1.15 + t * 0.7) * 0.42 +
          Math.sin(y * 1.7 - t * 0.55) * 0.28 +
          Math.sin((x * 0.7 + y) * 2.6 + t * 0.4) * 0.1 +
          Math.sin(x * 2.4 - y * 1.2 + t * 0.45) * 0.24 +
          Math.sin(y * 3.1 + t * 0.32) * 0.12) *
        calm *
        edge
      pos.setZ(i, z)
    }
    pos.needsUpdate = true
    // The normals matter more than the extra wave term: at half the rate the
    // eye cannot tell, and the frame time drops a lot.
    frame.current += 1
    if (frame.current % 2 === 0) geo.computeVertexNormals()
    // A slow light sweep, so the weave shows its depth as the cloth turns.
    if (sweep.current) {
      // A slow pass of light, not a glow strip: position moves, intensity holds.
      sweep.current.position.x = Math.sin(t * 0.19) * 1.6 - 0.3
      sweep.current.position.z = 2.2 + Math.cos(t * 0.14) * 0.7
      sweep.current.intensity = 12
    }
    if (mesh.current) {
      mesh.current.rotation.z = 0.14 + Math.sin(t * 0.14) * 0.05 - gather * 0.1
      mesh.current.rotation.y = 0.35 + Math.sin(t * 0.11) * 0.03 - gather * 0.5
      mesh.current.rotation.x = -0.3 + gather * 1.05
      mesh.current.scale.setScalar(1 - gather * 0.62)
      mesh.current.position.y = 0.15 - gather * 0.55
    }
    void delta
  })

  return (
    <group>
      <ambientLight intensity={0.45} />
      <directionalLight
        position={[-3.4, 4.6, 1.2]}
        intensity={1.6}
        color="#f2efe8"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-camera-left={-3.5}
        shadow-camera-right={3.5}
        shadow-camera-top={3.5}
        shadow-camera-bottom={-3.5}
      />
      <directionalLight position={[3.2, 0.6, 1.6]} intensity={0.9} color="#e8e3d9" />
      <directionalLight position={[4.2, -0.4, 2.2]} intensity={0.6} color="#d5cabb" />
      <spotLight ref={sweep} position={[-1.6, 3.4, 2]} angle={0.5} penumbra={1} intensity={12} color="#f2efe8" distance={12} />
      {/* A rim from behind gives the cloth an edge. There is no floor: the
          fabric floats in the room, so no hard line cuts the frame in two.
          A dark back wall behind it catches the cloth's shadow and gives
          the frame the depth a flat sheet against black never has. */}
      <directionalLight position={[-1.4, -1.8, -3.4]} intensity={0.7} color="#b9ae9c" />
      <pointLight position={[2.6, 2.2, 0.6]} intensity={5} color="#f2efe8" distance={10} />
      <pointLight position={[-3.2, 0.9, 1.2]} intensity={3} color="#f2efe8" distance={10} />
      <mesh position={[0, 0, -3.4]} receiveShadow>
        <planeGeometry args={[26, 18]} />
        <meshStandardMaterial color="#d5cabb" roughness={0.96} metalness={0} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={mesh} geometry={geometry} material={material} position={[0.1, 0.15, 0]} rotation={[-0.3, 0.35, 0.14]} castShadow receiveShadow />
    </group>
  )
}
