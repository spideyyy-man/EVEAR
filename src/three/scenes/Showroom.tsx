import { useCallback, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Shirt, TARGET_HEIGHT } from '../Shirt'
import { tint } from '../air'
import { tintRoom } from './Doorway'
import { fabricOf } from '../../lib/fabrics'
import { PRODUCTS, type Product } from '../../lib/products'
import { productModal } from '../../lib/productModal'
import {
  cancelShowroomHoverClear,
  clamp01,
  clearShowroomHoverNow,
  easeCamera,
  resetShowroom,
  scheduleShowroomHoverClear,
  selectShowroomGarment,
  setGarmentScreenCoord,
  setShowroomHover,
  stageStore,
  useStage,
  view,
} from '../../lib/scenes'
import { getStoneBronzeGrain } from '../../lib/textures'
import { useNarrowView } from '../useNarrowView'

/**
 * Scene 09 — Interactive Dark Luxury 3D Atelier Showroom (view.progress = 8.00..8.98).
 *
 * Exact architectural zero-jump continuity from Scene 08 (Doorway.tsx p = 1.00):
 *   - Outer dark gallery wall (#13161E), recessed dark alcove interior (#0F1218),
 *     and fluted architectural side pilasters (#1E222D)
 *   - Satin dark slate architectural floor (#0D0F14, y = -0.82)
 *   - Monolithic dark-stone display plinth (#1A1D26 with #8E734E champagne reveal)
 *     and brushed warm champagne hanging rail (#9A8262, y = 1.02, z = -3.52)
 *   - All 6 real catalogue garments (PRODUCTS[3,1,0,2,4,5]) aligned on shoulder datum (+0.92 collar)
 *   - 650ms cubic-bezier(0.22,1,0.36,1) focus dolly framing inspected garment cleanly on left-center
 */

const SHIRT_Y = -0.67
const RAIL_LIFT = 0.13
const RAIL_Y = 1.02
const RAIL_Z = -3.52
const DRAG_THRESHOLD_PX = 5

const OVERVIEW_START_POS: [number, number, number] = [0, 0.14, 3.35]
const OVERVIEW_START_LOOK: [number, number, number] = [0, 0.1, -3.52]
const OVERVIEW_REST_POS: [number, number, number] = [0, 0.18, 3.65]
const OVERVIEW_REST_LOOK: [number, number, number] = [0, 0.08, -3.52]
const SHOWROOM_FOV = 40

const WING_FLUTE_OFFSETS = [-0.21, -0.07, 0.07, 0.21] as const

type ShowroomSpot = {
  product: Product
  colourIdx: number
  mark: boolean
  x: number
  y: number
}

const COLLECTION_SPOTS: readonly ShowroomSpot[] = [
  { product: PRODUCTS[3], colourIdx: 1, mark: false, x: -3.1 }, // Deep Sea (#2f3d44)
  { product: PRODUCTS[1], colourIdx: 1, mark: false, x: -1.86 }, // Sandstone (#c9bda6)
  { product: PRODUCTS[0], colourIdx: 0, mark: true, x: -0.62 }, // Raw Ivory (#e9e3d6)
  { product: PRODUCTS[2], colourIdx: 2, mark: true, x: 0.62 }, // Oxide (#7d5a44)
  { product: PRODUCTS[4], colourIdx: 0, mark: true, x: 1.86 }, // Wet Stone (#8b8d84)
  { product: PRODUCTS[5], colourIdx: 0, mark: false, x: 3.1 }, // Night (#191a1c)
].map((spot) => ({
  ...spot,
  y: SHIRT_Y + TARGET_HEIGHT * (1 - spot.product.silhouette.bodyLength) + RAIL_LIFT,
}))

const noopRaycast = () => null

function lerp3(
  out: THREE.Vector3,
  a: [number, number, number],
  b: [number, number, number],
  t: number,
) {
  out.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)
}

export function Showroom() {
  const narrow = useNarrowView()
  const groupScale = narrow ? 0.78 : 1
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)

  const hover = useStage((s) => s.hover)
  const selected = useStage((s) => s.selected)
  const focus = useStage((s) => s.focus)
  const stageColor = useStage((s) => s.color)
  const reset = useStage((s) => s.reset)

  const inspectionTimer = useRef<number | null>(null)
  const wasInScene = useRef(false)
  const prevFocus = useRef<string | null>(null)
  const wasDraggedRef = useRef(false)
  const isDraggingRef = useRef(false)

  const nav = useRef({ pan: 0, panT: 0, yaw: 0, yawT: 0 })
  const drag = useRef({ active: false, downX: 0, downY: 0, lastX: 0 })

  const currentLook = useRef(new THREE.Vector3(...OVERVIEW_START_LOOK))
  const tmpPos = useRef(new THREE.Vector3(...OVERVIEW_START_POS))
  const tmpLook = useRef(new THREE.Vector3(...OVERVIEW_START_LOOK))
  const tmpProj = useRef(new THREE.Vector3())
  const tmpProjLeft = useRef(new THREE.Vector3())
  const tmpFitOffset = useRef(new THREE.Vector3())

  const plinthBarRef = useRef<THREE.Mesh>(null)
  const plinthBarX = useRef(0)

  const camAnim = useRef({
    active: false,
    elapsed: 0,
    duration: 0.65,
    toOverview: false,
    fromPos: new THREE.Vector3(),
    fromLook: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    toLook: new THREE.Vector3(),
  })

  const mats = useMemo(() => {
    const stoneGrain = getStoneBronzeGrain()
    return {
      monolithicWall: new THREE.MeshStandardMaterial({
        color: '#13161E',
        roughness: 0.88,
        metalness: 0.08,
        roughnessMap: stoneGrain,
      }),
      alcoveInterior: new THREE.MeshStandardMaterial({
        color: '#0F1218',
        roughness: 0.92,
        metalness: 0.05,
      }),
      flutedPilaster: new THREE.MeshStandardMaterial({
        color: '#1E222D',
        roughness: 0.68,
        metalness: 0.18,
      }),
      sideWall: new THREE.MeshStandardMaterial({
        color: '#151821',
        roughness: 0.88,
        metalness: 0.08,
      }),
      floor: new THREE.MeshPhysicalMaterial({
        specularIntensity: 0.25, // no rim-light glare under the captions
        color: '#0D0F14',
        roughness: 0.56,
        metalness: 0.16,
        envMapIntensity: 0.48,
      }),
      showroomPlinth: new THREE.MeshStandardMaterial({
        color: '#1A1D26',
        roughness: 0.72,
        metalness: 0.16,
        roughnessMap: stoneGrain,
      }),
      champagneReveal: new THREE.MeshStandardMaterial({
        color: '#8E734E',
        roughness: 0.34,
        metalness: 0.66,
      }),
      railChampagne: new THREE.MeshStandardMaterial({
        color: '#9A8262',
        roughness: 0.36,
        metalness: 0.65,
        envMapIntensity: 1.1,
      }),
      benchBase: new THREE.MeshStandardMaterial({
        color: '#111318',
        roughness: 0.68,
        metalness: 0.18,
      }),
      champagneBar: new THREE.MeshStandardMaterial({
        color: '#C9AD82',
        roughness: 0.32,
        metalness: 0.68,
        envMapIntensity: 1.15,
      }),
    }
  }, [])

  const hangers = useMemo(
    () =>
      COLLECTION_SPOTS.map((spot) => {
        const collarTop = SHIRT_Y + TARGET_HEIGHT + RAIL_LIFT
        const neckY = collarTop - 0.05
        const armCenterY = neckY - 0.113
        const stemBottom = neckY - 0.095
        const stemLen = Math.max(0.12, RAIL_Y - stemBottom)
        return {
          slug: spot.product.slug,
          x: spot.x,
          armCenterY,
          stemLen,
          stemY: stemBottom + stemLen * 0.5,
        }
      }),
    [],
  )

  useEffect(() => {
    return () => {
      Object.values(mats).forEach((m) => m.dispose())
      if (inspectionTimer.current !== null) {
        window.clearTimeout(inspectionTimer.current)
        inspectionTimer.current = null
      }
      cancelShowroomHoverClear()
      document.body.style.cursor = ''
    }
  }, [mats])

  const computeHoverScreen = useCallback(
    (spotIndex: number) => {
      const spot = COLLECTION_SPOTS[spotIndex]
      if (!spot || size.width <= 0 || size.height <= 0) return null
      const sil = spot.product.silhouette
      const halfW = 0.51 * sil.bodyWidth * sil.sleeve
      const shoulderY = spot.y + 1.24 * sil.bodyLength

      const vr = tmpProj.current
      vr.set((spot.x + halfW) * groupScale, shoulderY * groupScale, RAIL_Z + 0.08).project(camera)
      const rightPxX = (vr.x * 0.5 + 0.5) * size.width
      const rightPxY = (-vr.y * 0.5 + 0.5) * size.height

      const vl = tmpProjLeft.current
      vl.set((spot.x - halfW) * groupScale, shoulderY * groupScale, RAIL_Z + 0.08).project(camera)
      const leftPxX = (vl.x * 0.5 + 0.5) * size.width

      const flipLeft = spotIndex === COLLECTION_SPOTS.length - 1 || rightPxX + 24 + 220 > size.width - 24
      const rawX = flipLeft ? leftPxX - 24 - 220 : rightPxX + 24
      const rawY = rightPxY - 12

      return {
        x: Math.round(THREE.MathUtils.clamp(rawX, 24, Math.max(24, size.width - 244))),
        y: Math.round(THREE.MathUtils.clamp(rawY, 108, Math.max(108, size.height - 160))),
      }
    },
    [camera, groupScale, size.height, size.width],
  )

  /* ---- Pointer drag-pan with strict 5px drag threshold ---- */
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (view.progress < 8.0 || view.progress >= 8.98) return
      const target = e.target as HTMLElement | null
      if (target?.closest('[data-ui]') || target?.closest('header')) return
      if (stageStore.get().focus !== null) return

      drag.current.active = true
      drag.current.downX = e.clientX
      drag.current.downY = e.clientY
      drag.current.lastX = e.clientX
      isDraggingRef.current = false
      wasDraggedRef.current = false
    }

    const onMove = (e: PointerEvent) => {
      if (!drag.current.active) return
      if (stageStore.get().focus !== null) {
        drag.current.active = false
        isDraggingRef.current = false
        return
      }

      const dist = Math.hypot(e.clientX - drag.current.downX, e.clientY - drag.current.downY)
      if (!isDraggingRef.current && dist >= DRAG_THRESHOLD_PX) {
        isDraggingRef.current = true
        wasDraggedRef.current = true
        clearShowroomHoverNow()
        document.body.style.cursor = 'grabbing'
      }

      if (isDraggingRef.current) {
        const dx = e.clientX - drag.current.lastX
        nav.current.panT = THREE.MathUtils.clamp(nav.current.panT - dx * 0.0045, -1.6, 1.6)
        nav.current.yawT = THREE.MathUtils.clamp(nav.current.yawT - dx * 0.0005, -0.18, 0.18)
      }
      drag.current.lastX = e.clientX
    }

    const onUp = () => {
      if (!drag.current.active) return
      drag.current.active = false
      if (isDraggingRef.current) {
        isDraggingRef.current = false
        document.body.style.cursor = ''
      }
      // Note: wasDraggedRef.current stays true until next pointerdown so synthetic click is suppressed.
    }

    window.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      document.body.style.cursor = ''
    }
  }, [])

  /* ---- Keyboard navigation (arrows in overview, Escape to return) ---- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (view.progress < 8.0 || view.progress >= 8.98) return
      const s = stageStore.get()

      if (e.key === 'Escape') {
        if (!productModal.get().slug && s.focus !== null) {
          e.preventDefault()
          resetShowroom()
        }
        return
      }

      if (s.showroomState !== 'SHOWROOM_OVERVIEW' && s.showroomState !== 'GARMENT_HOVER') return
      if (s.focus !== null) return

      const panStep = e.shiftKey ? 0.5 : 0.25
      const yawStep = e.shiftKey ? 0.06 : 0.03
      if (e.key === 'ArrowLeft') {
        nav.current.panT = THREE.MathUtils.clamp(nav.current.panT - panStep, -1.6, 1.6)
        nav.current.yawT = THREE.MathUtils.clamp(nav.current.yawT + yawStep, -0.18, 0.18)
      } else if (e.key === 'ArrowRight') {
        nav.current.panT = THREE.MathUtils.clamp(nav.current.panT + panStep, -1.6, 1.6)
        nav.current.yawT = THREE.MathUtils.clamp(nav.current.yawT - yawStep, -0.18, 0.18)
      } else {
        return
      }
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  /* ---- Focus & reset camera transitions ---- */
  useEffect(() => {
    if (inspectionTimer.current !== null) {
      window.clearTimeout(inspectionTimer.current)
      inspectionTimer.current = null
    }

    if (focus) {
      const spot = COLLECTION_SPOTS.find((sp) => sp.product.slug === focus)
      if (spot) {
        const gx = spot.x * groupScale
        camAnim.current.active = true
        camAnim.current.elapsed = 0
        camAnim.current.duration = 0.65
        camAnim.current.toOverview = false
        camAnim.current.fromPos.copy(camera.position)
        camAnim.current.fromLook.copy(currentLook.current)
        camAnim.current.toPos.set(gx + 0.56, 0.06, -0.42)
        camAnim.current.toLook.set(gx + 0.56, 0.14, RAIL_Z)

        inspectionTimer.current = window.setTimeout(() => {
          inspectionTimer.current = null
          const cur = stageStore.get()
          if (cur.focus === focus && view.progress >= 8.0 && view.progress < 8.98) {
            stageStore.set({ showroomState: 'GARMENT_INSPECTION' })
          }
        }, 300)
      }
    } else if (prevFocus.current !== null) {
      nav.current.panT = 0
      nav.current.yawT = 0
      camAnim.current.active = true
      camAnim.current.elapsed = 0
      camAnim.current.duration = 0.55
      camAnim.current.toOverview = true
      camAnim.current.fromPos.copy(camera.position)
      camAnim.current.fromLook.copy(currentLook.current)
      camAnim.current.toPos.set(...OVERVIEW_REST_POS)
      camAnim.current.toLook.set(...OVERVIEW_REST_LOOK)
    }

    prevFocus.current = focus
  }, [focus, camera, groupScale])

  useEffect(() => {
    if (!reset) return
    nav.current.panT = 0
    nav.current.yawT = 0
  }, [reset])

  useFrame((_, delta) => {
    const inScene = view.progress >= 8.0 && view.progress < 8.98

    if (wasInScene.current && !inScene) {
      if (inspectionTimer.current !== null) {
        window.clearTimeout(inspectionTimer.current)
        inspectionTimer.current = null
      }
      camAnim.current.active = false
      nav.current = { pan: 0, panT: 0, yaw: 0, yawT: 0 }
      const s = stageStore.get()
      if (
        s.focus !== null ||
        s.hover !== null ||
        s.selected !== null ||
        s.showroomState !== 'SHOWROOM_OVERVIEW'
      ) {
        resetShowroom()
      }
      document.body.style.cursor = ''
    }
    wasInScene.current = inScene

    if (!inScene) return

    tintRoom(mats)
    tint(mats.alcoveInterior.color, 0.85)
    tint(mats.benchBase.color, 1.1)

    // 1. Update camera (Showroom owns camera exclusively while 8.00 <= view.progress < 8.98)
    const l = clamp01(view.progress - 8.0)
    const introK = easeCamera(clamp01(l / 0.18))
    lerp3(tmpPos.current, OVERVIEW_START_POS, OVERVIEW_REST_POS, introK)
    lerp3(tmpLook.current, OVERVIEW_START_LOOK, OVERVIEW_REST_LOOK, introK)

    const n = nav.current
    n.pan = THREE.MathUtils.damp(n.pan, n.panT, 6.5, delta)
    n.yaw = THREE.MathUtils.damp(n.yaw, n.yawT, 6.5, delta)

    tmpPos.current.x += n.pan
    tmpLook.current.x += n.pan - Math.sin(n.yaw) * 3.0

    const aspect = size.width / Math.max(size.height, 1)
    const fit = aspect < 1.15 ? Math.min(1.9, 1.16 / Math.pow(aspect, 0.62)) : 1
    if (fit !== 1) {
      tmpFitOffset.current.copy(tmpPos.current).sub(tmpLook.current).multiplyScalar(fit)
      tmpPos.current.copy(tmpLook.current).add(tmpFitOffset.current)
    }

    const activeFocus = stageStore.get().focus

    if (camAnim.current.active) {
      camAnim.current.elapsed += Math.min(delta, 0.05)
      const k = easeCamera(clamp01(camAnim.current.elapsed / camAnim.current.duration))
      const destPos = camAnim.current.toOverview ? tmpPos.current : camAnim.current.toPos
      const destLook = camAnim.current.toOverview ? tmpLook.current : camAnim.current.toLook

      camera.position.lerpVectors(camAnim.current.fromPos, destPos, k)
      currentLook.current.lerpVectors(camAnim.current.fromLook, destLook, k)
      camera.lookAt(currentLook.current)

      if (k >= 1) {
        camAnim.current.active = false
        if (camAnim.current.toOverview) {
          n.pan = 0
          n.yaw = 0
        }
      }
    } else if (activeFocus) {
      const spot = COLLECTION_SPOTS.find((sp) => sp.product.slug === activeFocus)
      if (spot) {
        const gx = spot.x * groupScale
        camera.position.set(gx + 0.56, 0.06, -0.42)
        currentLook.current.set(gx + 0.56, 0.14, RAIL_Z)
        camera.lookAt(currentLook.current)
      }
    } else {
      camera.position.copy(tmpPos.current)
      currentLook.current.copy(tmpLook.current)
      camera.lookAt(currentLook.current)
    }

    if (Math.abs(camera.fov - SHOWROOM_FOV) > 0.01) {
      camera.fov = SHOWROOM_FOV
      camera.updateProjectionMatrix()
    }

    // 2. Project all 6 garment chest centers for deterministic QA raycast verification
    if (size.width > 0 && size.height > 0) {
      for (let i = 0; i < COLLECTION_SPOTS.length; i++) {
        const spot = COLLECTION_SPOTS[i]
        const chestY = spot.y + 0.88 * spot.product.silhouette.bodyLength
        tmpProj.current.set(spot.x * groupScale, chestY * groupScale, RAIL_Z + 0.12).project(camera)
        const px = (tmpProj.current.x * 0.5 + 0.5) * size.width
        const py = (-tmpProj.current.y * 0.5 + 0.5) * size.height
        const visible =
          tmpProj.current.z > -1 &&
          tmpProj.current.z < 1 &&
          px >= 0 &&
          px <= size.width &&
          py >= 0 &&
          py <= size.height
        setGarmentScreenCoord(spot.product.slug, {
          x: Math.round(px),
          y: Math.round(py),
          visible,
        })
      }

      // Keep hoverScreen synced with camera/hover while GARMENT_HOVER
      const s = stageStore.get()
      if (s.hover && s.focus === null && s.showroomState === 'GARMENT_HOVER') {
        const idx = COLLECTION_SPOTS.findIndex((sp) => sp.product.slug === s.hover)
        if (idx >= 0) {
          const coord = computeHoverScreen(idx)
          if (
            coord &&
            (!s.hoverScreen ||
              Math.abs(s.hoverScreen.x - coord.x) > 1 ||
              Math.abs(s.hoverScreen.y - coord.y) > 1)
          ) {
            stageStore.set({ hoverScreen: coord })
          }
        }
      }
    }

    // 3. Smooth Moss architectural plinth highlight bar beneath hovered or selected garment
    if (plinthBarRef.current) {
      const s = stageStore.get()
      const activeSlug =
        s.showroomState !== 'SHOWROOM_OVERVIEW' ? (s.selected ?? s.hover) : null
      const targetSpot = activeSlug
        ? COLLECTION_SPOTS.find((sp) => sp.product.slug === activeSlug)
        : null
      if (targetSpot) {
        plinthBarRef.current.visible = true
        plinthBarX.current = THREE.MathUtils.damp(plinthBarX.current, targetSpot.x, 12, delta)
        plinthBarRef.current.position.x = plinthBarX.current
      } else {
        plinthBarRef.current.visible = false
      }
    }
  })

  return (
    <group scale={groupScale}>
      {/* Dark Atelier Studio Lighting (zero white clipping, velvety dark fold separation) */}
      <hemisphereLight args={['#FBF8F5', '#332E2B', 0.28]} />
      <directionalLight
        position={[0, 5.2, 3.8]}
        color="#FFFDFB"
        intensity={1.75}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0002}
        shadow-normalBias={0.02}
        shadow-radius={10}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={4}
        shadow-camera-bottom={-4}
        shadow-camera-near={1}
        shadow-camera-far={24}
      />
      <directionalLight position={[5.2, 2.4, -4.6]} color="#E9C58B" intensity={2.6} />
      <directionalLight position={[-5.2, 2.4, -4.6]} color="#E2E4EC" intensity={2.4} />
      <pointLight
        position={[0, 3.6, -1.2]}
        color="#F2DEC0"
        intensity={1.2}
        distance={16}
        decay={0.6}
      />
      <directionalLight position={[0, -0.4, 4.8]} color="#F3EEEA" intensity={0.42} />

      {/* Satin dark slate architectural floor (#0D0F14) at y = -0.82 */}
      <mesh
        position={[0, -0.82, 3.0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={mats.floor}
        receiveShadow
        raycast={noopRaycast}
      >
        <planeGeometry args={[56, 30]} />
      </mesh>

      {/* Rear monolithic dark obsidian-slate gallery wall (#13161E) */}
      <mesh
        position={[0, 5.59, -5.6]}
        material={mats.monolithicWall}
        receiveShadow
        raycast={noopRaycast}
      >
        <boxGeometry args={[24.0, 12.82, 0.24]} />
      </mesh>

      {/* Recessed #0F1218 dark gallery alcove interior + #13161E surround */}
      <mesh
        position={[0, 0.79, -5.44]}
        material={mats.alcoveInterior}
        receiveShadow
        raycast={noopRaycast}
      >
        <boxGeometry args={[9.0, 3.22, 0.08]} />
      </mesh>
      <mesh
        position={[-8.25, 5.59, -5.4]}
        material={mats.monolithicWall}
        receiveShadow
        raycast={noopRaycast}
      >
        <boxGeometry args={[7.5, 12.82, 0.16]} />
      </mesh>
      <mesh
        position={[8.25, 5.59, -5.4]}
        material={mats.monolithicWall}
        receiveShadow
        raycast={noopRaycast}
      >
        <boxGeometry args={[7.5, 12.82, 0.16]} />
      </mesh>
      <mesh
        position={[0, 7.2, -5.4]}
        material={mats.monolithicWall}
        receiveShadow
        raycast={noopRaycast}
      >
        <boxGeometry args={[9.0, 9.6, 0.16]} />
      </mesh>

      {/* Dark fluted architectural side pilasters (#1E222D) framing the gallery wings */}
      {[-1, 1].map((side) =>
        WING_FLUTE_OFFSETS.map((off, idx) => (
          <mesh
            key={`wing-flute-${side}-${idx}`}
            position={[side * 4.78 + off, 0.79, -5.3]}
            material={mats.flutedPilaster}
            receiveShadow
            raycast={noopRaycast}
          >
            <boxGeometry args={[0.072, 3.22, 0.055]} />
          </mesh>
        )),
      )}

      {/* Left & Right dark architectural side walls (#151821) */}
      <mesh
        position={[-6.8, 5.59, -0.5]}
        material={mats.sideWall}
        receiveShadow
        raycast={noopRaycast}
      >
        <boxGeometry args={[0.24, 12.82, 10.2]} />
      </mesh>
      <mesh
        position={[6.8, 5.59, -0.5]}
        material={mats.sideWall}
        receiveShadow
        raycast={noopRaycast}
      >
        <boxGeometry args={[0.24, 12.82, 10.2]} />
      </mesh>

      {/* Monolithic dark-stone display plinth (#1A1D26) with recessed champagne base reveal (#8E734E) */}
      <mesh
        position={[0, -0.779, RAIL_Z]}
        material={mats.showroomPlinth}
        castShadow
        receiveShadow
        raycast={noopRaycast}
      >
        <boxGeometry args={[7.84, 0.082, 1.44]} />
      </mesh>
      <mesh position={[0, -0.736, RAIL_Z]} material={mats.champagneReveal} raycast={noopRaycast}>
        <boxGeometry args={[7.72, 0.004, 1.32]} />
      </mesh>
      <mesh
        position={[0, -0.727, RAIL_Z]}
        material={mats.showroomPlinth}
        castShadow
        receiveShadow
        raycast={noopRaycast}
      >
        <boxGeometry args={[7.8, 0.014, 1.4]} />
      </mesh>

      {/* Subtle #C9AD82 champagne architectural plinth highlight bar */}
      <mesh
        ref={plinthBarRef}
        position={[0, -0.715, RAIL_Z + 0.48]}
        material={mats.champagneBar}
        visible={false}
        raycast={noopRaycast}
      >
        <boxGeometry args={[0.94, 0.008, 0.036]} />
      </mesh>

      {/* Brushed warm champagne (#9A8262) tubular architectural gantry, uprights & machined floor flanges */}
      <mesh
        position={[0, RAIL_Y, RAIL_Z]}
        rotation={[0, 0, Math.PI / 2]}
        material={mats.railChampagne}
        castShadow
        raycast={noopRaycast}
      >
        <cylinderGeometry args={[0.016, 0.016, 7.8, 20]} />
      </mesh>
      {[-3.9, 3.9].map((x) => (
        <group key={x} position={[x, 0, RAIL_Z]}>
          <mesh
            position={[0, 0.15, 0]}
            material={mats.railChampagne}
            castShadow
            raycast={noopRaycast}
          >
            <cylinderGeometry args={[0.018, 0.018, 1.74, 16]} />
          </mesh>
          <mesh
            position={[0, -0.712, 0]}
            material={mats.railChampagne}
            castShadow
            receiveShadow
            raycast={noopRaycast}
          >
            <cylinderGeometry args={[0.056, 0.064, 0.016, 24]} />
          </mesh>
          <mesh position={[0, RAIL_Y, 0]} material={mats.railChampagne} raycast={noopRaycast}>
            <sphereGeometry args={[0.021, 14, 14]} />
          </mesh>
        </group>
      ))}

      {/* Physical brushed-champagne hanger drops connecting each garment collar to the rail */}
      {hangers.map((h) => (
        <group key={h.slug} position={[h.x, 0, RAIL_Z]}>
          <mesh
            position={[0, RAIL_Y, 0]}
            rotation={[0, Math.PI / 2, 0]}
            material={mats.railChampagne}
            raycast={noopRaycast}
          >
            <torusGeometry args={[0.024, 0.0055, 8, 20]} />
          </mesh>
          <mesh
            position={[0, h.stemY, 0]}
            material={mats.railChampagne}
            castShadow
            raycast={noopRaycast}
          >
            <cylinderGeometry args={[0.006, 0.006, h.stemLen, 10]} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              position={[side * 0.052, h.armCenterY, 0]}
              rotation={[0, 0, -side * 1.24]}
              material={mats.railChampagne}
              raycast={noopRaycast}
            >
              <cylinderGeometry args={[0.0055, 0.0055, 0.11, 8]} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Minimalist dark stone & obsidian gallery bench on far-right gallery foreground */}
      <group position={[4.9, -0.82, -1.6]}>
        <mesh
          position={[0, 0.3675, 0]}
          material={mats.showroomPlinth}
          castShadow
          receiveShadow
          raycast={noopRaycast}
        >
          <boxGeometry args={[0.48, 0.065, 1.36]} />
        </mesh>
        {[-0.46, 0.46].map((zOff) => (
          <mesh
            key={zOff}
            position={[0, 0.1675, zOff]}
            material={mats.benchBase}
            castShadow
            receiveShadow
            raycast={noopRaycast}
          >
            <boxGeometry args={[0.4, 0.335, 0.06]} />
          </mesh>
        ))}
        <mesh
          position={[0, 0.14, 0]}
          material={mats.champagneReveal}
          castShadow
          raycast={noopRaycast}
        >
          <boxGeometry args={[0.036, 0.036, 0.86]} />
        </mesh>
      </group>

      {/* All 6 real catalogue garments (PRODUCTS[0..5], zero duplicates) */}
      {COLLECTION_SPOTS.map((spot, idx) => {
        const isSelected = selected === spot.product.slug
        const activeColourIdx = isSelected
          ? stageColor % spot.product.colours.length
          : spot.colourIdx
        const isHovered = hover === spot.product.slug && !focus

        return (
          <group key={spot.product.slug} position={[spot.x, spot.y, RAIL_Z]}>
            <Shirt
              colour={spot.product.colours[activeColourIdx].hex}
              silhouette={spot.product.silhouette}
              fabric={fabricOf(spot.product.slug)}
              sway={0}
              scale={1}
              mark={spot.mark}
              highlight={isHovered ? 1 : 0}
              onPointerOver={(e) => {
                e.stopPropagation()
                if (view.progress < 8.0 || view.progress >= 8.98) return
                if (isDraggingRef.current || stageStore.get().focus !== null) return
                const coord = computeHoverScreen(idx)
                setShowroomHover(spot.product.slug, coord)
              }}
              onPointerOut={(e) => {
                e.stopPropagation()
                if (stageStore.get().focus !== null) return
                scheduleShowroomHoverClear(spot.product.slug, 50)
              }}
              onClick={(e) => {
                e.stopPropagation()
                if (view.progress < 8.0 || view.progress >= 8.98) return
                if (wasDraggedRef.current || isDraggingRef.current) return
                if (stageStore.get().focus === spot.product.slug) return
                plinthBarX.current = spot.x
                selectShowroomGarment(spot.product.slug)
              }}
            />
          </group>
        )
      })}
    </group>
  )
}
