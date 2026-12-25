import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Shirt, TARGET_HEIGHT } from '../Shirt'
import { air, tint } from '../air'
import { buildEverLogo } from '../../lib/glyphs'
import { fabricOf } from '../../lib/fabrics'
import { PRODUCTS } from '../../lib/products'
import { clamp01, easeCamera, view } from '../../lib/scenes'
import { getStoneBronzeGrain } from '../../lib/textures'
import { useNarrowView } from '../useNarrowView'
import { COLLECTION_LAYOUT } from './Collection'

/**
 * Scene 07 — Monumental Dark-Stone Flagship Portal (view.progress = 7.00..8.00).
 *
 * Exact zero-jump handoff from Scene 06 (CollectionScene) at view.progress = 7.00:
 *   0.00       Same 6 <Shirt> garments & dark obsidian plinth pads at settled CollectionScene coords.
 *   0.00..0.42 Garments glide straight back onto the rear Dark Luxury Showroom rail (z = -3.52, +0.13 lift)
 *              while gallery plinth pads sink quietly away and floor eases -1.00 -> -0.82.
 *   0.06..0.34 Towering monolithic dark fluted obsidian-slate portal (#13161E walls, #1E222D fluted
 *              jamb pilasters, recessed warm champagne #D4B27D light slits, brushed champagne EVER
 *              frieze) + interior Dark Luxury Showroom prelude emerge cleanly.
 *   0.34..1.00 Camera glides monotonically forward through the portal (z: 11.2 -> 3.35),
 *              landing at Showroom.tsx's exact OVERVIEW_START_POS [0, 0.14, 3.35] (fov 40).
 */

const SHIRT_Y = -0.67
const FLOOR_START_Y = -1.0
const FLOOR_END_Y = -0.82
const RAIL_LIFT = 0.13
const RAIL_Y = 1.02
const RAIL_Z = -3.52

const SHOWROOM_RAIL_SPOTS = [
  { index: 3, railX: -3.1 },
  { index: 1, railX: -1.86 },
  { index: 0, railX: -0.62 },
  { index: 2, railX: 0.62 },
  { index: 4, railX: 1.86 },
  { index: 5, railX: 3.1 },
].map((item) => {
  const layout = COLLECTION_LAYOUT[item.index]
  const product = PRODUCTS[item.index]
  return {
    ...layout,
    product,
    railX: item.railX,
    railY: SHIRT_Y + TARGET_HEIGHT * (1 - product.silhouette.bodyLength) + RAIL_LIFT,
  }
})

/** The gallery's walls and floor, in the colour of the scene. Shared with Showroom so the room does not jump at 8.00. */
export function tintRoom(m: {
  monolithicWall: THREE.MeshStandardMaterial
  sideWall: THREE.MeshStandardMaterial
  flutedPilaster: THREE.MeshStandardMaterial
  floor: THREE.MeshStandardMaterial
  showroomPlinth: THREE.MeshStandardMaterial
}) {
  tint(m.monolithicWall.color, 1.25)
  tint(m.sideWall.color, 1.25)
  tint(m.flutedPilaster.color, 2)
  tint(m.floor.color, 0.9)
  tint(m.showroomPlinth.color, 1.6)
}

const FLUTE_OFFSETS = [-0.22, -0.075, 0.075, 0.22] as const

function syncMaterialFade(
  materials: THREE.Material[],
  opacity: number,
  lastTransparent: { current: boolean },
) {
  const wantTransparent = opacity < 0.999
  const changed = lastTransparent.current !== wantTransparent
  lastTransparent.current = wantTransparent
  for (let i = 0; i < materials.length; i++) {
    const m = materials[i]
    m.opacity = wantTransparent ? opacity : 1
    if (changed) {
      m.transparent = wantTransparent
      m.needsUpdate = true
    }
  }
}

function createRecessedSlitMaterial(
  colorHex: string,
  axis: 'y' | 'x',
  cacheKey: string,
): { material: THREE.ShaderMaterial; uniforms: { uOpacity: { value: number } } } {
  const uniforms = {
    uColor: { value: new THREE.Color(colorHex) },
    uOpacity: { value: 0 },
  }
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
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
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        float t = ${axis === 'y' ? 'vUv.y' : 'vUv.x'};
        float taper = smoothstep(0.0, 0.16, t) * smoothstep(1.0, 0.84, t);
        float core = 0.52 + 0.48 * taper;
        float alpha = taper * uOpacity * 0.88;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(uColor * core, alpha);
      }
    `,
  })
  material.customProgramCacheKey = () => cacheKey
  return { material, uniforms }
}

export function Doorway() {
  const narrow = useNarrowView()
  const garmentRefs = useRef<(THREE.Group | null)[]>([])
  const plinthGroupRef = useRef<THREE.Group>(null)
  const portalRef = useRef<THREE.Group>(null)
  const interiorRef = useRef<THREE.Group>(null)
  const floorRef = useRef<THREE.Mesh>(null)
  const cycloramaRef = useRef<THREE.Mesh>(null)

  const keyRef = useRef<THREE.DirectionalLight>(null)
  const warmRimRef = useRef<THREE.DirectionalLight>(null)
  const coolRimRef = useRef<THREE.DirectionalLight>(null)
  const fillRef = useRef<THREE.DirectionalLight>(null)
  const trackPoolRef = useRef<THREE.PointLight>(null)
  const portalRimRef = useRef<THREE.DirectionalLight>(null)

  const lastArchTransparent = useRef(true)
  const lastPlinthTransparent = useRef(false)

  const everLogo = useMemo(() => buildEverLogo(0.036), [])

  const mats = useMemo(() => {
    const stoneGrain = getStoneBronzeGrain()
    const monolithicWall = new THREE.MeshStandardMaterial({
      color: '#13161E',
      roughness: 0.88,
      metalness: 0.08,
      roughnessMap: stoneGrain,
      transparent: true,
      opacity: 0,
    })
    const alcoveDark = new THREE.MeshStandardMaterial({
      color: '#181B24',
      roughness: 0.92,
      metalness: 0.05,
      transparent: true,
      opacity: 0,
    })
    const sideWall = new THREE.MeshStandardMaterial({
      color: '#151821',
      roughness: 0.88,
      metalness: 0.08,
      transparent: true,
      opacity: 0,
    })
    const portalStone = new THREE.MeshStandardMaterial({
      color: '#171A23',
      roughness: 0.8,
      metalness: 0.12,
      roughnessMap: stoneGrain,
      transparent: true,
      opacity: 0,
    })
    const flutedPilaster = new THREE.MeshStandardMaterial({
      color: '#1E222D',
      roughness: 0.68,
      metalness: 0.18,
      transparent: true,
      opacity: 0,
    })
    const revealBronze = new THREE.MeshStandardMaterial({
      color: '#242834',
      roughness: 0.48,
      metalness: 0.35,
      transparent: true,
      opacity: 0,
    })
    const friezeChampagne = new THREE.MeshStandardMaterial({
      color: '#D4B27D',
      roughness: 0.3,
      metalness: 0.72,
      roughnessMap: stoneGrain,
      envMapIntensity: 1.25,
      transparent: true,
      opacity: 0,
    })
    const railChampagne = new THREE.MeshStandardMaterial({
      color: '#9A8262',
      roughness: 0.36,
      metalness: 0.65,
      envMapIntensity: 1.1,
      transparent: true,
      opacity: 0,
    })
    const showroomPlinth = new THREE.MeshStandardMaterial({
      color: '#1A1D26',
      roughness: 0.72,
      metalness: 0.16,
      roughnessMap: stoneGrain,
      transparent: true,
      opacity: 0,
    })
    const champagneReveal = new THREE.MeshStandardMaterial({
      color: '#8E734E',
      roughness: 0.34,
      metalness: 0.66,
      transparent: true,
      opacity: 0,
    })
    const floor = new THREE.MeshPhysicalMaterial({
      specularIntensity: 0.25, // no rim-light glare under the captions
      color: '#0D0F14',
      roughness: 0.72,
      metalness: 0.14,
      envMapIntensity: 0.45,
    })
    const galleryPlinth = new THREE.MeshStandardMaterial({
      color: '#111319',
      roughness: 0.62,
      metalness: 0.2,
      transparent: false,
      opacity: 1,
    })
    const galleryRing = new THREE.MeshStandardMaterial({
      color: '#8E734E',
      roughness: 0.32,
      metalness: 0.68,
      transparent: false,
      opacity: 1,
    })
    const cyclorama = new THREE.ShaderMaterial({
      uniforms: {
        uInner: { value: new THREE.Color('#191D26') },
        uMid: { value: new THREE.Color('#12151C') },
        uOuter: { value: air },
        uOpacity: { value: 1 },
      },
      transparent: true,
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
        uniform float uOpacity;
        void main() {
          float archX = 1.0 - smoothstep(0.18, 0.48, abs(vUv.x - 0.5));
          float archY = smoothstep(0.08, 0.24, vUv.y) * (1.0 - smoothstep(0.62, 0.92, vUv.y));
          float panel = archX * archY;
          vec2 centered = (vUv - vec2(0.5, 0.44)) * vec2(1.18, 1.75);
          float radial = pow(1.0 - smoothstep(0.0, 1.0, clamp(length(centered), 0.0, 1.0)), 1.75);
          vec3 col = mix(uOuter, uMid, radial * 0.85);
          col = mix(col, uInner, panel * 0.58 * radial);
          gl_FragColor = vec4(col, uOpacity);
          #include <colorspace_fragment>
        }
      `,
    })
    const vertSlit = createRecessedSlitMaterial('#D4B27D', 'y', 'ever-doorway-slit-v')
    const horizSlit = createRecessedSlitMaterial('#D4B27D', 'x', 'ever-doorway-slit-h')

    return {
      monolithicWall,
      alcoveDark,
      sideWall,
      portalStone,
      flutedPilaster,
      revealBronze,
      friezeChampagne,
      railChampagne,
      showroomPlinth,
      champagneReveal,
      floor,
      galleryPlinth,
      galleryRing,
      cyclorama,
      vertSlit,
      horizSlit,
    }
  }, [])

  const archMats = useMemo(
    () => [
      mats.monolithicWall,
      mats.alcoveDark,
      mats.sideWall,
      mats.portalStone,
      mats.flutedPilaster,
      mats.revealBronze,
      mats.friezeChampagne,
      mats.railChampagne,
      mats.showroomPlinth,
      mats.champagneReveal,
    ],
    [mats],
  )

  const plinthFadeMats = useMemo(() => [mats.galleryPlinth, mats.galleryRing], [mats])

  const hangers = useMemo(
    () =>
      SHOWROOM_RAIL_SPOTS.map((spot) => {
        const collarTop = SHIRT_Y + TARGET_HEIGHT + RAIL_LIFT
        const neckY = collarTop - 0.05
        const armCenterY = neckY - 0.113
        const stemBottom = neckY - 0.095
        const stemLen = Math.max(0.12, RAIL_Y - stemBottom)
        return {
          x: spot.railX,
          armCenterY,
          stemLen,
          stemY: stemBottom + stemLen * 0.5,
        }
      }),
    [],
  )

  useEffect(() => {
    return () => {
      everLogo.parts.forEach((g) => g.dispose())
      archMats.forEach((m) => m.dispose())
      mats.floor.dispose()
      mats.galleryPlinth.dispose()
      mats.galleryRing.dispose()
      mats.cyclorama.dispose()
      mats.vertSlit.material.dispose()
      mats.horizSlit.material.dispose()
    }
  }, [everLogo, archMats, mats])

  useFrame(() => {
    const p = clamp01(view.progress - 7.0)

    tintRoom(mats)
    tint(mats.alcoveDark.color, 0.85)
    tint(mats.portalStone.color, 1.5)
    tint(mats.revealBronze.color, 2.6)
    tint(mats.galleryPlinth.color, 0.85)
    tint(mats.cyclorama.uniforms.uMid.value, 1.35)
    tint(mats.cyclorama.uniforms.uInner.value, 1.9)

    // 1. Garments glide from Collection.tsx horseshoe positions onto the rear showroom rail (0.00..0.42)
    const railK = easeCamera(clamp01(p / 0.42))
    for (let i = 0; i < SHOWROOM_RAIL_SPOTS.length; i++) {
      const g = garmentRefs.current[i]
      if (!g) continue
      const spot = SHOWROOM_RAIL_SPOTS[i]
      g.position.set(
        THREE.MathUtils.lerp(spot.targetX, spot.railX, railK),
        THREE.MathUtils.lerp(spot.targetY, spot.railY, railK),
        THREE.MathUtils.lerp(spot.targetZ, RAIL_Z, railK),
      )
      // Gently align yaw to 0 as garments hang on the rail
      const startYaw =
        spot.index === 3
          ? 0.08
          : spot.index === 1
            ? 0.04
            : spot.index === 2
              ? -0.02
              : spot.index === 4
                ? -0.05
                : spot.index === 5
                  ? -0.08
                  : 0
      g.rotation.set(0, THREE.MathUtils.lerp(startYaw, 0, railK), 0)
    }

    // 2. Collection plinths & cyclorama exit smoothly (0.00..0.22) without popping
    const plinthOutK = easeCamera(clamp01(p / 0.22))
    if (plinthGroupRef.current) {
      const showPlinths = plinthOutK < 0.996
      plinthGroupRef.current.visible = showPlinths
      if (showPlinths) {
        plinthGroupRef.current.position.y = -0.35 * plinthOutK
        syncMaterialFade(plinthFadeMats, 1 - plinthOutK, lastPlinthTransparent)
      }
    }

    if (cycloramaRef.current) {
      const cycK = 1 - easeCamera(clamp01(p / 0.18))
      cycloramaRef.current.visible = cycK > 0.004
      mats.cyclorama.uniforms.uOpacity.value = cycK
    }

    // 3. Continuous dark satin-slate floor eases smoothly from Collection (-1.00) to Showroom (-0.82)
    const floorEase = easeCamera(clamp01((p - 0.08) / 0.36))
    if (floorRef.current) {
      floorRef.current.position.y = THREE.MathUtils.lerp(FLOOR_START_Y, FLOOR_END_Y, floorEase)
    }

    // 4. Monolithic dark-stone portal facade & Dark Luxury Showroom interior emerge (0.06..0.34)
    const archK = easeCamera(clamp01((p - 0.06) / 0.28))
    const showArch = archK > 0.002

    if (interiorRef.current) interiorRef.current.visible = showArch
    if (portalRef.current) {
      // Camera passes z = +4.6 around p = 0.84; keep portal visible cleanly until p = 0.86
      portalRef.current.visible = showArch && p < 0.86
    }
    if (showArch) {
      syncMaterialFade(archMats, archK, lastArchTransparent)
      const slitFadeOut = 1 - easeCamera(clamp01((p - 0.78) / 0.1))
      const slitOpacity = archK * slitFadeOut
      mats.vertSlit.uniforms.uOpacity.value = slitOpacity
      mats.horizSlit.uniforms.uOpacity.value = slitOpacity
    }

    // 5. Calibrated dark-luxury lighting transitions from Collection gallery -> Flagship threshold -> Interior
    const interiorLightK = easeCamera(clamp01((p - 0.24) / 0.68))
    if (keyRef.current) {
      keyRef.current.position.set(
        THREE.MathUtils.lerp(0, -2.4, interiorLightK),
        THREE.MathUtils.lerp(4.8, 5.4, interiorLightK),
        THREE.MathUtils.lerp(5.2, 2.2, interiorLightK),
      )
      keyRef.current.intensity = THREE.MathUtils.lerp(1.75, 1.48, interiorLightK)
    }
    if (warmRimRef.current) {
      warmRimRef.current.intensity = THREE.MathUtils.lerp(2.9, 2.2, interiorLightK)
    }
    if (coolRimRef.current) {
      coolRimRef.current.intensity = THREE.MathUtils.lerp(2.7, 2.0, interiorLightK)
    }
    if (fillRef.current) {
      fillRef.current.intensity = THREE.MathUtils.lerp(0.42, 0.52, interiorLightK)
    }
    if (trackPoolRef.current) {
      trackPoolRef.current.intensity = 3.2 * archK
    }
    if (portalRimRef.current) {
      const facadeFade = 1 - clamp01((p - 0.74) / 0.14)
      portalRimRef.current.intensity = 0.85 * archK * facadeFade
    }
  })

  return (
    <group scale={narrow ? 0.78 : 1}>
      {/* Calibrated Dark-Luxury Architectural Lighting */}
      <hemisphereLight args={['#FBF8F5', '#332E2B', 0.28]} />
      <directionalLight
        ref={keyRef}
        position={[0, 4.8, 5.2]}
        color="#FFFDFB"
        intensity={1.75}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0002}
        shadow-normalBias={0.02}
        shadow-radius={10}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-camera-near={1}
        shadow-camera-far={24}
      />
      <directionalLight ref={warmRimRef} position={[5.6, 2.2, -3.4]} color="#E9C58B" intensity={2.9} />
      <directionalLight ref={coolRimRef} position={[-5.6, 2.2, -3.4]} color="#E2E4EC" intensity={2.7} />
      <directionalLight ref={fillRef} position={[0, -0.6, 5.5]} color="#F3EEEA" intensity={0.42} />
      {/* Warm interior track pool illuminating the showroom rail & garments through the portal */}
      <pointLight
        ref={trackPoolRef}
        position={[0, 3.6, -2.6]}
        color="#E9C58B"
        intensity={0}
        distance={14}
        decay={1.6}
      />
      {/* Gentle grazing light on the fluted dark-stone portal facade & brushed EVER frieze */}
      <directionalLight
        ref={portalRimRef}
        position={[2.6, 3.8, 11.2]}
        color="#EDE5D6"
        intensity={0}
      />

      {/* Outgoing Collection cyclorama (fades 0.00..0.18 for zero-jump seam at 7.00) */}
      <mesh ref={cycloramaRef} position={[0, 0.85, -5.4]} material={mats.cyclorama} renderOrder={-1}>
        <planeGeometry args={[28, 16]} />
      </mesh>

      {/* Single continuous dark satin-slate floor (#0D0F14) extending z = -12..+18 */}
      <mesh
        ref={floorRef}
        position={[0, FLOOR_START_Y, 3.0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={mats.floor}
        receiveShadow
      >
        <planeGeometry args={[56, 30]} />
      </mesh>

      {/* Outgoing Collection plinth pads (sink & fade 0.00..0.22 as garments glide to rail) */}
      <group ref={plinthGroupRef}>
        {COLLECTION_LAYOUT.map((spot) =>
          spot.index === 0 ? (
            <group key="plinth-0" position={[spot.targetX, spot.plinthY, spot.targetZ]} scale={[0.38, 1, 0.38]}>
              <mesh material={mats.galleryPlinth}>
                <cylinderGeometry args={[1.74, 1.78, 0.08, 48]} />
              </mesh>
              <mesh position={[0, 0.0406, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.galleryRing}>
                <ringGeometry args={[0.635, 0.645, 48]} />
              </mesh>
            </group>
          ) : (
            <group key={`plinth-${spot.index}`} position={[spot.targetX, spot.plinthY, spot.targetZ]}>
              <mesh material={mats.galleryPlinth}>
                <cylinderGeometry args={[0.66, 0.68, 0.08, 36]} />
              </mesh>
              <mesh position={[0, 0.0406, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.galleryRing}>
                <ringGeometry args={[0.242, 0.252, 36]} />
              </mesh>
            </group>
          ),
        )}
      </group>

      {/* 6 real <Shirt> garments — exact settled handoff at p = 0.00, glide to rail by 0.42 */}
      {SHOWROOM_RAIL_SPOTS.map((spot, i) => (
        <group
          key={spot.product.slug}
          ref={(el) => {
            garmentRefs.current[i] = el
          }}
          position={[spot.targetX, spot.targetY, spot.targetZ]}
        >
          <Shirt
            colour={spot.product.colours[spot.colourIdx % spot.product.colours.length].hex}
            silhouette={spot.product.silhouette}
            fabric={fabricOf(spot.product.slug)}
            sway={0}
            scale={1}
            mark={spot.mark}
          />
        </group>
      ))}

      {/* Dark Luxury Showroom Interior Prelude (visible through doorway threshold z < -1.5) */}
      <group ref={interiorRef} visible={false}>
        {/* Rear dark obsidian-slate showroom structural wall */}
        <mesh position={[0, 5.59, -5.6]} material={mats.monolithicWall} receiveShadow>
          <boxGeometry args={[24.0, 12.82, 0.24]} />
        </mesh>

        {/* Recessed #181B24 matte dark architectural alcove niche */}
        <mesh position={[0, 0.79, -5.44]} material={mats.alcoveDark} receiveShadow>
          <boxGeometry args={[9.0, 3.22, 0.08]} />
        </mesh>
        <mesh position={[-8.25, 5.59, -5.4]} material={mats.monolithicWall} receiveShadow>
          <boxGeometry args={[7.5, 12.82, 0.16]} />
        </mesh>
        <mesh position={[8.25, 5.59, -5.4]} material={mats.monolithicWall} receiveShadow>
          <boxGeometry args={[7.5, 12.82, 0.16]} />
        </mesh>
        <mesh position={[0, 7.2, -5.4]} material={mats.monolithicWall} receiveShadow>
          <boxGeometry args={[9.0, 9.6, 0.16]} />
        </mesh>

        {/* Left & Right dark obsidian architectural side walls */}
        <mesh position={[-6.8, 5.59, -0.5]} material={mats.sideWall} receiveShadow>
          <boxGeometry args={[0.24, 12.82, 10.2]} />
        </mesh>
        <mesh position={[6.8, 5.59, -0.5]} material={mats.sideWall} receiveShadow>
          <boxGeometry args={[0.24, 12.82, 10.2]} />
        </mesh>

        {/* Dark stone showroom display plinth with champagne shadow-gap reveal */}
        <mesh position={[0, -0.779, RAIL_Z]} material={mats.showroomPlinth} castShadow receiveShadow>
          <boxGeometry args={[7.84, 0.082, 1.44]} />
        </mesh>
        <mesh position={[0, -0.736, RAIL_Z]} material={mats.champagneReveal}>
          <boxGeometry args={[7.72, 0.004, 1.32]} />
        </mesh>
        <mesh position={[0, -0.727, RAIL_Z]} material={mats.showroomPlinth} castShadow receiveShadow>
          <boxGeometry args={[7.8, 0.014, 1.4]} />
        </mesh>

        {/* Brushed warm champagne showroom hanging rail, uprights & floor flanges */}
        <mesh
          position={[0, RAIL_Y, RAIL_Z]}
          rotation={[0, 0, Math.PI / 2]}
          material={mats.railChampagne}
          castShadow
        >
          <cylinderGeometry args={[0.016, 0.016, 7.8, 20]} />
        </mesh>
        {[-3.9, 3.9].map((x) => (
          <group key={x} position={[x, 0, RAIL_Z]}>
            <mesh position={[0, 0.15, 0]} material={mats.railChampagne} castShadow>
              <cylinderGeometry args={[0.018, 0.018, 1.74, 16]} />
            </mesh>
            <mesh position={[0, -0.712, 0]} material={mats.railChampagne} castShadow receiveShadow>
              <cylinderGeometry args={[0.056, 0.064, 0.016, 24]} />
            </mesh>
            <mesh position={[0, RAIL_Y, 0]} material={mats.railChampagne}>
              <sphereGeometry args={[0.021, 14, 14]} />
            </mesh>
          </group>
        ))}

        {/* Physical brushed-champagne hanger drops connecting each garment collar to the rail */}
        {hangers.map((h) => (
          <group key={h.x} position={[h.x, 0, RAIL_Z]}>
            <mesh
              position={[0, RAIL_Y, 0]}
              rotation={[0, Math.PI / 2, 0]}
              material={mats.railChampagne}
            >
              <torusGeometry args={[0.024, 0.0055, 8, 20]} />
            </mesh>
            <mesh position={[0, h.stemY, 0]} material={mats.railChampagne} castShadow>
              <cylinderGeometry args={[0.006, 0.006, h.stemLen, 10]} />
            </mesh>
            {[-1, 1].map((side) => (
              <mesh
                key={side}
                position={[side * 0.052, h.armCenterY, 0]}
                rotation={[0, 0, -side * 1.24]}
                material={mats.railChampagne}
              >
                <cylinderGeometry args={[0.0055, 0.0055, 0.11, 8]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* Towering Monolithic Dark Fluted Obsidian-Slate Flagship Portal at z = +4.6 */}
      <group ref={portalRef} visible={false}>
        {/* Full-width monolithic dark obsidian-slate facade walls */}
        <mesh position={[-14.72, 6.59, 4.6]} material={mats.monolithicWall}>
          <boxGeometry args={[22.56, 15.18, 0.58]} />
        </mesh>
        <mesh position={[14.72, 6.59, 4.6]} material={mats.monolithicWall}>
          <boxGeometry args={[22.56, 15.18, 0.58]} />
        </mesh>
        <mesh position={[0, 7.98, 4.6]} material={mats.monolithicWall}>
          <boxGeometry args={[6.88, 12.44, 0.58]} />
        </mesh>

        {/* Monolithic dark-stone portal pylons & deep lintel (opening -2.90..+2.90, y = -0.82..+1.36) */}
        <mesh position={[-3.17, 0.27, 4.6]} material={mats.portalStone}>
          <boxGeometry args={[0.54, 2.54, 0.92]} />
        </mesh>
        <mesh position={[3.17, 0.27, 4.6]} material={mats.portalStone}>
          <boxGeometry args={[0.54, 2.54, 0.92]} />
        </mesh>
        <mesh position={[0, 1.56, 4.6]} material={mats.portalStone}>
          <boxGeometry args={[6.88, 0.4, 0.92]} />
        </mesh>

        {/* Architectural #1E222D fluted jamb pilasters framing left & right pylons */}
        {[-1, 1].map((side) =>
          FLUTE_OFFSETS.map((off, idx) => (
            <mesh
              key={`flute-${side}-${idx}`}
              position={[side * 3.17 + off, 0.27, 5.075]}
              material={mats.flutedPilaster}
            >
              <boxGeometry args={[0.068, 2.18, 0.045]} />
            </mesh>
          )),
        )}

        {/* Inner brushed dark-bronze reveal frame */}
        <mesh position={[-2.885, 0.26, 4.6]} material={mats.revealBronze}>
          <boxGeometry args={[0.03, 2.16, 0.88]} />
        </mesh>
        <mesh position={[2.885, 0.26, 4.6]} material={mats.revealBronze}>
          <boxGeometry args={[0.03, 2.16, 0.88]} />
        </mesh>
        <mesh position={[0, 1.35, 4.6]} material={mats.revealBronze}>
          <boxGeometry args={[5.74, 0.03, 0.88]} />
        </mesh>

        {/* Slender recessed warm champagne vertical & soffit LED light channels (0.022 width, zero bloom) */}
        <mesh position={[-2.868, 0.26, 4.94]} material={mats.vertSlit.material} renderOrder={2}>
          <planeGeometry args={[0.022, 2.08]} />
        </mesh>
        <mesh position={[2.868, 0.26, 4.94]} material={mats.vertSlit.material} renderOrder={2}>
          <planeGeometry args={[0.022, 2.08]} />
        </mesh>
        <mesh
          position={[-2.865, 0.26, 4.6]}
          rotation={[0, Math.PI / 2, 0]}
          material={mats.vertSlit.material}
          renderOrder={2}
        >
          <planeGeometry args={[0.022, 2.08]} />
        </mesh>
        <mesh
          position={[2.865, 0.26, 4.6]}
          rotation={[0, -Math.PI / 2, 0]}
          material={mats.vertSlit.material}
          renderOrder={2}
        >
          <planeGeometry args={[0.022, 2.08]} />
        </mesh>
        <mesh
          position={[0, 1.332, 4.6]}
          rotation={[Math.PI / 2, 0, 0]}
          material={mats.horizSlit.material}
          renderOrder={2}
        >
          <planeGeometry args={[5.62, 0.022]} />
        </mesh>

        {/* Machined satin brushed warm-champagne EVER architectural frieze inlaid on lintel */}
        <group position={[0, 1.56, 5.065]} scale={0.18}>
          {everLogo.parts.map((geo, i) => (
            <mesh key={i} geometry={geo} material={mats.friezeChampagne} />
          ))}
        </group>
      </group>
    </group>
  )
}
