import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Shirt } from '../Shirt'
import { PRODUCTS, type Product } from '../../lib/products'
import { stageStore, useStage } from '../../lib/scenes'
import { openProduct, useOpenProduct } from '../../lib/productModal'
import { useNarrowView } from '../useNarrowView'

/**
 * Scene 14 — the store the visitor can walk through.
 *
 * Three kinds of input, kept apart from the scroll film:
 *   drag / arrow keys / on-screen controls  turn and step the room
 *   hover                                   the garment itself lights up
 *   click                                   the camera eases to that garment,
 *                                           then the product dialog opens
 *
 * The room never leaves its own bounds, and one button sends it home.
 */

const CAM_Z = 9.4
const YAW_LIMIT = 0.9

const RAIL_ONE = [-4.2, -2.1, 0, 2.1, 4.2]
const RAIL_TWO = [-3.2, -2.15, -1.1]

/** World position of every interactive garment, used by the focus dolly. */
type Spot = {
  product: Product
  colour: number
  pos: [number, number, number]
  rot: number
  scale: number
}

const HERO: Spot = { product: PRODUCTS[4], colour: 1, pos: [0, -0.95, -1.2], rot: 0, scale: 1 }
const SIDE: Spot = { product: PRODUCTS[1], colour: 1, pos: [3.5, -0.55, -0.4], rot: -0.35, scale: 0.96 }

const RAIL_ONE_SPOTS: Spot[] = RAIL_ONE.map((x, i) => ({
  product: PRODUCTS[i % 5],
  colour: 0,
  pos: [x, 0.8, -5.4],
  rot: 0,
  scale: 0.9,
}))

const RAIL_TWO_SPOTS: Spot[] = RAIL_TWO.map((x, i) => ({
  product: PRODUCTS[(i + 2) % 6],
  colour: 0,
  pos: [0.6 + x, 0.94, -2.6],
  rot: 0,
  scale: 0.9,
}))

const SPOTS = [HERO, ...RAIL_ONE_SPOTS, ...RAIL_TWO_SPOTS, SIDE]

const FOCUS: Record<string, [number, number, number]> = {}
SPOTS.forEach((spot) => {
  if (!FOCUS[spot.product.slug]) FOCUS[spot.product.slug] = spot.pos
})

/* ---- hover: real mesh targets, 50ms exit grace, none while dragging ---- */
let dragging = false
let graceTimer: number | null = null

function beginHover(slug: string) {
  if (dragging) return
  if (graceTimer) {
    window.clearTimeout(graceTimer)
    graceTimer = null
  }
  if (stageStore.get().hover !== slug) stageStore.set({ hover: slug })
  document.body.style.cursor = 'pointer'
}

function endHover(slug: string) {
  if (graceTimer) window.clearTimeout(graceTimer)
  graceTimer = window.setTimeout(() => {
    if (stageStore.get().hover === slug) stageStore.set({ hover: null })
    document.body.style.cursor = ''
    graceTimer = null
  }, 50)
}

/** Handlers for one garment mesh. The cloth is the target, never a label. */
function garmentHandlers(slug: string, onInspect: (s: string) => void) {
  return {
    onPointerOver: (e: { stopPropagation: () => void }) => {
      e.stopPropagation()
      beginHover(slug)
    },
    onPointerOut: (e: { stopPropagation: () => void }) => {
      e.stopPropagation()
      endHover(slug)
    },
    onClick: (e: { stopPropagation: () => void }) => {
      e.stopPropagation()
      if (dragging) return
      onInspect(slug)
    },
  }
}

export function Showroom() {
  const narrow = useNarrowView()
  const root = useRef<THREE.Group>(null)
  const focus = useStage((s) => s.focus)
  const reset = useStage((s) => s.reset)
  const openSlug = useOpenProduct()

  const heroHighlight = useHighlight(HERO.product.slug)
  const nav = useRef({ yaw: 0, yawT: 0, pitch: 0, pitchT: 0, zoom: 1, zoomT: 1 })
  const drag = useRef({ active: false, x: 0, y: 0 })
  const saved = useRef({ yaw: 0, pitch: 0, zoom: 1 })
  const timer = useRef<number | null>(null)

  const goHome = () => {
    nav.current.yawT = 0
    nav.current.pitchT = 0
    nav.current.zoomT = 1
    saved.current = { yaw: 0, pitch: 0, zoom: 1 }
  }

  /* ---- look around: one pointer, generous but bounded ---- */
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('[data-ui]') || stageStore.get().focus) return
      drag.current.active = true
      dragging = true
      drag.current.x = e.clientX
      drag.current.y = e.clientY
      if (stageStore.get().hover) stageStore.set({ hover: null })
      document.body.style.cursor = 'grabbing'
    }
    const move = (e: PointerEvent) => {
      if (!drag.current.active) return
      const dx = e.clientX - drag.current.x
      const dy = e.clientY - drag.current.y
      drag.current.x = e.clientX
      drag.current.y = e.clientY
      nav.current.yawT = THREE.MathUtils.clamp(nav.current.yawT - dx * 0.0024, -YAW_LIMIT, YAW_LIMIT)
      nav.current.pitchT = THREE.MathUtils.clamp(nav.current.pitchT - dy * 0.0012, -0.06, 0.1)
    }
    const up = () => {
      drag.current.active = false
      dragging = false
      document.body.style.cursor = ''
    }
    window.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      document.body.style.cursor = ''
    }
  }, [])

  /* ---- step through the room with the keyboard ---- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (stageStore.get().focus) return
      const step = e.shiftKey ? 0.32 : 0.14
      if (e.key === 'ArrowLeft') nav.current.yawT = THREE.MathUtils.clamp(nav.current.yawT + step, -YAW_LIMIT, YAW_LIMIT)
      else if (e.key === 'ArrowRight') nav.current.yawT = THREE.MathUtils.clamp(nav.current.yawT - step, -YAW_LIMIT, YAW_LIMIT)
      else if (e.key === 'ArrowUp') nav.current.zoomT = THREE.MathUtils.clamp(nav.current.zoomT * 1.06, 0.85, 2.1)
      else if (e.key === 'ArrowDown') nav.current.zoomT = THREE.MathUtils.clamp(nav.current.zoomT / 1.06, 0.85, 2.1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  /* ---- focus a garment, then let the dialog cover the move ---- */
  useEffect(() => {
    const target = focus ? FOCUS[focus] : null
    if (target) {
      saved.current = { yaw: nav.current.yawT, pitch: nav.current.pitchT, zoom: nav.current.zoomT }
      nav.current.yawT = Math.atan2(target[0], CAM_Z - target[2])
      nav.current.pitchT = 0
      nav.current.zoomT = 1.55
    } else {
      nav.current.yawT = saved.current.yaw
      nav.current.pitchT = saved.current.pitch
      nav.current.zoomT = saved.current.zoom
    }
  }, [focus])

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [])

  /* when the dialog closes, give the showroom back to the visitor */
  useEffect(() => {
    if (!openSlug && stageStore.get().focus) stageStore.set({ focus: null })
  }, [openSlug])

  useEffect(() => {
    if (!reset) return
    goHome()
    stageStore.set({ focus: null })
  }, [reset])

  const inspect = (slug: string) => {
    stageStore.set({ selected: slug, focus: slug, hover: slug })
    if (timer.current) window.clearTimeout(timer.current)
    // camera move ~650ms, then the panel opens over the settled product
    timer.current = window.setTimeout(() => openProduct(slug), 650)
  }

  useFrame((_, delta) => {
    if (!root.current) return
    const n = nav.current
    n.yaw = THREE.MathUtils.damp(n.yaw, n.yawT, 4.5, delta)
    n.pitch = THREE.MathUtils.damp(n.pitch, n.pitchT, 4.5, delta)
    n.zoom = THREE.MathUtils.damp(n.zoom, n.zoomT, 2.6, delta)
    root.current.rotation.y = n.yaw
    root.current.rotation.x = n.pitch
    root.current.scale.setScalar(n.zoom)
  })

  return (
    <group scale={narrow ? 0.82 : 1}>
      <ambientLight intensity={0.8} />
      <directionalLight
        position={[6.5, 5.2, 5.5]}
        intensity={2.0}
        color="#f2efe8"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={7}
        shadow-camera-bottom={-4}
      />
      <directionalLight position={[-7, 3.5, 2]} intensity={1.0} color="#e8e3d9" />
      {/* a low front fill: keeps the garment faces readable without a halo */}
      <directionalLight position={[0, 1.6, 8]} intensity={0.95} color="#f2efe8" />
      <pointLight position={[0, 3.2, 1.5]} intensity={2.2} color="#f2efe8" distance={16} />
      <pointLight position={[-3.4, 2.6, -4]} intensity={1.6} color="#f2efe8" distance={14} />
      <pointLight position={[4.5, 2.8, -2]} intensity={1.4} color="#f2efe8" distance={12} />

      <group ref={root}>
        {/* floor */}
        <mesh position={[0, -1.35, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[40, 40]} />
          <meshStandardMaterial color="#d5cabb" roughness={0.8} metalness={0} />
        </mesh>

        {/* warm floorboards: the boards and their joints catch the window light */}
        <mesh position={[0, -1.47, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[6, 12]} />
          <meshStandardMaterial color="#d5cabb" roughness={0.75} metalness={0} />
        </mesh>
        {[-4.5, -2.25, 0, 2.25, 4.5].map((x) => (
          <mesh key={x} position={[x, -1.45, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.05, 12]} />
            <meshStandardMaterial color="#777a65" roughness={0.7} />
          </mesh>
        ))}

          {/* two free-standing panels, set off the back wall: a real room has edges, shadows and a gap to read depth in */}
        <mesh position={[-4.6, 1.05, -6.4]} rotation={[0, 0.1, 0]} receiveShadow castShadow>
          <boxGeometry args={[3.4, 4.7, 0.18]} />
          <meshStandardMaterial color="#d5cabb" roughness={0.92} />
        </mesh>
        <mesh position={[4.6, 1.05, -6.4]} rotation={[0, -0.1, 0]} receiveShadow castShadow>
          <boxGeometry args={[3.4, 4.7, 0.18]} />
          <meshStandardMaterial color="#d5cabb" roughness={0.92} />
        </mesh>
          {/* back wall, side returns, skirting */}
        <mesh position={[0, 3, -7.6]} receiveShadow>
          <planeGeometry args={[26, 14]} />
          <meshStandardMaterial color="#e8e3d9" roughness={0.92} />
        </mesh>
        {[-7.2, 7.2].map((x) => (
          <mesh key={x} position={[x, 2.6, -1]} rotation={[0, x < 0 ? Math.PI / 2 : -Math.PI / 2, 0]} receiveShadow>
            <planeGeometry args={[14, 14]} />
            <meshStandardMaterial color="#d5cabb" roughness={0.94} />
          </mesh>
        ))}
        <mesh position={[0, -1.33, -7.55]}>
          <boxGeometry args={[26, 0.12, 0.06]} />
          <meshStandardMaterial color="#d5cabb" roughness={0.7} />
        </mesh>

        {/* a tall window right: pale panes and a deep reveal cast a real
            sun patch across the floor and the hero garment */}
        <mesh position={[6.3, 2.1, -3.2]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
          <planeGeometry args={[3.4, 4.8]} />
          <meshStandardMaterial color="#e8e3d9" roughness={0.9} />
        </mesh>
        <mesh position={[6.29, 2.1, -2.4]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[1.55, 4.6]} />
          <meshBasicMaterial color="#f2efe8" />
        </mesh>
        <mesh position={[6.29, 2.1, -4.0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[1.55, 4.6]} />
          <meshBasicMaterial color="#f2efe8" />
        </mesh>
        <mesh position={[6.26, 2.1, -3.2]}>
          <boxGeometry args={[0.09, 4.9, 0.09]} />
          <meshStandardMaterial color="#777a65" roughness={0.55} metalness={0.35} />
        </mesh>
        {[-0.3, 4.5].map((y) => (
          <mesh key={y} position={[6.26, y, -3.2]}>
            <boxGeometry args={[0.09, 0.07, 3.5]} />
            <meshStandardMaterial color="#777a65" roughness={0.55} metalness={0.35} />
          </mesh>
        ))}

        {/* ceiling with three light trays over the displays */}
        {/* the ceiling must not cast, or it paints a hard rectangle on the wall */}
        <mesh position={[0, 5.1, -3]} castShadow={false} receiveShadow={false}>
          <boxGeometry args={[20, 0.06, 8]} />
          <meshStandardMaterial color="#e8e3d9" roughness={0.8} />
        </mesh>
        {[-3.4, 0, 3.4].map((x) => (
          <mesh key={x} position={[x, 5.05, -3.4]}>
            <boxGeometry args={[0.34, 0.03, 4.6]} />
            <meshStandardMaterial color="#f2efe8" emissive="#e8e3d9" emissiveIntensity={0.22} roughness={0.5} />
          </mesh>
        ))}

        {/* raised plinth, centre */}
        <mesh position={[0, -1.15, -1.2]} receiveShadow castShadow>
          <boxGeometry args={[6.4, 0.4, 5]} />
          <meshStandardMaterial color="#b9ae9c" roughness={0.62} />
        </mesh>
        <mesh position={[0, -0.94, -1.2]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.28, 1.3, 64]} />
          <meshBasicMaterial color="#d5cabb" transparent opacity={0.55} />
        </mesh>

        {/* hero mannequin on the plinth */}
        <group position={[0, -0.95, -1.2]}>
          <MannequinLite />
          <Shirt
            colour={HERO.product.colours[HERO.colour].hex}
            silhouette={HERO.product.silhouette}
            sway={0.35}
            highlight={heroHighlight}
            {...garmentHandlers(HERO.product.slug, inspect)}
          />
        </group>

        {/* rail one, far wall */}
        <Rail z={-5.4} x0={-4.9} x1={4.9} y={2.62} />
        {RAIL_ONE_SPOTS.map((spot, i) => (
          <group key={`a-${i}`} position={[spot.pos[0], spot.pos[1], spot.pos[2]]}>
            <Hanger />
            <HangingGarment spot={spot} onInspect={inspect} />
          </group>
        ))}

        {/* rail two, near left */}
        <Rail z={-2.6} x0={-4.9} x1={-0.3} y={2.77} />
        {RAIL_TWO_SPOTS.map((spot, i) => (
          <group key={`b-${i}`} position={[spot.pos[0], spot.pos[1], spot.pos[2]]}>
            <Hanger />
            <HangingGarment spot={spot} onInspect={inspect} />
          </group>
        ))}

        {/* free-standing garment, right */}
        <group position={SIDE.pos} rotation={[0, SIDE.rot, 0]}>
          <MannequinLite />
          <HangingGarment spot={SIDE} onInspect={inspect} />
        </group>

        {/* low bench, gives the room a human scale */}
        <group position={[-3.4, -0.72, 0.4]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[1.8, 0.12, 0.55]} />
            <meshStandardMaterial color="#9b8061" roughness={0.72} />
          </mesh>
          {[-0.7, 0.7].map((x) => (
            <mesh key={x} position={[x, -0.32, 0]}>
              <boxGeometry args={[0.08, 0.62, 0.45]} />
              <meshStandardMaterial color="#b9ae9c" metalness={0.7} roughness={0.4} />
            </mesh>
          ))}
        </group>
      </group>

      <mesh position={[0, -1.34, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[9, 48]} />
        <meshBasicMaterial color="#d5cabb" transparent opacity={0.12} />
      </mesh>
    </group>
  )
}

function useHighlight(slug: string) {
  const hover = useStage((s) => s.hover)
  const focus = useStage((s) => s.focus)
  return hover === slug || focus === slug ? 1 : 0
}

/**
 * One garment on a rail, or a free-standing one. The handlers sit on the mesh
 * group, so the cloth itself is the target — not a label in front of it.
 */
function HangingGarment({ spot, onInspect }: { spot: Spot; onInspect: (slug: string) => void }) {
  const highlight = useHighlight(spot.product.slug)

  return (
    <group {...garmentHandlers(spot.product.slug, onInspect)}>
      <Shirt
        colour={spot.product.colours[spot.colour].hex}
        silhouette={spot.product.silhouette}
        sway={0.18}
        scale={spot.scale}
        mark={false}
        highlight={highlight}
      />
    </group>
  )
}

function Rail({ x0, x1, y, z }: { x0: number; x1: number; y: number; z: number }) {
  const length = x1 - x0
  return (
    <group position={[(x0 + x1) / 2, y, z]}>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.022, 0.022, length, 12]} />
        <meshStandardMaterial color="#b9ae9c" metalness={0.25} roughness={0.45} />
      </mesh>
      {[x0, x1].map((x) => (
        <mesh key={x} position={[x - (x0 + x1) / 2, -y / 2 - 0.675, 0]}>
          <boxGeometry args={[0.025, y + 1.35, 0.025]} />
          <meshStandardMaterial color="#b9ae9c" metalness={0.25} roughness={0.5} />
        </mesh>
      ))}
    </group>
  )
}

/** Wire hanger: bar under the shoulders, two arms up to the hook on the rail. */
function Hanger() {
  const bar = 0.25
  const barY = 1.22
  const apexY = 1.46
  const rise = apexY - barY
  const armLen = Math.hypot(bar, rise)
  const angle = Math.atan2(bar, rise)
  const metal = <meshStandardMaterial color="#b9ae9c" metalness={0.25} roughness={0.45} />
  return (
    <group>
      <mesh position={[0, barY, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.009, 0.009, bar * 2, 8]} />
        {metal}
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * bar) / 2, barY + rise / 2, 0]} rotation={[0, 0, -s * angle]}>
          <cylinderGeometry args={[0.008, 0.008, armLen, 8]} />
          {metal}
        </mesh>
      ))}
      <mesh position={[0, apexY + 0.07, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 0.14, 8]} />
        {metal}
      </mesh>
      <mesh position={[0, apexY + 0.16, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.045, 0.007, 6, 24, Math.PI * 1.5]} />
        {metal}
      </mesh>
    </group>
  )
}

function MannequinLite() {
  const mat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#d5cabb', roughness: 0.5, metalness: 0.08 }),
    [],
  )
  return (
    <group>
      <mesh position={[0, 1.38, -0.01]} material={mat}>
        <cylinderGeometry args={[0.072, 0.085, 0.16, 20]} />
      </mesh>
      <mesh position={[0, 0.78, 0]} scale={[0.33, 0.52, 0.15]} material={mat}>
        <sphereGeometry args={[1, 24, 20]} />
      </mesh>
      <mesh position={[0, -0.95, 0]} material={mat}>
        <cylinderGeometry args={[0.075, 0.05, 0.42, 16]} />
      </mesh>
      <mesh position={[0, -1.32, 0]} material={mat}>
        <cylinderGeometry args={[0.17, 0.17, 0.02, 28]} />
      </mesh>
    </group>
  )
}
