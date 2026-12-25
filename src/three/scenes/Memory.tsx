import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Shirt } from '../Shirt'
import { still, tint } from '../air'
import { fabricOf } from '../../lib/fabrics'
import { PRODUCTS } from '../../lib/products'
import { clamp01, easeCamera, view } from '../../lib/scenes'
import { useNarrowView } from '../useNarrowView'
import { buildBraidedYarnGeometry, createBraidedYarnMaterial } from '../yarn'

/**
 * Scene 10 — Dark Obsidian Horizon & Final Braided Silk Thread (view.progress = 8.98..10.00, #08090C).
 *
 * Full-circle closing return to Scene 01's 6-ply braided silk thread:
 *   - Hero garment (PRODUCTS[0] *The Quiet One*, Raw Ivory #e9e3d6) poised right-of-center
 *     (x = 0.82, y = -0.58, z = 0.15) above a slim matte dark obsidian circular plinth pad (r = 0.85)
 *   - Entire left half (x < 0) remains calm, dark, and unobstructed for closing manifesto & CTAs
 *   - Luminous 6-ply braided champagne-and-platinum silk thread glides organically from behind
 *     the lower plinth right-edge smoothly out toward the far right horizon
 */

const HERO_PRODUCT = PRODUCTS[0]
const HERO_POS: [number, number, number] = [0.82, -0.58, 0.15]
const PLINTH_Y = -0.62
const FLOOR_Y = -0.66

let memoryShadowTex: THREE.CanvasTexture | null = null
function getMemoryContactShadowTex(): THREE.CanvasTexture {
  if (memoryShadowTex) return memoryShadowTex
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
  memoryShadowTex = tex
  return tex
}

/**
 * Calm deep obsidian satin floor fading seamlessly into #08090C depth (zero abrupt horizon edge).
 */
function createObsidianHorizonFloorMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    specularIntensity: 0.25, // no rim-light glare under the captions
    color: '#0B0D12',
    roughness: 0.58,
    metalness: 0.16,
    envMapIntensity: 0.44,
    transparent: true,
    opacity: 1,
  })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMemFloorWorld;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nvMemFloorWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMemFloorWorld;')
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        float radialFade = 1.0 - smoothstep(2.4, 7.6, length(vec2((vMemFloorWorld.x - 0.65) * 0.8, vMemFloorWorld.z - 0.15)));
        float rearFade = smoothstep(-4.2, -1.0, vMemFloorWorld.z);
        float floorMask = radialFade * rearFade;
        gl_FragColor.a *= floorMask;`,
      )
  }
  mat.customProgramCacheKey = () => 'ever-memory-floor-fade-v2'
  return mat
}

export function Memory() {
  const narrow = useNarrowView()
  const rootRef = useRef<THREE.Group>(null)
  const heroRef = useRef<THREE.Group>(null)
  const plinthRef = useRef<THREE.Group>(null)

  const shadowTex = useMemo(getMemoryContactShadowTex, [])

  const mats = useMemo(
    () => ({
      floor: createObsidianHorizonFloorMaterial(),
      plinthBody: new THREE.MeshStandardMaterial({
        color: '#111319',
        roughness: 0.62,
        metalness: 0.2,
        envMapIntensity: 0.55,
      }),
      champagneRing: new THREE.MeshStandardMaterial({
        color: '#C9AD82',
        roughness: 0.3,
        metalness: 0.7,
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
    }),
    [shadowTex],
  )

  const yarnGeo = useMemo(() => {
    const pts = [
      new THREE.Vector3(0.32, -0.59, -0.62),
      new THREE.Vector3(1.36, -0.55, 0.34),
      new THREE.Vector3(2.05, -0.32, 0.44),
      new THREE.Vector3(2.88, -0.04, -0.08),
      new THREE.Vector3(3.85, 0.18, -0.78),
    ]
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5)
    return buildBraidedYarnGeometry({
      curve,
      tubularSegments: 260,
      radialSegments: 8,
      baseRadius: 0.017,
      twists: 28,
      primaryPlies: 6,
      whisperPlies: 2,
      taperStart: 0.04,
      taperEnd: 0.06,
      plyColors: ['#E2C28B', '#F5F1E8', '#C0D2E4', '#D4B27D', '#EDE6D8', '#D3DFEC'],
      whisperColors: ['#F5E6C8', '#DCE8F6'],
    })
  }, [])

  const { material: yarnMat, depthMaterial: yarnDepthMat, uniforms: yarnUniforms } = useMemo(
    () =>
      createBraidedYarnMaterial({
        initialDraw: 0.08,
        initialTail: 0.0,
        normalScale: 0.94,
        albedoBaseHex: '#E2C28B',
        albedoHighlightHex: '#F5F1E8',
        sheenColorHex: '#FAF0DE',
        rimWarmHex: '#F5E6C8',
        rimCoolHex: '#DCE8F6',
        rimIntensity: 0.74,
        cacheKeySuffix: 'memory-closing',
      }),
    [],
  )

  useEffect(() => {
    return () => {
      yarnGeo.dispose()
      yarnMat.dispose()
      yarnDepthMat.dispose()
      mats.floor.dispose()
      mats.plinthBody.dispose()
      mats.champagneRing.dispose()
      mats.outerRing.dispose()
      mats.contactShadow.dispose()
    }
  }, [yarnGeo, yarnMat, yarnDepthMat, mats])

  useFrame((state) => {
    const visible = view.progress >= 8.98
    if (rootRef.current) rootRef.current.visible = visible
    if (!visible) return

    tint(mats.floor.color, 0.9)
    tint(mats.plinthBody.color, 1.3)
    tint(mats.outerRing.color, 3.2)

    const l = clamp01(view.progress - 9.0)

    // Smooth luminous sweep of the 6-ply braided champagne-and-platinum thread toward the right horizon
    const drawK = 0.08 + 0.92 * easeCamera(clamp01((l - 0.04) / 0.5))
    yarnUniforms.uDraw.value = drawK

    // Hero garment & plinth settle calmly into poised right-of-center portrait placement
    const settleK = easeCamera(clamp01(l / 0.36))
    const breath = still() ? 0 : Math.sin(state.clock.elapsedTime * 0.72) * 0.005
    if (heroRef.current) {
      heroRef.current.position.set(
        THREE.MathUtils.lerp(HERO_POS[0] + 0.14, HERO_POS[0], settleK),
        HERO_POS[1] + breath,
        THREE.MathUtils.lerp(HERO_POS[2] - 0.24, HERO_POS[2], settleK),
      )
      heroRef.current.rotation.set(0, THREE.MathUtils.lerp(-0.14, -0.06, settleK), 0)
    }
    if (plinthRef.current) {
      plinthRef.current.position.set(
        THREE.MathUtils.lerp(HERO_POS[0] + 0.14, HERO_POS[0], settleK),
        PLINTH_Y,
        THREE.MathUtils.lerp(HERO_POS[2] - 0.24, HERO_POS[2], settleK),
      )
    }
  })

  return (
    <group
      ref={rootRef}
      scale={narrow ? 0.76 : 1}
      // on a phone the garment stands below the closing copy, not behind it
      position={narrow ? [-0.62, -1.3, 0] : [0, 0, 0]}
    >
      {/* Dual cool/warm dark studio rim & sculptural key lighting */}
      <hemisphereLight args={['#FBF8F5', '#2E2228', 0.22]} />
      <directionalLight
        position={[-2.6, 3.8, 4.2]}
        color="#FFFDFB"
        intensity={2.2}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0002}
        shadow-normalBias={0.02}
        shadow-radius={10}
        shadow-camera-left={-2.5}
        shadow-camera-right={3.5}
        shadow-camera-top={2.5}
        shadow-camera-bottom={-2.5}
        shadow-camera-near={1}
        shadow-camera-far={16}
      />
      <directionalLight position={[4.2, 1.8, -2.6]} color="#E9C58B" intensity={2.5} />
      <directionalLight position={[-3.2, 1.6, -2.4]} color="#E2E4EC" intensity={1.9} />
      <directionalLight position={[0.82, -0.5, 4.6]} color="#F3EEEA" intensity={0.34} />

      {/* Calm deep obsidian satin floor fading seamlessly into #08090C depth */}
      <mesh
        position={[0.65, FLOOR_Y, 0.15]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={mats.floor}
        receiveShadow
      >
        <planeGeometry args={[26, 20]} />
      </mesh>

      {/* Slim matte dark obsidian circular plinth pad (r = 0.85) with champagne hairline ring */}
      <group ref={plinthRef} position={[HERO_POS[0], PLINTH_Y, HERO_POS[2]]}>
        <mesh material={mats.plinthBody} receiveShadow>
          <cylinderGeometry args={[0.85, 0.88, 0.08, 64]} />
        </mesh>
        <mesh position={[0, 0.0406, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.champagneRing}>
          <ringGeometry args={[0.735, 0.745, 72]} />
        </mesh>
        <mesh position={[0, 0.0406, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.outerRing}>
          <ringGeometry args={[0.822, 0.83, 72]} />
        </mesh>
        <mesh
          position={[0, 0.0412, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={mats.contactShadow}
          renderOrder={1}
        >
          <circleGeometry args={[0.56, 48]} />
        </mesh>
      </group>

      {/* Hero Garment: PRODUCTS[0] The Quiet One (Raw Ivory #e9e3d6) poised right-of-center */}
      <group ref={heroRef} position={HERO_POS} rotation={[0, -0.06, 0]}>
        <Shirt
          colour={HERO_PRODUCT.colours[0].hex}
          silhouette={HERO_PRODUCT.silhouette}
          fabric={fabricOf(HERO_PRODUCT.slug)}
          sway={0}
          scale={1}
          mark
        />
      </group>

      {/* Final luminous 6-ply braided champagne-and-platinum silk thread (100% opaque) */}
      <mesh
        geometry={yarnGeo}
        material={yarnMat}
        customDepthMaterial={yarnDepthMat}
        frustumCulled={false}
        renderOrder={2}
      />
    </group>
  )
}
