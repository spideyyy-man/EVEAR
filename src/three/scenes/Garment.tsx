import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import {
  CLOTH_CENTER_Y_HANDOFF,
  CLOTH_HEIGHT,
  CLOTH_WIDTH,
  clothDrapeOffset,
} from '../../lib/cloth'
import { smooth } from '../../lib/glyphs'
import { PRODUCTS } from '../../lib/products'
import { clamp01, easeCamera, stageStore, useSceneIndex, view } from '../../lib/scenes'
import { useStore } from '../../lib/store'
import { fabricOf } from '../../lib/fabrics'
import { dye, tint } from '../air'
import { createFabricMaterial, DYE_GAIN, createTwillMaterial, setFabric } from '../fabricMaterial'
import {
  COTTON_MATERIAL_CONFIG,
  Mannequin,
  Shirt,
  computeEmblemColor,
  useNormalizedShirtGeometry,
} from '../Shirt'
import { useNarrowView } from '../useNarrowView'
import {
  buildBraidedYarnGeometry,
  createBraidedYarnMaterial,
  mergeBraidedGeometries,
} from '../yarn'

const QUIET_ONE = PRODUCTS[0]
const ivory = QUIET_ONE.colours[0].hex

/** Group Y offset so normalized tee.glb ([0, 1.46]) is centered at world y = +0.06. */
const SHIRT_GROUP_Y = -0.67
const PLINTH_Y = -0.96

let plinthShadowTex: THREE.CanvasTexture | null = null
function getPlinthContactShadowTex(): THREE.CanvasTexture {
  if (plinthShadowTex) return plinthShadowTex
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
  plinthShadowTex = tex
  return tex
}

/**
 * Machined dark brushed obsidian-slate circular studio plinth with 3 razor-fine
 * concentric architectural rings and soft grounded contact shadow.
 */
function DarkObsidianPlinth({
  plinthRef,
  position = [0, PLINTH_Y, 0],
  visible = true,
}: {
  plinthRef?: React.RefObject<THREE.Group | null>
  position?: [number, number, number]
  visible?: boolean
}) {
  const shadowTex = useMemo(getPlinthContactShadowTex, [])

  const mats = useMemo(
    () => ({
      body: new THREE.MeshStandardMaterial({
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
    }),
    [shadowTex],
  )

  useEffect(() => {
    return () => {
      mats.body.dispose()
      mats.innerRing.dispose()
      mats.outerRing.dispose()
      mats.contactShadow.dispose()
    }
  }, [mats])

  useFrame(() => {
    tint(mats.body.color, 0.85)
    tint(mats.outerRing.color, 3.2)
  })

  return (
    <group ref={plinthRef} position={position} visible={visible}>
      {/* Brushed obsidian-slate studio plinth with sleek satin-matte chamfer */}
      <mesh material={mats.body} receiveShadow>
        <cylinderGeometry args={[1.74, 1.78, 0.08, 72]} />
      </mesh>

      {/* 3 razor-fine concentric architectural rings (r = 0.64, 1.08, 1.54) */}
      <mesh position={[0, 0.0406, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.innerRing}>
        <ringGeometry args={[0.635, 0.645, 96]} />
      </mesh>
      <mesh position={[0, 0.0406, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.outerRing}>
        <ringGeometry args={[1.076, 1.084, 96]} />
      </mesh>
      <mesh position={[0, 0.0406, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.outerRing}>
        <ringGeometry args={[1.536, 1.544, 96]} />
      </mesh>

      {/* Soft grounded contact shadow directly beneath the garment hem */}
      <mesh
        position={[0, 0.0412, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={mats.contactShadow}
        renderOrder={1}
      >
        <circleGeometry args={[0.92, 48]} />
      </mesh>
    </group>
  )
}

function DualTempEditorialLights() {
  return (
    <>
      <hemisphereLight args={['#FBF8F5', '#332E2B', 0.24]} />
      {/* Soft sculpted upper-left key (calibrated so ivory cotton retains rich fold depth) */}
      <directionalLight
        position={[-3.2, 3.6, 4.4]}
        color="#FFFDFB"
        intensity={2.3}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0002}
        shadow-normalBias={0.02}
        shadow-radius={10}
        shadow-camera-left={-2.5}
        shadow-camera-right={2.5}
        shadow-camera-top={2.5}
        shadow-camera-bottom={-2.5}
        shadow-camera-near={1}
        shadow-camera-far={14}
      />
      {/* Warm champagne right rear rim */}
      <directionalLight position={[3.8, 1.6, -2.4]} color="#E8C58E" intensity={2.3} />
      {/* Cool platinum left rear rim */}
      <directionalLight position={[-3.8, 1.2, -2.2]} color="#E2E4EC" intensity={1.7} />
      {/* Gentle downward accent pool illuminating concentric plinth rings */}
      <directionalLight position={[0, 3.8, 1.2]} color="#E4DFD4" intensity={0.65} />
    </>
  )
}

/**
 * Scene 04 — Garment Materialization from the Dark Weave (`view.progress = 4.00..5.00`).
 *
 * Strictly 100% opaque (`transparent: false`, `depthWrite: true` on cloth, ribbons & Shirt):
 *   0.00..0.30 Dark herringbone/twill cloth (from FabricScene) contracts around the
 *              central garment silhouette while 6 sculpted multi-ply braided ribbons
 *              sweep in 3D arcs around torso, shoulders, and sleeves.
 *   0.22..0.85 Hero garment (PRODUCTS[0] *The Quiet One*) emerges opaquely: torso
 *              sculpts (0.22..0.55), shoulder-pivoted sleeves extend (0.42..0.78),
 *              collar/cuffs/chest E resolve (0.65..0.88), ribbons glide away via uTail (0.68..0.94).
 *   0.85..1.00 Completed hero garment rests centered while the Dark Obsidian
 *              Concentric-Ring Plinth rises quietly into position at y = -0.96.
 */
export function ShapeScene() {
  const narrow = useNarrowView()
  const normalized = useNormalizedShirtGeometry(QUIET_ONE.silhouette)
  const root = useRef<THREE.Group>(null)

  const clothMeshRef = useRef<THREE.Mesh>(null)
  const warmRibbonRef = useRef<THREE.Mesh>(null)
  const coolRibbonRef = useRef<THREE.Mesh>(null)
  const shirtGroupRef = useRef<THREE.Group>(null)
  const shirtMeshRef = useRef<THREE.Mesh>(null)
  const markMeshRef = useRef<THREE.Mesh>(null)
  const plinthRef = useRef<THREE.Group>(null)

  const keyRef = useRef<THREE.DirectionalLight>(null)
  const warmRimRef = useRef<THREE.DirectionalLight>(null)
  const coolRimRef = useRef<THREE.DirectionalLight>(null)
  const poolRef = useRef<THREE.DirectionalLight>(null)

  const lastClothP = useRef(-1)
  const lastShirtP = useRef(-1)


  // Part A: 112x72 opaque dark luxury twill cloth matching FabricScene 1:1
  const clothGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(CLOTH_WIDTH, CLOTH_HEIGHT, 112, 72)
    geo.userData.rest = Float32Array.from(geo.attributes.position.array)
    return geo
  }, [])

  const clothMat = useMemo(createTwillMaterial, [])

  // Part B: 3 continuous non-intersecting 3D orbital silk tailoring arcs (radial clearance >= 0.84..1.18)
  const { warmRibbonGeo, coolRibbonGeo } = useMemo(() => {
    const buildArc = (
      pts: [number, number, number][],
      plyColors: string[],
      whisperColors: string[],
    ) => {
      const curve = new THREE.CatmullRomCurve3(
        pts.map((pt) => new THREE.Vector3(...pt)),
        false,
        'centripetal',
        0.5,
      )
      return buildBraidedYarnGeometry({
        curve,
        tubularSegments: 180,
        radialSegments: 7,
        baseRadius: 0.014,
        twists: 24,
        primaryPlies: 4,
        whisperPlies: 2,
        taperStart: 0.04,
        taperEnd: 0.06,
        plyColors,
        whisperColors,
      })
    }

    const warmPaths: [number, number, number][][] = [
      // Arc 1: Ascending diagonal front-hem -> wide right sleeve clearance -> rear shoulder sweep
      [
        [-1.08, -0.64, 0.58],
        [-0.38, -0.34, 0.66],
        [0.44, -0.06, 0.62],
        [1.02, 0.24, 0.14],
        [0.52, 0.58, -0.6],
        [-0.36, 0.72, -0.64],
        [-0.96, 0.44, -0.34],
      ],
      // Arc 3: Sculptural waist-to-collar halo sweeping wide outside left sleeve
      [
        [1.06, 0.34, 0.52],
        [0.36, 0.08, 0.68],
        [-0.48, -0.18, 0.64],
        [-1.1, 0.06, 0.08],
        [-0.5, 0.54, -0.62],
        [0.28, 0.76, -0.6],
        [0.94, 0.58, -0.3],
      ],
    ]

    const coolPaths: [number, number, number][][] = [
      // Arc 2: Counter-diagonal upper-left front -> lower-right wide sweep -> rear shoulder rise
      [
        [-1.04, 0.54, 0.54],
        [-0.42, 0.22, 0.64],
        [0.38, -0.26, 0.66],
        [1.06, -0.52, 0.16],
        [0.54, -0.16, -0.62],
        [-0.28, 0.38, -0.64],
        [-0.88, 0.68, -0.36],
      ],
    ]

    return {
      warmRibbonGeo: mergeBraidedGeometries(
        warmPaths.map((pts) =>
          buildArc(pts, ['#D8B782', '#F3E2C4', '#C8A876', '#E8CFA0'], ['#F5E6C8', '#D8B782']),
        ),
      ),
      coolRibbonGeo: mergeBraidedGeometries(
        coolPaths.map((pts) =>
          buildArc(pts, ['#A6B8CA', '#DCE6F2', '#8E9EB0', '#C2D0DF'], ['#DCE6F2', '#A6B8CA']),
        ),
      ),
    }
  }, [])

  const warmRibbonMat = useMemo(
    () =>
      createBraidedYarnMaterial({
        initialDraw: 0,
        initialTail: 0,
        normalScale: 0.96,
        albedoBaseHex: '#D8B782',
        albedoHighlightHex: '#F3E2C4',
        sheenColorHex: '#F5E6C8',
        rimWarmHex: '#F5E6C8',
        rimCoolHex: '#E8CFA0',
        rimIntensity: 0.64,
        cacheKeySuffix: 'shape-warm-ribbons',
      }),
    [],
  )

  const coolRibbonMat = useMemo(
    () =>
      createBraidedYarnMaterial({
        initialDraw: 0,
        initialTail: 0,
        normalScale: 0.96,
        albedoBaseHex: '#A6B8CA',
        albedoHighlightHex: '#DCE6F2',
        sheenColorHex: '#E8F0FA',
        rimWarmHex: '#DCE6F2',
        rimCoolHex: '#A6B8CA',
        rimIntensity: 0.64,
        cacheKeySuffix: 'shape-cool-ribbons',
      }),
    [],
  )

  // Part C: Opaque normalized tee.glb with cylindrical sleeve-axis decomposition
  const shirtData = useMemo(() => {
    if (!normalized) return null

    const morphGeo = normalized.geometry.clone()
    const posAttr = morphGeo.attributes.position as THREE.BufferAttribute
    const normAttr = morphGeo.attributes.normal as THREE.BufferAttribute
    const count = posAttr.count

    const targetPositions = Float32Array.from(posAttr.array)
    const targetNormals = Float32Array.from(normAttr.array)

    const shoulderL = new THREE.Vector3()
    const shoulderR = new THREE.Vector3()
    const cuffL = new THREE.Vector3()
    const cuffR = new THREE.Vector3()
    let sCountL = 0
    let sCountR = 0
    let cCountL = 0
    let cCountR = 0

    for (let i = 0; i < count; i++) {
      const tx = targetPositions[i * 3]
      const ty = targetPositions[i * 3 + 1]
      const tz = targetPositions[i * 3 + 2]
      if (tx >= -0.275 && tx <= -0.225 && ty > 0.85) {
        shoulderL.x += tx
        shoulderL.y += ty
        shoulderL.z += tz
        sCountL++
      } else if (tx >= 0.225 && tx <= 0.275 && ty > 0.85) {
        shoulderR.x += tx
        shoulderR.y += ty
        shoulderR.z += tz
        sCountR++
      }
      if (tx <= -0.44) {
        cuffL.x += tx
        cuffL.y += ty
        cuffL.z += tz
        cCountL++
      } else if (tx >= 0.44) {
        cuffR.x += tx
        cuffR.y += ty
        cuffR.z += tz
        cCountR++
      }
    }

    if (sCountL > 0) shoulderL.divideScalar(sCountL)
    else shoulderL.set(-0.25, 1.22, 0)
    if (sCountR > 0) shoulderR.divideScalar(sCountR)
    else shoulderR.set(0.25, 1.22, 0)
    if (cCountL > 0) cuffL.divideScalar(cCountL)
    else cuffL.set(-0.5, 0.72, 0)
    if (cCountR > 0) cuffR.divideScalar(cCountR)
    else cuffR.set(0.5, 0.72, 0)

    const axisL = cuffL.clone().sub(shoulderL).normalize()
    const axisR = cuffR.clone().sub(shoulderR).normalize()

    const sleeveW = new Float32Array(count)
    const sleeveTip = new Float32Array(count)
    const sleevePivot = new Float32Array(count * 3)
    const sleeveAxial = new Float32Array(count * 3)
    const sleevePerp = new Float32Array(count * 3)

    const d = new THREE.Vector3()
    const projVec = new THREE.Vector3()
    const perpVec = new THREE.Vector3()

    for (let i = 0; i < count; i++) {
      const idx = i * 3
      const tx = targetPositions[idx]
      const ty = targetPositions[idx + 1]
      const tz = targetPositions[idx + 2]
      const ax = Math.abs(tx)
      const baseW = smooth(0.262, 0.34, ax)
      const dropW = smooth(0.73, 0.56, ty) * smooth(0.262, 0.274, ax)
      const sw = baseW + (1 - baseW) * dropW
      sleeveW[i] = sw
      if (sw <= 0) continue

      const P = tx < 0 ? shoulderL : shoulderR
      const axis = tx < 0 ? axisL : axisR
      d.set(tx - P.x, ty - P.y, tz - P.z)
      const projLen = d.dot(axis)
      projVec.copy(axis).multiplyScalar(projLen)
      perpVec.copy(d).sub(projVec)

      sleeveTip[i] = clamp01(projLen / 0.85)

      sleevePivot[idx] = P.x
      sleevePivot[idx + 1] = P.y
      sleevePivot[idx + 2] = P.z

      sleeveAxial[idx] = projVec.x
      sleeveAxial[idx + 1] = projVec.y
      sleeveAxial[idx + 2] = projVec.z

      sleevePerp[idx] = perpVec.x
      sleevePerp[idx + 1] = perpVec.y
      sleevePerp[idx + 2] = perpVec.z
    }

    return {
      morphGeo,
      targetPositions,
      targetNormals,
      sleeveW,
      sleeveTip,
      sleevePivot,
      sleeveAxial,
      sleevePerp,
    }
  }, [normalized])

  const shirtMat = useMemo(() => {
    const mat = createFabricMaterial({
      envMapIntensity: COTTON_MATERIAL_CONFIG.envMapIntensity,
      sheenRoughness: COTTON_MATERIAL_CONFIG.sheenRoughness,
      normalScale: new THREE.Vector2(0.48, 0.48),
      side: THREE.DoubleSide,
      shadowSide: THREE.FrontSide,
    })
    setFabric(mat, fabricOf(QUIET_ONE.slug), ivory)
    return mat
  }, [])

  const markMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: computeEmblemColor(ivory),
        roughness: 0.36,
        metalness: 0.25,
        envMapIntensity: 0.85,
        transparent: false,
        depthWrite: true,
      }),
    [],
  )

  useEffect(() => {
    if (!normalized) return
    shirtMat.map = normalized.map
    shirtMat.normalMap = normalized.normalMap
    shirtMat.roughnessMap = normalized.roughnessMap
    shirtMat.needsUpdate = true
  }, [shirtMat, normalized])

  useEffect(() => {
    return () => {
      clothGeo.dispose()
      clothMat.dispose()
      warmRibbonGeo.dispose()
      coolRibbonGeo.dispose()
      warmRibbonMat.material.dispose()
      warmRibbonMat.depthMaterial.dispose()
      coolRibbonMat.material.dispose()
      coolRibbonMat.depthMaterial.dispose()
      shirtData?.morphGeo.dispose()
      shirtMat.dispose()
      markMat.dispose()
    }
  }, [
    clothGeo,
    clothMat,
    warmRibbonGeo,
    coolRibbonGeo,
    warmRibbonMat,
    coolRibbonMat,
    shirtData,
    shirtMat,
    markMat,
  ])

  const tmpOffset = useMemo<[number, number, number]>(() => [0, 0, 0], [])

  useFrame(() => {
    const p = clamp01(view.progress - 4.0)

    // Smoothly transition FabricScene lighting (0.00) -> DualTempEditorialLights (0.85)
    const lightK = easeCamera(clamp01(p / 0.85))
    if (keyRef.current) {
      keyRef.current.position.set(
        THREE.MathUtils.lerp(5.2, -3.2, lightK),
        THREE.MathUtils.lerp(1.8, 3.6, lightK),
        THREE.MathUtils.lerp(2.2, 4.4, lightK),
      )
      keyRef.current.intensity = THREE.MathUtils.lerp(2.9, 2.3, lightK)
    }
    if (warmRimRef.current) {
      warmRimRef.current.position.set(
        THREE.MathUtils.lerp(3.6, 3.8, lightK),
        THREE.MathUtils.lerp(-1.4, 1.6, lightK),
        THREE.MathUtils.lerp(-1.6, -2.4, lightK),
      )
      warmRimRef.current.intensity = THREE.MathUtils.lerp(1.6, 2.3, lightK)
    }
    if (coolRimRef.current) {
      coolRimRef.current.intensity = THREE.MathUtils.lerp(0.0, 1.7, lightK)
    }
    if (poolRef.current) {
      const poolK = easeCamera(clamp01((p - 0.8) / 0.2))
      poolRef.current.intensity = 0.65 * poolK
    }

    // Part A: 100% opaque dark twill cloth contracts into a graceful tapered silhouette
    //         with 2-3 broad luxury drapery billows and curved shoulder/hem edges (0.00..0.35)
    const showCloth = p < 0.35
    if (clothMeshRef.current) {
      clothMeshRef.current.visible = showCloth
      if (showCloth) {
        dye(clothMat.color, DYE_GAIN)
        const g = easeCamera(clamp01(p / 0.29))
        const retract = easeCamera(clamp01((p - 0.28) / 0.07))

        if (Math.abs(p - lastClothP.current) > 1e-4) {
          lastClothP.current = p
          const pos = clothGeo.attributes.position as THREE.BufferAttribute
          const rest = clothGeo.userData.rest as Float32Array
          for (let i = 0; i < pos.count; i++) {
            const rx = rest[i * 3]
            const ry = rest[i * 3 + 1]
            clothDrapeOffset(rx, ry, 1.0, tmpOffset)

            const u = rx / (CLOTH_WIDTH * 0.5)
            const v = ry / (CLOTH_HEIGHT * 0.5)

            // Taper top gently toward shoulder/collar curve + subtle tailored waist cinch
            const topBlend = smooth(0.05, 1.0, v)
            const bottomBlend = smooth(-0.05, -1.0, v)
            const shoulderTaper = 1 - 0.26 * topBlend * g
            const waistCurve = 1 - 0.08 * Math.exp(-v * v * 2.4) * g

            // Softly curved organic shoulder/neck & hem edges (zero flat horizontal borders)
            const archTop =
              (-0.15 * u * u - 0.055 * Math.exp(-u * u * 5.5)) * topBlend * g
            const archHem =
              (0.09 * u * u + 0.03 * Math.cos(u * Math.PI * 1.35)) * bottomBlend * g

            const x =
              (rx + tmpOffset[0]) *
              (1 - 0.64 * g) *
              shoulderTaper *
              waistCurve *
              (1 - 0.48 * retract)
            const y =
              (ry + tmpOffset[1]) * (1 - 0.26 * g) * (1 - 0.14 * retract) + archTop + archHem

            // 2-3 broad weighty luxury bias-drape billows (not tight vertical accordion ridges)
            const broadBillow =
              (Math.sin(u * Math.PI * 1.85 + v * 0.5) * 0.068 +
                Math.cos(u * Math.PI * 1.0 - v * 0.65) * 0.044) *
              g
            const wrapZ =
              Math.cos(u * Math.PI * 0.44) * 0.21 * g * (0.74 + 0.26 * Math.cos(v * 1.05))
            const z =
              tmpOffset[2] * (1 - 0.62 * g) + wrapZ + broadBillow + 0.14 * g - 0.48 * retract

            pos.setXYZ(i, x, y, z)
          }
          pos.needsUpdate = true
          clothGeo.computeVertexNormals()
        }

        const meshY = THREE.MathUtils.lerp(CLOTH_CENTER_Y_HANDOFF, 0.04, g) - 0.08 * retract
        clothMeshRef.current.position.set(0, meshY, 0)
        clothMeshRef.current.scale.set(1, 1 - 0.42 * retract, 1)
      }
    }

    // Part B: 3 continuous orbital silk tailoring arcs draw (0.10..0.44) & glide away cleanly (0.48..0.70)
    const ribbonDraw = p > 0.1 ? easeCamera(clamp01((p - 0.1) / 0.34)) : 0
    const ribbonTail = p > 0.48 ? easeCamera(clamp01((p - 0.48) / 0.22)) : 0
    warmRibbonMat.uniforms.uDraw.value = ribbonDraw
    warmRibbonMat.uniforms.uTail.value = ribbonTail
    coolRibbonMat.uniforms.uDraw.value = ribbonDraw
    coolRibbonMat.uniforms.uTail.value = ribbonTail
    const showRibbons = ribbonDraw > 0.002 && ribbonTail < 0.996
    if (warmRibbonRef.current) warmRibbonRef.current.visible = showRibbons
    if (coolRibbonRef.current) coolRibbonRef.current.visible = showRibbons

    // Part C: 100% opaque hero garment emergence (0.22..0.88)
    const showShirt = p >= 0.22
    if (shirtGroupRef.current) {
      shirtGroupRef.current.visible = showShirt
      if (showShirt) {
        const emerge = easeCamera(clamp01((p - 0.22) / 0.33))
        const sxz = THREE.MathUtils.lerp(0.7, 1.0, emerge)
        const sy = THREE.MathUtils.lerp(0.9, 1.0, emerge)
        shirtGroupRef.current.scale.set(sxz, sy, sxz)

        const crisp = easeCamera(clamp01((p - 0.65) / 0.23))
        const nScale = THREE.MathUtils.lerp(0.48, COTTON_MATERIAL_CONFIG.normalScaleX, crisp)
        shirtMat.normalScale.set(nScale, nScale)
      }
    }

    if (shirtData && showShirt && Math.abs(p - lastShirtP.current) > 1e-4) {
      lastShirtP.current = p
      const {
        morphGeo,
        targetPositions,
        targetNormals,
        sleeveW,
        sleeveTip,
        sleevePivot,
        sleeveAxial,
        sleevePerp,
      } = shirtData

      const posAttr = morphGeo.attributes.position as THREE.BufferAttribute
      const posArr = posAttr.array as Float32Array
      const sleeveExtend = 0.14 + 0.86 * easeCamera(clamp01((p - 0.42) / 0.36))
      const radialScale = 0.76 + 0.24 * sleeveExtend
      const retractPull = 1 - sleeveExtend

      if (sleeveExtend >= 0.9999) {
        posArr.set(targetPositions)
      } else {
        for (let i = 0; i < sleeveW.length; i++) {
          const idx = i * 3
          const sw = sleeveW[i]
          if (sw <= 0) {
            posArr[idx] = targetPositions[idx]
            posArr[idx + 1] = targetPositions[idx + 1]
            posArr[idx + 2] = targetPositions[idx + 2]
          } else {
            const centerPull = 1 - 0.18 * retractPull * sleeveTip[i]
            const rx =
              sleevePivot[idx] +
              sleeveAxial[idx] * sleeveExtend +
              sleevePerp[idx] * radialScale * centerPull
            const ry =
              sleevePivot[idx + 1] +
              sleeveAxial[idx + 1] * sleeveExtend +
              sleevePerp[idx + 1] * radialScale
            const rz =
              sleevePivot[idx + 2] +
              sleeveAxial[idx + 2] * sleeveExtend +
              sleevePerp[idx + 2] * radialScale * centerPull
            posArr[idx] = targetPositions[idx] + (rx - targetPositions[idx]) * sw
            posArr[idx + 1] = targetPositions[idx + 1] + (ry - targetPositions[idx + 1]) * sw
            posArr[idx + 2] = targetPositions[idx + 2] + (rz - targetPositions[idx + 2]) * sw
          }
        }
      }
      posAttr.needsUpdate = true

      if (p < 0.86) {
        morphGeo.computeVertexNormals()
        if (p > 0.65) {
          const normAttr = morphGeo.attributes.normal as THREE.BufferAttribute
          const normArr = normAttr.array as Float32Array
          const blend = easeCamera(clamp01((p - 0.65) / 0.21))
          for (let i = 0; i < normArr.length; i += 3) {
            const nx = normArr[i] + (targetNormals[i] - normArr[i]) * blend
            const ny = normArr[i + 1] + (targetNormals[i + 1] - normArr[i + 1]) * blend
            const nz = normArr[i + 2] + (targetNormals[i + 2] - normArr[i + 2]) * blend
            const len = Math.hypot(nx, ny, nz) || 1
            normArr[i] = nx / len
            normArr[i + 1] = ny / len
            normArr[i + 2] = nz / len
          }
          normAttr.needsUpdate = true
        }
      } else {
        const normAttr = morphGeo.attributes.normal as THREE.BufferAttribute
        ;(normAttr.array as Float32Array).set(targetNormals)
        normAttr.needsUpdate = true
      }
    }

    // Opaque chest E resolves cleanly over 0.65..0.88 via scale (zero alpha ghosting)
    const emblemK = easeCamera(clamp01((p - 0.65) / 0.23))
    if (markMeshRef.current) {
      markMeshRef.current.visible = showShirt && emblemK > 0.02
      markMeshRef.current.scale.setScalar(Math.max(0.01, emblemK))
    }

    // Part D (0.85..1.00): Dark Obsidian Concentric-Ring Plinth rises quietly to y = -0.96
    const plinthK = easeCamera(clamp01((p - 0.85) / 0.15))
    if (plinthRef.current) {
      plinthRef.current.visible = p >= 0.84
      plinthRef.current.position.set(0, THREE.MathUtils.lerp(-1.42, PLINTH_Y, plinthK), 0)
      plinthRef.current.scale.setScalar(THREE.MathUtils.lerp(0.92, 1.0, plinthK))
    }

    if (root.current) {
      root.current.visible = view.progress >= 4.0 && view.progress < 5.0
    }
  })

  return (
    <group ref={root} scale={narrow ? 0.78 : 1}>
      <hemisphereLight args={['#FBF8F5', '#332E2B', 0.24]} />
      <directionalLight
        ref={keyRef}
        position={[5.2, 1.8, 2.2]}
        color="#FFFDFB"
        intensity={2.9}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0002}
        shadow-normalBias={0.02}
        shadow-radius={10}
        shadow-camera-left={-2.5}
        shadow-camera-right={2.5}
        shadow-camera-top={2.5}
        shadow-camera-bottom={-2.5}
        shadow-camera-near={1}
        shadow-camera-far={14}
      />
      <directionalLight ref={warmRimRef} position={[3.6, -1.4, -1.6]} color="#E6C28B" intensity={1.6} />
      <directionalLight ref={coolRimRef} position={[-3.8, 1.2, -2.2]} color="#E2E4EC" intensity={0} />
      <directionalLight ref={poolRef} position={[0, 3.8, 1.2]} color="#E4DFD4" intensity={0} />

      {/* Part A: 100% opaque sculpted dark twill cloth (0.00..0.335) */}
      <mesh
        ref={clothMeshRef}
        geometry={clothGeo}
        material={clothMat}
        position={[0, CLOTH_CENTER_Y_HANDOFF, 0]}
        castShadow
        receiveShadow={false}
        frustumCulled={false}
      />

      {/* Part B: 6 sculptural multi-ply braided silk ribbons (2 draw calls) */}
      <mesh
        ref={warmRibbonRef}
        geometry={warmRibbonGeo}
        material={warmRibbonMat.material}
        position={[0, 0.04, 0]}
        visible={false}
        frustumCulled={false}
        renderOrder={2}
      />
      <mesh
        ref={coolRibbonRef}
        geometry={coolRibbonGeo}
        material={coolRibbonMat.material}
        position={[0, 0.04, 0]}
        visible={false}
        frustumCulled={false}
        renderOrder={2}
      />

      {/* Part C: 100% opaque hero garment PRODUCTS[0] (0.22..1.00) */}
      <group ref={shirtGroupRef} position={[0, SHIRT_GROUP_Y, 0]} visible={false}>
        {shirtData && normalized && (
          <>
            <mesh
              ref={shirtMeshRef}
              geometry={shirtData.morphGeo}
              material={shirtMat}
              castShadow
              receiveShadow={false}
              frustumCulled={false}
            />
            <mesh
              ref={markMeshRef}
              geometry={normalized.markGeometry}
              material={markMat}
              position={normalized.chest.position}
              quaternion={normalized.chest.quaternion}
              visible={false}
            />
          </>
        )}
      </group>

      {/* Part D: Dark Obsidian Concentric-Ring Plinth rising into position (0.85..1.00) */}
      <DarkObsidianPlinth plinthRef={plinthRef} position={[0, -1.42, 0]} visible={false} />
    </group>
  )
}

/**
 * Scene 05 — Dark Obsidian Concentric-Ring Plinth Hero (`view.progress = 5.00..6.00`).
 * Exact zero-jump handoff from Scene 04 (`ShapeScene`) at world center (0, +0.06, 0).
 */
export function PresentationScene() {
  const narrow = useNarrowView()
  const root = useRef<THREE.Group>(null)
  const garmentGroup = useRef<THREE.Group>(null)
  const stage = useStore(stageStore, (s) => s)
  useSceneIndex()

  const colorIdx = Math.max(0, Math.min(stage.color, PRODUCTS[0].colours.length - 1))
  const heroColour =
    view.index === 5
      ? (PRODUCTS[0].colours[colorIdx]?.hex ?? PRODUCTS[0].colours[0].hex)
      : ivory

  useFrame(() => {
    const p = clamp01(view.progress - 5.0)
    if (garmentGroup.current) {
      garmentGroup.current.rotation.y = Math.sin(p * Math.PI * 2) * 0.14
    }
    if (root.current) {
      root.current.visible = view.progress >= 5.0 && view.progress < 6.02
    }
  })

  return (
    <group ref={root} scale={narrow ? 0.78 : 1}>
      <DualTempEditorialLights />

      <group ref={garmentGroup} position={[0, SHIRT_GROUP_Y, 0]}>
        <Shirt colour={heroColour} silhouette={QUIET_ONE.silhouette} fabric={fabricOf(QUIET_ONE.slug)} sway={0} mark />
      </group>

      <DarkObsidianPlinth position={[0, PLINTH_Y, 0]} />
    </group>
  )
}

export const DetailScene = PresentationScene

/** Scene 08 — worn by a figure. The camera follows the silhouette front to side. */
export function HumanScene() {
  const group = useRef<THREE.Group>(null)
  const archMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#454139', roughness: 0.72, metalness: 0.22 }),
    [],
  )
  const archEdge = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#777a65', roughness: 0.4, metalness: 0.8 }),
    [],
  )
  useFrame((state) => {
    if (!group.current) return
    const t = state.clock.elapsedTime
    group.current.rotation.y = Math.sin(t * 0.12) * 0.04
    group.current.position.y = -0.9 + Math.sin(t * 0.4) * 0.008
  })

  return (
    <group>
      <SpotRig />
      <group ref={group} position={[0, -0.9, 0]}>
        <Mannequin tone="#454139" />
        <Shirt colour={ivory} sway={0.5} />
      </group>
      <Floor y={-2.1} colour="#b9ae9c" />
      <mesh position={[-1.55, 0.35, -2.6]} material={archMat}>
        <boxGeometry args={[0.34, 4.6, 0.34]} />
      </mesh>
      <mesh position={[1.55, 0.35, -2.6]} material={archMat}>
        <boxGeometry args={[0.34, 4.6, 0.34]} />
      </mesh>
      <mesh position={[0, 2.62, -2.6]} material={archMat}>
        <boxGeometry args={[3.44, 0.34, 0.34]} />
      </mesh>
      <mesh position={[-1.36, 0.35, -2.42]} material={archEdge}>
        <boxGeometry args={[0.02, 4.2, 0.02]} />
      </mesh>
      <mesh position={[1.36, 0.35, -2.42]} material={archEdge}>
        <boxGeometry args={[0.02, 4.2, 0.02]} />
      </mesh>
      <mesh position={[0, -1.92, -2.6]}>
        <boxGeometry args={[5.4, 0.18, 0.9]} />
        <meshStandardMaterial color="#282722" roughness={0.6} metalness={0.25} />
      </mesh>
    </group>
  )
}

/** Scene 09 — architectural environment, the garment is the anchor. */
export function ExpressionScene() {
  const key = useRef<THREE.DirectionalLight>(null)
  const group = useRef<THREE.Group>(null)

  const wallMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#454139', roughness: 0.78, metalness: 0.12 }),
    [],
  )
  const wallMat2 = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#454139', roughness: 0.7, metalness: 0.2 }),
    [],
  )

  useFrame((state) => {
    const l = view.local
    if (key.current) {
      key.current.intensity = 1.4 + Math.sin(l * Math.PI) * 2.6
      key.current.color.setHSL(0.1 - l * 0.06, 0.18, 0.92)
    }
    if (group.current) group.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.1) * 0.06
    void l
  })

  return (
    <group>
      <ambientLight intensity={0.16} />
      <directionalLight ref={key} position={[2.6, 4, 3]} intensity={2} color="#f2efe8" castShadow />
      <pointLight position={[-4, 1.4, 1]} intensity={22} color="#d5cabb" distance={14} />

      <mesh position={[0, 1.2, -6.5]} material={wallMat}>
        <boxGeometry args={[26, 12, 0.4]} />
      </mesh>
      <mesh position={[-5.4, 0.4, -2]} rotation={[0, 0.32, 0]} material={wallMat2}>
        <boxGeometry args={[0.35, 8, 10]} />
      </mesh>
      <mesh position={[5.6, 0.4, -2.4]} rotation={[0, -0.28, 0]} material={wallMat2}>
        <boxGeometry args={[0.35, 8, 10]} />
      </mesh>
      <mesh position={[2.9, 0.8, -3.4]} material={wallMat2}>
        <boxGeometry args={[0.5, 9, 0.5]} />
      </mesh>

      <Floor y={-1.56} />

      <group ref={group} position={[0, -0.6, 0]}>
        <Mannequin tone="#454139" />
        <Shirt colour={ivory} sway={0.6} />
      </group>
    </group>
  )
}

/** Scene 10 — different silhouettes, different personalities. */
export function PerspectivesScene() {
  const group = useRef<THREE.Group>(null)
  const picks = [PRODUCTS[3], PRODUCTS[0], PRODUCTS[5]]

  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (!group.current) return
    group.current.children.forEach((child, i) => {
      const l = view.local
      const enter = smooth(0.05 + i * 0.09, 0.4 + i * 0.09, l)
      child.position.y = -0.55 + Math.sin(t * 0.5 + i) * 0.05
      child.scale.setScalar(1.12 * (0.86 + enter * 0.14))
      child.rotation.y = (i - 1) * 0.28 + Math.sin(t * 0.2 + i) * 0.05
      child.position.x = (i - 1) * 2.55
      child.position.z = i === 1 ? 0.6 : -0.6
    })
  })

  return (
    <group>
      <ambientLight intensity={0.34} />
      <directionalLight position={[2, 3, 6]} intensity={3.2} color="#f2efe8" />
      <directionalLight position={[-5, 0, 2]} intensity={0.9} color="#d5cabb" />
      <group ref={group}>
        {picks.map((p, i) => (
          <group key={p.slug} position={[(i - 1) * 2.55, -0.55, i === 1 ? 0.6 : -0.6]}>
            <Shirt colour={p.colours[0].hex} silhouette={p.silhouette} sway={0.5} mark={i !== 2} />
          </group>
        ))}
      </group>
      <Floor y={-1.7} />
    </group>
  )
}

/* ------------------------------------------------------------------ */

function SpotRig() {
  const a = useRef<THREE.SpotLight>(null)
  const b = useRef<THREE.SpotLight>(null)
  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (a.current) a.current.intensity = 70 + Math.sin(t * 0.3) * 6
    if (b.current) b.current.intensity = 34 + Math.cos(t * 0.24) * 4
  })
  return (
    <>
      <ambientLight intensity={0.14} />
      <spotLight
        ref={a}
        position={[0.4, 5.4, 3]}
        angle={0.52}
        penumbra={1}
        distance={18}
        intensity={70}
        color="#f2efe8"
        castShadow
      />
      <spotLight
        ref={b}
        position={[-4, 2.6, 2]}
        angle={0.7}
        penumbra={1}
        distance={18}
        intensity={34}
        color="#d5cabb"
      />
      <pointLight position={[3.4, 1.2, -2]} intensity={8} color="#b9ae9c" />
    </>
  )
}

export function Floor({ y = -1.6, colour = '#d5cabb' }: { y?: number; colour?: string }) {
  return (
    <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[40, 40]} />
      <meshStandardMaterial color={colour} roughness={0.38} metalness={0.45} />
    </mesh>
  )
}
