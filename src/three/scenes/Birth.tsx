import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { clamp01, easeCamera, view } from '../../lib/scenes'
import { still } from '../air'
import { useNarrowView } from '../useNarrowView'
import { buildBraidedYarnGeometry, createBraidedYarnMaterial } from '../yarn'

/**
 * Scene 00 — Story Opening (Tunnel Flight).
 *
 * Renders the couture 6-ply + 2-whisper-filament silk yarn entering beneath
 * the foreground lens and threading down the central axis of TunnelArch.
 * Always 100% opaque (`transparent: false`): at 0.80..1.16, `uTail` glides
 * smoothly forward to a razor-fine silk tip so the thread physically travels
 * into the EVER chamber with zero translucent ghosting.
 */
export function Birth() {
  const narrow = useNarrowView()
  const root = useRef<THREE.Group>(null)
  const yarnRef = useRef<THREE.Mesh>(null)

  const yarnGeo = useMemo(() => {
    const pts = [
      new THREE.Vector3(0.12, -1.25, 6.9),
      new THREE.Vector3(0.32, -0.42, 3.8),
      new THREE.Vector3(-0.14, -0.1, 0.8),
      new THREE.Vector3(0.18, 0.08, -3.5),
      new THREE.Vector3(0.0, 0.02, -14.0),
    ]
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5)
    return buildBraidedYarnGeometry({
      curve,
      tubularSegments: 280,
      radialSegments: 8,
      baseRadius: 0.021,
      twists: 32,
      primaryPlies: 6,
      whisperPlies: 2,
      taperStart: 0.02,
      taperEnd: 0.08,
    })
  }, [])

  const { material, depthMaterial, uniforms } = useMemo(
    () =>
      createBraidedYarnMaterial({
        initialDraw: 0.58,
        initialTail: 0.0,
        normalScale: 0.94,
        rimWarmHex: '#F5E6C8',
        rimCoolHex: '#DCE8F6',
        rimIntensity: 0.72,
        cacheKeySuffix: 'birth',
      }),
    [],
  )

  useEffect(() => {
    return () => {
      yarnGeo.dispose()
      material.dispose()
      depthMaterial.dispose()
    }
  }, [yarnGeo, material, depthMaterial])

  useFrame((state) => {
    const p = view.progress // 0..1 during Scene 00, 1.00..1.16 tail glide into chamber

    // Head grows 0.58 -> 1.00 as camera flies down the corridor (0.00..0.82)
    const uDraw = 0.58 + easeCamera(clamp01(p / 0.82)) * 0.42
    // Trailing tail glides smoothly forward 0.00 -> 1.00 (0.80..1.16) — zero alpha ghosting
    const uTail = p > 0.8 ? easeCamera(clamp01((p - 0.8) / 0.36)) : 0.0

    uniforms.uDraw.value = uDraw
    uniforms.uTail.value = uTail

    if (yarnRef.current) {
      const braidTurn = easeCamera(clamp01((p - 0.7) / 0.3)) * 0.16
      const idleSway = still() ? 0 : Math.sin(state.clock.elapsedTime * 0.65) * 0.01 * (1 - clamp01(p * 2))
      yarnRef.current.rotation.z = braidTurn + idleSway
    }

    if (root.current) {
      root.current.visible = p < 1.18 && uTail < 0.996
    }
  })

  return (
    <group ref={root} scale={narrow ? 0.88 : 1}>
      {/* Dual-temperature dark studio grazing lights */}
      <directionalLight position={[3.4, 2.2, 4.6]} intensity={2.35} color="#F2D9B3" />
      <directionalLight position={[-3.6, 2.8, 3.2]} intensity={2.0} color="#D0E2F5" />
      <directionalLight position={[0.0, 1.4, -10.0]} intensity={0.5} color="#9BB0C8" />

      <mesh
        ref={yarnRef}
        geometry={yarnGeo}
        material={material}
        customDepthMaterial={depthMaterial}
        frustumCulled={false}
        renderOrder={2}
      />
    </group>
  )
}
