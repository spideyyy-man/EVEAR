import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Shirt, TARGET_HEIGHT } from '../Shirt'
import { air, still, tint } from '../air'
import { fabricOf } from '../../lib/fabrics'
import { PRODUCTS } from '../../lib/products'
import { openProduct } from '../../lib/productModal'
import { clamp01, easeCamera, stageStore, useStage, view } from '../../lib/scenes'
import { useNarrowView } from '../useNarrowView'

/**
 * Scene 06 (view.progress = 6.00..7.00) — Six-Piece Dark Luxury Gallery Arrival.
 *
 * Seamless Continuity from PresentationScene (`5.98 -> 6.02`):
 *   - 0.00..0.08: Hero PRODUCTS[0] (*The Quiet One*, Raw Ivory) stands at exact
 *     hero pose (0, -0.67, 0) above a matching dark satin obsidian circular plinth
 *     (y = -0.96, r = 1.74, #8E734E champagne inner hairline ring) — zero jump.
 *   - 0.08..0.48: Hero glides gracefully to (-0.64, -0.67, +0.28) as its plinth
 *     refines smoothly into a cohesive gallery plinth pad (r = 0.66).
 *   - 0.16..0.80: All 6 real catalogue garments arrive 100% opaque in a balanced
 *     curved editorial horseshoe arc (ZERO vertical stacking, ZERO overlap):
 *       0: PRODUCTS[3] (Second Skin, Deep Sea)         (-3.20, y3, -0.62)
 *       1: PRODUCTS[1] (Paper Thread, Sandstone)       (-1.94, y1, -0.22)
 *       2: PRODUCTS[0] (The Quiet One, Raw Ivory)      (-0.64, y0, +0.28)  [Hero Anchor]
 *       3: PRODUCTS[2] (Negative Space, Oxide)         (+0.64, y2, -0.10)
 *       4: PRODUCTS[4] (Field Study, Wet Stone)        (+1.96, y4, -0.32)
 *       5: PRODUCTS[5] (The Symbol, Night)             (+3.30, y5, -0.62)
 */

const SHIRT_Y = -0.67
const PLINTH_Y = -0.96
const FLOOR_Y = -1.0

export type CollectionSpot = {
  index: number
  colourIdx: number
  mark: boolean
  targetX: number
  targetY: number
  targetZ: number
  plinthY: number
}

export const COLLECTION_LAYOUT: readonly CollectionSpot[] = [
  {
    index: 0,
    colourIdx: 0, // Raw Ivory (#e9e3d6)
    mark: true,
    targetX: -0.64,
    targetY: SHIRT_Y + TARGET_HEIGHT * (1 - PRODUCTS[0].silhouette.bodyLength),
    targetZ: 0.28,
    plinthY: PLINTH_Y,
  },
  {
    index: 1,
    colourIdx: 1, // Sandstone (#c9bda6)
    mark: false,
    targetX: -1.94,
    targetY: SHIRT_Y + TARGET_HEIGHT * (1 - PRODUCTS[1].silhouette.bodyLength),
    targetZ: -0.22,
    plinthY: PLINTH_Y,
  },
  {
    index: 2,
    colourIdx: 2, // Oxide (#7d5a44)
    mark: true,
    targetX: 0.64,
    targetY: SHIRT_Y + TARGET_HEIGHT * (1 - PRODUCTS[2].silhouette.bodyLength),
    targetZ: -0.1,
    plinthY: PLINTH_Y,
  },
  {
    index: 3,
    colourIdx: 1, // Deep Sea (#2f3d44)
    mark: false,
    targetX: -3.2,
    targetY: SHIRT_Y + TARGET_HEIGHT * (1 - PRODUCTS[3].silhouette.bodyLength),
    targetZ: -0.62,
    plinthY: PLINTH_Y,
  },
  {
    index: 4,
    colourIdx: 0, // Wet Stone (#8b8d84)
    mark: true,
    targetX: 1.96,
    targetY: SHIRT_Y + TARGET_HEIGHT * (1 - PRODUCTS[4].silhouette.bodyLength),
    targetZ: -0.32,
    plinthY: PLINTH_Y,
  },
  {
    index: 5,
    colourIdx: 0, // Night (#191a1c)
    mark: false,
    targetX: 3.3,
    targetY: SHIRT_Y + TARGET_HEIGHT * (1 - PRODUCTS[5].silhouette.bodyLength),
    targetZ: -0.62,
    plinthY: PLINTH_Y,
  },
] as const

let padShadowTex: THREE.CanvasTexture | null = null
function getPadContactShadowTex(): THREE.CanvasTexture {
  if (padShadowTex) return padShadowTex
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(size * 0.5, size * 0.5, 0, size * 0.5, size * 0.5, size * 0.5)
  g.addColorStop(0.0, 'rgba(0, 0, 0, 0.5)')
  g.addColorStop(0.45, 'rgba(0, 0, 0, 0.3)')
  g.addColorStop(0.8, 'rgba(0, 0, 0, 0.12)')
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  padShadowTex = tex
  return tex
}

/**
 * Dark satin-slate gallery floor with smooth world-space radial + rear-Z distance fade
 * into #0E1015 so there is zero abrupt horizontal horizon edge.
 */
function createGalleryFloorMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    specularIntensity: 0.25, // no rim-light glare under the captions
    color: '#0D0F14',
    roughness: 0.76,
    metalness: 0.12,
    envMapIntensity: 0.4,
    transparent: true,
    opacity: 1,
  })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFloorWorld;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvFloorWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFloorWorld;')
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        float radialFade = 1.0 - smoothstep(4.2, 10.5, length(vec2(vFloorWorld.x * 0.72, vFloorWorld.z + 0.4)));
        float rearFade = smoothstep(-4.8, -1.8, vFloorWorld.z);
        float floorMask = radialFade * rearFade;
        gl_FragColor.a *= floorMask;`,
      )
  }
  mat.customProgramCacheKey = () => 'ever-collection-floor-fade-v2'
  return mat
}

export function CollectionScene() {
  const narrow = useNarrowView()
  const hover = useStage((s) => s.hover)
  const garmentRefs = useRef<(THREE.Group | null)[]>([])
  const plinthRefs = useRef<(THREE.Group | null)[]>([])
  const heroPlinthRef = useRef<THREE.Group>(null)
  const wasInScene = useRef(false)
  const meshHovered = useRef<string | null>(null)

  const shadowTex = useMemo(getPadContactShadowTex, [])

  const mats = useMemo(
    () => ({
      plinthBody: new THREE.MeshStandardMaterial({
        color: '#111319',
        roughness: 0.62,
        metalness: 0.2,
        envMapIntensity: 0.55,
      }),
      innerRing: new THREE.MeshStandardMaterial({
        color: '#8E734E',
        roughness: 0.32,
        metalness: 0.68,
        envMapIntensity: 1.15,
      }),
      outerRing: new THREE.MeshStandardMaterial({
        color: '#2D323E',
        roughness: 0.38,
        metalness: 0.55,
        envMapIntensity: 0.9,
      }),
      contactShadow: new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      }),
      floor: createGalleryFloorMaterial(),
      alcoveBackdrop: new THREE.ShaderMaterial({
        uniforms: {
          uInner: { value: new THREE.Color('#191D26') },
          uMid: { value: new THREE.Color('#12151C') },
          uOuter: { value: air },
        },
        depthWrite: false,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec2 vUv;
          uniform vec3 uInner;
          uniform vec3 uMid;
          uniform vec3 uOuter;
          void main() {
            // Subtle architectural gallery alcove hint behind the 6 silhouettes
            float archX = 1.0 - smoothstep(0.18, 0.48, abs(vUv.x - 0.5));
            float archY = smoothstep(0.08, 0.24, vUv.y) * (1.0 - smoothstep(0.62, 0.92, vUv.y));
            float panel = archX * archY;
            vec2 centered = (vUv - vec2(0.5, 0.44)) * vec2(1.18, 1.75);
            float radial = pow(1.0 - smoothstep(0.0, 1.0, clamp(length(centered), 0.0, 1.0)), 1.75);
            vec3 col = mix(uOuter, uMid, radial * 0.85);
            col = mix(col, uInner, panel * 0.58 * radial);
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }
        `,
      }),
    }),
    [shadowTex],
  )

  useEffect(() => {
    return () => {
      mats.plinthBody.dispose()
      mats.innerRing.dispose()
      mats.outerRing.dispose()
      mats.contactShadow.dispose()
      mats.floor.dispose()
      mats.alcoveBackdrop.dispose()
      document.body.style.cursor = ''
      stageStore.set({ hover: null })
    }
  }, [mats])

  useFrame((state) => {
    const inScene = view.progress >= 6.0 && view.progress < 7.0
    if (wasInScene.current && !inScene) {
      meshHovered.current = null
      document.body.style.cursor = ''
      if (stageStore.get().hover) stageStore.set({ hover: null })
    }
    wasInScene.current = inScene

    const p = clamp01(view.progress - 6.0)
    if (meshHovered.current && p <= 0.72) {
      if (stageStore.get().hover === meshHovered.current) stageStore.set({ hover: null })
      meshHovered.current = null
      document.body.style.cursor = ''
    }

    tint(mats.floor.color, 0.9)
    tint(mats.plinthBody.color, 0.85)
    tint(mats.outerRing.color, 3.2)
    tint(mats.alcoveBackdrop.uniforms.uMid.value, 1.35)
    tint(mats.alcoveBackdrop.uniforms.uInner.value, 1.9)

    const elapsed = state.clock.elapsedTime
    const breatheGain = still() ? 0 : easeCamera(clamp01((p - 0.78) / 0.16))

    // 0. Hero PRODUCTS[0]: exact PresentationScene handoff at 0.00..0.08 -> (-0.64, y0, +0.28)
    const heroMove = easeCamera(clamp01((p - 0.08) / 0.42))
    const g0 = garmentRefs.current[0]
    if (g0) {
      const s0 = COLLECTION_LAYOUT[0]
      const breath = Math.sin(elapsed * 0.85) * 0.007 * breatheGain
      g0.visible = true
      g0.position.set(
        THREE.MathUtils.lerp(0, s0.targetX, heroMove),
        s0.targetY + breath,
        THREE.MathUtils.lerp(0, s0.targetZ, heroMove),
      )
      g0.rotation.set(0, 0, 0)
      g0.scale.setScalar(1)
    }
    if (heroPlinthRef.current) {
      const s0 = COLLECTION_LAYOUT[0]
      const padScaleXZ = THREE.MathUtils.lerp(1.0, 0.38, heroMove)
      heroPlinthRef.current.position.set(
        THREE.MathUtils.lerp(0, s0.targetX, heroMove),
        s0.plinthY,
        THREE.MathUtils.lerp(0, s0.targetZ, heroMove),
      )
      heroPlinthRef.current.scale.set(padScaleXZ, 1, padScaleXZ)
    }

    // 1. Mid-wing left PRODUCTS[1] (-5.4 -> -1.94, z = -0.22) over 0.16..0.46
    const enter1 = easeCamera(clamp01((p - 0.16) / 0.3))
    const g1 = garmentRefs.current[1]
    const p1 = plinthRefs.current[1]
    if (g1) {
      const s1 = COLLECTION_LAYOUT[1]
      g1.visible = enter1 > 0.004
      if (g1.visible) {
        const breath = Math.sin(elapsed * 0.85 + 1.1) * 0.007 * breatheGain
        g1.position.set(
          THREE.MathUtils.lerp(-5.4, s1.targetX, enter1),
          s1.targetY + breath,
          s1.targetZ,
        )
        g1.rotation.set(0, THREE.MathUtils.lerp(0.14, 0.04, enter1), 0)
        g1.scale.setScalar(THREE.MathUtils.lerp(0.94, 1.0, enter1))
      }
    }
    if (p1) {
      const s1 = COLLECTION_LAYOUT[1]
      const plinthK = easeCamera(clamp01((p - 0.14) / 0.28))
      p1.visible = plinthK > 0.004
      p1.position.set(s1.targetX, THREE.MathUtils.lerp(-1.14, s1.plinthY, plinthK), s1.targetZ)
      p1.scale.setScalar(THREE.MathUtils.lerp(0.65, 1.0, plinthK))
    }

    // 2. Center-right PRODUCTS[2] (+5.4 -> +0.64, z = -0.10) over 0.20..0.50
    const enter2 = easeCamera(clamp01((p - 0.2) / 0.3))
    const g2 = garmentRefs.current[2]
    const p2 = plinthRefs.current[2]
    if (g2) {
      const s2 = COLLECTION_LAYOUT[2]
      g2.visible = enter2 > 0.004
      if (g2.visible) {
        const breath = Math.sin(elapsed * 0.85 + 2.2) * 0.007 * breatheGain
        g2.position.set(
          THREE.MathUtils.lerp(5.4, s2.targetX, enter2),
          s2.targetY + breath,
          s2.targetZ,
        )
        g2.rotation.set(0, THREE.MathUtils.lerp(-0.14, -0.02, enter2), 0)
        g2.scale.setScalar(THREE.MathUtils.lerp(0.94, 1.0, enter2))
      }
    }
    if (p2) {
      const s2 = COLLECTION_LAYOUT[2]
      const plinthK = easeCamera(clamp01((p - 0.18) / 0.28))
      p2.visible = plinthK > 0.004
      p2.position.set(s2.targetX, THREE.MathUtils.lerp(-1.14, s2.plinthY, plinthK), s2.targetZ)
      p2.scale.setScalar(THREE.MathUtils.lerp(0.65, 1.0, plinthK))
    }

    // 3. Outer left PRODUCTS[3] (-6.4 -> -3.20, z = -0.62) over 0.36..0.66
    const enter3 = easeCamera(clamp01((p - 0.36) / 0.3))
    const g3 = garmentRefs.current[3]
    const p3 = plinthRefs.current[3]
    if (g3) {
      const s3 = COLLECTION_LAYOUT[3]
      g3.visible = enter3 > 0.004
      if (g3.visible) {
        const breath = Math.sin(elapsed * 0.85 + 3.3) * 0.007 * breatheGain
        g3.position.set(
          THREE.MathUtils.lerp(-6.4, s3.targetX, enter3),
          s3.targetY + breath,
          s3.targetZ,
        )
        g3.rotation.set(0, THREE.MathUtils.lerp(0.2, 0.08, enter3), 0)
        g3.scale.setScalar(THREE.MathUtils.lerp(0.94, 1.0, enter3))
      }
    }
    if (p3) {
      const s3 = COLLECTION_LAYOUT[3]
      const plinthK = easeCamera(clamp01((p - 0.34) / 0.28))
      p3.visible = plinthK > 0.004
      p3.position.set(s3.targetX, THREE.MathUtils.lerp(-1.14, s3.plinthY, plinthK), s3.targetZ)
      p3.scale.setScalar(THREE.MathUtils.lerp(0.65, 1.0, plinthK))
    }

    // 4. Mid-right PRODUCTS[4] (+6.2 -> +1.96, z = -0.32) over 0.40..0.70
    const enter4 = easeCamera(clamp01((p - 0.4) / 0.3))
    const g4 = garmentRefs.current[4]
    const p4 = plinthRefs.current[4]
    if (g4) {
      const s4 = COLLECTION_LAYOUT[4]
      g4.visible = enter4 > 0.004
      if (g4.visible) {
        const breath = Math.sin(elapsed * 0.85 + 4.4) * 0.007 * breatheGain
        g4.position.set(
          THREE.MathUtils.lerp(6.2, s4.targetX, enter4),
          s4.targetY + breath,
          s4.targetZ,
        )
        g4.rotation.set(0, THREE.MathUtils.lerp(-0.18, -0.05, enter4), 0)
        g4.scale.setScalar(THREE.MathUtils.lerp(0.94, 1.0, enter4))
      }
    }
    if (p4) {
      const s4 = COLLECTION_LAYOUT[4]
      const plinthK = easeCamera(clamp01((p - 0.38) / 0.28))
      p4.visible = plinthK > 0.004
      p4.position.set(s4.targetX, THREE.MathUtils.lerp(-1.14, s4.plinthY, plinthK), s4.targetZ)
      p4.scale.setScalar(THREE.MathUtils.lerp(0.65, 1.0, plinthK))
    }

    // 5. Outer right PRODUCTS[5] (+6.8 -> +3.30, z = -0.62) over 0.50..0.80
    const enter5 = easeCamera(clamp01((p - 0.5) / 0.3))
    const g5 = garmentRefs.current[5]
    const p5 = plinthRefs.current[5]
    if (g5) {
      const s5 = COLLECTION_LAYOUT[5]
      g5.visible = enter5 > 0.004
      if (g5.visible) {
        const breath = Math.sin(elapsed * 0.85 + 5.5) * 0.007 * breatheGain
        g5.position.set(
          THREE.MathUtils.lerp(6.8, s5.targetX, enter5),
          s5.targetY + breath,
          s5.targetZ,
        )
        g5.rotation.set(0, THREE.MathUtils.lerp(-0.2, -0.08, enter5), 0)
        g5.scale.setScalar(THREE.MathUtils.lerp(0.94, 1.0, enter5))
      }
    }
    if (p5) {
      const s5 = COLLECTION_LAYOUT[5]
      const plinthK = easeCamera(clamp01((p - 0.48) / 0.28))
      p5.visible = plinthK > 0.004
      p5.position.set(s5.targetX, THREE.MathUtils.lerp(-1.14, s5.plinthY, plinthK), s5.targetZ)
      p5.scale.setScalar(THREE.MathUtils.lerp(0.65, 1.0, plinthK))
    }
  })

  return (
    <group scale={narrow ? 0.78 : 1}>
      {/* Calibrated High-Craft Dark-Garment Lighting Rig */}
      <hemisphereLight args={['#FBF8F5', '#332E2B', 0.28]} />
      {/* Soft overhead-front cool-ivory sculptural key (calibrated so Raw Ivory never clips) */}
      <directionalLight
        position={[0, 4.8, 5.2]}
        color="#FFFDFB"
        intensity={1.68}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0002}
        shadow-normalBias={0.02}
        shadow-radius={10}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={4}
        shadow-camera-bottom={-4}
        shadow-camera-near={1}
        shadow-camera-far={20}
      />
      {/* Warm champagne right rear edge-rim */}
      <directionalLight position={[5.6, 2.2, -3.4]} color="#E9C58B" intensity={2.9} />
      {/* Cool platinum left rear edge-rim */}
      <directionalLight position={[-5.6, 2.2, -3.4]} color="#E2E4EC" intensity={2.7} />
      {/* Dedicated subtle front-low fill so dark chest folds stay velvety charcoal */}
      <directionalLight position={[0, -0.6, 5.5]} color="#F3EEEA" intensity={0.44} />

      {/* Dark architectural gallery alcove hint (#12151C / #191D26 fading cleanly to #0E1015) */}
      <mesh position={[0, 0.85, -5.4]} material={mats.alcoveBackdrop} renderOrder={-1}>
        <planeGeometry args={[28, 16]} />
      </mesh>

      {/* Deep dark architectural satin-slate floor (#0D0F14) with smooth distance & horizon fade */}
      <mesh
        position={[0, FLOOR_Y, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={mats.floor}
        receiveShadow
      >
        <planeGeometry args={[34, 24]} />
      </mesh>

      {/* Hero plinth (starts matching PresentationScene DarkObsidianPlinth 1:1, refines to gallery pad) */}
      <group ref={heroPlinthRef} position={[0, PLINTH_Y, 0]}>
        <mesh material={mats.plinthBody} receiveShadow>
          <cylinderGeometry args={[1.74, 1.78, 0.08, 72]} />
        </mesh>
        <mesh position={[0, 0.0406, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.innerRing}>
          <ringGeometry args={[0.635, 0.645, 72]} />
        </mesh>
        <mesh position={[0, 0.0406, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.outerRing}>
          <ringGeometry args={[1.076, 1.084, 72]} />
        </mesh>
        <mesh position={[0, 0.0406, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.outerRing}>
          <ringGeometry args={[1.536, 1.544, 72]} />
        </mesh>
        <mesh
          position={[0, 0.0412, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={mats.contactShadow}
          renderOrder={1}
        >
          <circleGeometry args={[0.92, 48]} />
        </mesh>
      </group>

      {/* Individual slim matte-obsidian circular plinth pads for PRODUCTS[1..5] */}
      {COLLECTION_LAYOUT.slice(1).map((spot) => (
        <group
          key={`plinth-${spot.index}`}
          ref={(el) => {
            plinthRefs.current[spot.index] = el
          }}
          position={[spot.targetX, spot.plinthY, spot.targetZ]}
          visible={false}
        >
          <mesh material={mats.plinthBody} receiveShadow>
            <cylinderGeometry args={[0.66, 0.68, 0.08, 48]} />
          </mesh>
          <mesh position={[0, 0.0406, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.innerRing}>
            <ringGeometry args={[0.242, 0.252, 48]} />
          </mesh>
          <mesh position={[0, 0.0406, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.outerRing}>
            <ringGeometry args={[0.41, 0.418, 48]} />
          </mesh>
          <mesh position={[0, 0.0406, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.outerRing}>
            <ringGeometry args={[0.582, 0.59, 48]} />
          </mesh>
          <mesh
            position={[0, 0.0412, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            material={mats.contactShadow}
            renderOrder={1}
          >
            <circleGeometry args={[0.36, 36]} />
          </mesh>
        </group>
      ))}

      {/* All 6 real catalogue garments (100% opaque, distinct colourways, zero overlap) */}
      {COLLECTION_LAYOUT.map((spot) => {
        const product = PRODUCTS[spot.index]
        return (
          <group
            key={product.slug}
            ref={(el) => {
              garmentRefs.current[spot.index] = el
            }}
            position={[spot.index === 0 ? 0 : spot.targetX, spot.targetY, spot.index === 0 ? 0 : spot.targetZ]}
            visible={spot.index === 0}
            onPointerOver={(e) => {
              e.stopPropagation()
              const localP = clamp01(view.progress - 6.0)
              if (view.progress < 6.0 || view.progress >= 7.0 || localP <= 0.72) return
              meshHovered.current = product.slug
              stageStore.set({ hover: product.slug })
              document.body.style.cursor = 'pointer'
            }}
            onPointerOut={(e) => {
              e.stopPropagation()
              if (meshHovered.current === product.slug) meshHovered.current = null
              if (stageStore.get().hover === product.slug) stageStore.set({ hover: null })
              document.body.style.cursor = ''
            }}
            onClick={(e) => {
              e.stopPropagation()
              const localP = clamp01(view.progress - 6.0)
              if (view.progress < 6.0 || view.progress >= 7.0 || localP <= 0.72) return
              stageStore.set({ selected: product.slug })
              openProduct(product.slug)
            }}
          >
            <Shirt
              colour={product.colours[spot.colourIdx % product.colours.length].hex}
              silhouette={product.silhouette}
              fabric={fabricOf(product.slug)}
              sway={0}
              scale={1}
              mark={spot.mark}
              highlight={hover === product.slug ? 1 : 0}
            />
          </group>
        )
      })}
    </group>
  )
}
