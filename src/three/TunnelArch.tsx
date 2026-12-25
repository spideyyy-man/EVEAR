import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { clamp01, easeCamera, view } from '../lib/scenes'
import { still, tint } from './air'

const RING_COUNT = 26
const RING_SPACING = 1.75
const TOTAL_SPAN = RING_COUNT * RING_SPACING // 45.5 units
const Z_MAX = 8.0
const TUNNEL_RADIUS = 4.4
const SLITS_PER_RING = 8
const HALF_SLITS = SLITS_PER_RING / 2 // 4 warm + 4 cool per ring
const RAIL_COUNT = 8

/**
 * Builds a darker matte-satin chamfered, fluted monolithic archway ring profile
 * via LatheGeometry rotated onto the XY plane (axis along Z), radius ~4.4.
 */
function buildSculptedRingGeometry(): THREE.BufferGeometry {
  const inner = 4.18
  const outer = 4.64
  const halfD = 0.21
  const chamfer = 0.055

  const profile: THREE.Vector2[] = [
    new THREE.Vector2(inner + chamfer, -halfD),
    new THREE.Vector2(outer - chamfer, -halfD),
    new THREE.Vector2(outer, -halfD + chamfer),
    new THREE.Vector2(outer, halfD - chamfer),
    new THREE.Vector2(outer - chamfer, halfD),
    new THREE.Vector2(inner + chamfer, halfD),
    new THREE.Vector2(inner, halfD - chamfer),
    // Crisp recessed inner architectural chamfer groove
    new THREE.Vector2(inner, 0.095),
    new THREE.Vector2(inner + 0.05, 0.06),
    new THREE.Vector2(inner + 0.05, 0.025),
    new THREE.Vector2(inner + 0.022, 0.0),
    new THREE.Vector2(inner + 0.05, -0.025),
    new THREE.Vector2(inner + 0.05, -0.06),
    new THREE.Vector2(inner, -0.095),
    new THREE.Vector2(inner, -halfD + chamfer),
    new THREE.Vector2(inner + chamfer, -halfD),
  ]

  const geo = new THREE.LatheGeometry(profile, 56)
  geo.rotateX(Math.PI * 0.5)
  geo.computeVertexNormals()
  return geo
}

/**
 * Creates a soft-tapered longitudinal Z-axis architectural light slit material
 * with smooth end-fade, distance attenuation, and foreground fade-out (`worldZ > 2.0..3.6`)
 * so no light bar ever flashes behind the top Nav or text margins.
 */
function createSlitMaterial(
  colorHex: string,
  baseLuminance: number,
  cacheKey: string,
): { material: THREE.MeshBasicMaterial; uniforms: { uIntensity: { value: number } } } {
  const uniforms = {
    uIntensity: { value: baseLuminance },
  }

  const material = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    toneMapped: true,
  })

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uIntensity = uniforms.uIntensity

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vAlongZ;
varying float vWorldZ;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vAlongZ = position.z + 0.5;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 slitWorld = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  slitWorld = instanceMatrix * slitWorld;
#endif
slitWorld = modelMatrix * slitWorld;
vWorldZ = slitWorld.z;`,
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vAlongZ;
varying float vWorldZ;
uniform float uIntensity;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float endFade = smoothstep(0.0, 0.22, vAlongZ) * smoothstep(1.0, 0.78, vAlongZ);
float fgFade = 1.0 - smoothstep(2.0, 3.6, vWorldZ);
float distFade = smoothstep(-42.0, -7.0, vWorldZ);
float mask = endFade * fgFade * (0.35 + 0.65 * distFade) * uIntensity;
diffuseColor.rgb *= (0.45 + 0.55 * endFade) * uIntensity;
diffuseColor.a *= mask;
if (diffuseColor.a < 0.004) discard;`,
      )
  }
  material.customProgramCacheKey = () => cacheKey

  return { material, uniforms }
}

/**
 * Instanced Architectural Obsidian Tunnel Corridor (4 draw calls total).
 *
 * Renders 26 concentric fluted obsidian-charcoal archway rings (#101218),
 * razor-slender longitudinal Z-axis architectural light slits (warm champagne
 * #C8A878 and cool silver-ice #B8C8D8 with soft tapered end/foreground fade),
 * and 8 fine dark brushed-bronze structural hairlines (#4A3E2F).
 */
export function TunnelArch() {
  const rootRef = useRef<THREE.Group>(null)
  const ringsRef = useRef<THREE.InstancedMesh>(null)
  const warmSlitsRef = useRef<THREE.InstancedMesh>(null)
  const coolSlitsRef = useRef<THREE.InstancedMesh>(null)
  const railsRef = useRef<THREE.InstancedMesh>(null)

  const { ringGeo, slitGeo, railGeo } = useMemo(() => {
    const rGeo = buildSculptedRingGeometry()
    // Razor-slender longitudinal Z-axis slit (diameter 0.017, unit length 1.0 along Z)
    const sGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 1.0, 6, 8)
    sGeo.rotateX(Math.PI * 0.5)
    // Subtle dark brushed-bronze longitudinal structural hairlines
    const lGeo = new THREE.BoxGeometry(0.015, 0.015, TOTAL_SPAN + 4)
    return { ringGeo: rGeo, slitGeo: sGeo, railGeo: lGeo }
  }, [])

  const { ringMat, warmSlit, coolSlit, railMat } = useMemo(() => {
    const rMat = new THREE.MeshStandardMaterial({
      color: '#101218',
      roughness: 0.42,
      metalness: 0.38,
      envMapIntensity: 0.95,
    })

    const wSlit = createSlitMaterial('#C8A878', 0.78, 'ever-tunnel-slit-warm-v2')
    const cSlit = createSlitMaterial('#B8C8D8', 0.72, 'ever-tunnel-slit-cool-v2')

    const tMat = new THREE.MeshStandardMaterial({
      color: '#4A3E2F',
      roughness: 0.38,
      metalness: 0.62,
      envMapIntensity: 1.05,
    })

    return { ringMat: rMat, warmSlit: wSlit, coolSlit: cSlit, railMat: tMat }
  }, [])

  // Pre-allocated scratch transforms (zero per-frame allocations)
  const scratch = useMemo(
    () => ({
      mat: new THREE.Matrix4(),
      pos: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      scale: new THREE.Vector3(1, 1, 1),
      euler: new THREE.Euler(),
    }),
    [],
  )

  useEffect(() => {
    return () => {
      ringGeo.dispose()
      slitGeo.dispose()
      railGeo.dispose()
      ringMat.dispose()
      warmSlit.material.dispose()
      coolSlit.material.dispose()
      railMat.dispose()
    }
  }, [ringGeo, slitGeo, railGeo, ringMat, warmSlit, coolSlit, railMat])

  useFrame((state) => {
    const p = view.progress
    const visible = p < 2.25
    if (rootRef.current) {
      rootRef.current.visible = visible
    }
    if (!visible) return

    const ringsMesh = ringsRef.current
    const warmMesh = warmSlitsRef.current
    const coolMesh = coolSlitsRef.current
    const railsMesh = railsRef.current
    if (!ringsMesh || !warmMesh || !coolMesh || !railsMesh) return

    const elapsed = still() ? 0 : state.clock.elapsedTime
    tint(ringMat.color, 1.4)
    const { mat, pos, quat, scale, euler } = scratch

    // Continuous tunnel flight speed across Opening (0.0 -> 1.0), tapering cleanly into Chamber (1.0 -> 1.35)
    const flight =
      easeCamera(clamp01(p / 1.05)) * 18.5 + clamp01((p - 0.95) / 0.55) * 1.6
    const idleWeight = 1 - clamp01(p * 3.0)
    const idleDrift = elapsed * 0.24 * idleWeight
    const travel = flight + idleDrift

    // Chamber expansion as we arrive at Scene 01 (EVER): rings flare out into a calm dark rotunda
    const chamberOpen = easeCamera(clamp01((p - 0.8) / 0.65))
    const exitRetreat = easeCamera(clamp01((p - 1.72) / 0.48))

    // During Scene 01 (1.0 -> 1.85), smoothly dim tunnel light slits to ~38% so EVER dominates cleanly
    const chamberDim = 1 - easeCamera(clamp01((p - 0.95) / 0.45)) * 0.62
    const slitGain = chamberDim * (1 - exitRetreat)
    warmSlit.uniforms.uIntensity.value = 0.78 * slitGain
    coolSlit.uniforms.uIntensity.value = 0.72 * slitGain

    const baseScaleXY = 1 + chamberOpen * 0.3 + exitRetreat * 0.35
    const idleBreath = 1 + Math.sin(elapsed * 0.85) * 0.005 * idleWeight

    let warmIdx = 0
    let coolIdx = 0

    for (let i = 0; i < RING_COUNT; i++) {
      const rawZ = i * RING_SPACING - travel
      const wrappedOffset = ((rawZ % TOTAL_SPAN) + TOTAL_SPAN) % TOTAL_SPAN
      let z = Z_MAX - wrappedOffset + exitRetreat * 14.0

      // Expand & clear rings around z = 0 when EVER chamber opens
      let ringScaleXY = baseScaleXY * idleBreath
      if (chamberOpen > 0.001 && z > -2.8 && z < 3.4) {
        const proximity = 1 - Math.abs((z - 0.2) / 3.1)
        const clearance = clamp01(proximity) * chamberOpen
        ringScaleXY *= 1 + clearance * 0.36
        z += (z >= 0 ? 1 : -1) * clearance * 1.25
      }

      const ringTwist = Math.sin(i * 0.35 + elapsed * 0.12 * idleWeight) * 0.035

      pos.set(0, 0, z)
      euler.set(0, 0, ringTwist)
      quat.setFromEuler(euler)
      scale.set(ringScaleXY, ringScaleXY, 1)
      mat.compose(pos, quat, scale)
      ringsMesh.setMatrixAt(i, mat)

      // 8 razor-slender longitudinal Z-axis slits tucked neatly along tunnel wall angles
      const slitOrbitR = (TUNNEL_RADIUS - 0.19) * ringScaleXY
      for (let r = 0; r < SLITS_PER_RING; r++) {
        // Offset by 22.5deg so slits never sit directly dead-top/dead-bottom behind Nav center
        const angle = ((r + 0.5) / SLITS_PER_RING) * Math.PI * 2 + ringTwist
        const sx = Math.cos(angle) * slitOrbitR
        const sy = Math.sin(angle) * slitOrbitR

        // Stagger length (1.35..1.90) & Z offset organically per ring & slot
        const seed = ((i * 13 + r * 7) % 11) / 10
        const slitLen = 1.35 + seed * 0.55
        const zStagger = (seed - 0.5) * 0.48

        pos.set(sx, sy, z + zStagger)
        euler.set(0, 0, angle)
        quat.setFromEuler(euler)
        scale.set(1, 1, slitLen)
        mat.compose(pos, quat, scale)

        if (r % 2 === 0) {
          warmMesh.setMatrixAt(warmIdx++, mat)
        } else {
          coolMesh.setMatrixAt(coolIdx++, mat)
        }
      }
    }

    ringsMesh.instanceMatrix.needsUpdate = true
    warmMesh.instanceMatrix.needsUpdate = true
    coolMesh.instanceMatrix.needsUpdate = true

    // 8 fine dark brushed-bronze structural hairlines running down tunnel walls
    const railOrbitR = (TUNNEL_RADIUS - 0.12) * baseScaleXY * idleBreath
    const railCenterZ = -14.5 + exitRetreat * 14.0
    for (let k = 0; k < RAIL_COUNT; k++) {
      const angle = ((k + 0.5) / RAIL_COUNT) * Math.PI * 2
      pos.set(Math.cos(angle) * railOrbitR, Math.sin(angle) * railOrbitR, railCenterZ)
      euler.set(0, 0, angle)
      quat.setFromEuler(euler)
      scale.set(1, 1, 1)
      mat.compose(pos, quat, scale)
      railsMesh.setMatrixAt(k, mat)
    }
    railsMesh.instanceMatrix.needsUpdate = true
  })

  return (
    <group ref={rootRef}>
      <instancedMesh
        ref={ringsRef}
        args={[ringGeo, ringMat, RING_COUNT]}
        frustumCulled={false}
        renderOrder={0}
      />
      <instancedMesh
        ref={warmSlitsRef}
        args={[slitGeo, warmSlit.material, RING_COUNT * HALF_SLITS]}
        frustumCulled={false}
        renderOrder={1}
      />
      <instancedMesh
        ref={coolSlitsRef}
        args={[slitGeo, coolSlit.material, RING_COUNT * HALF_SLITS]}
        frustumCulled={false}
        renderOrder={1}
      />
      <instancedMesh
        ref={railsRef}
        args={[railGeo, railMat, RAIL_COUNT]}
        frustumCulled={false}
        renderOrder={0}
      />
    </group>
  )
}
