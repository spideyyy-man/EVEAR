import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame } from '@react-three/fiber'
import { Shirt } from '../three/Shirt'
import { StudioEnv } from '../three/StudioEnv'
import { still } from '../lib/still'
import type { Fabric } from '../lib/fabrics'
import type { Silhouette } from '../lib/products'

type Inspect = 'front' | 'back' | 'detail'
type Rot = { y: number; target: number }

function ViewerPlinth() {
  const mats = useMemo(
    () => ({
      body: new THREE.MeshStandardMaterial({
        color: '#111319',
        roughness: 0.62,
        metalness: 0.2,
        envMapIntensity: 0.55,
      }),
      ring: new THREE.MeshStandardMaterial({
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
    }),
    [],
  )

  useEffect(() => {
    return () => {
      mats.body.dispose()
      mats.ring.dispose()
      mats.outerRing.dispose()
    }
  }, [mats])

  return (
    <group position={[0, -0.68, 0]}>
      <mesh material={mats.body} receiveShadow>
        <cylinderGeometry args={[0.84, 0.87, 0.06, 64]} />
      </mesh>
      <mesh position={[0, 0.0306, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.ring}>
        <ringGeometry args={[0.66, 0.67, 64]} />
      </mesh>
      <mesh position={[0, 0.0306, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.outerRing}>
        <ringGeometry args={[0.79, 0.798, 64]} />
      </mesh>
    </group>
  )
}

function ViewerShirt({
  colour,
  silhouette,
  fabric,
  rot,
  scale = 1.05,
}: {
  colour: string
  silhouette?: Silhouette
  fabric?: Fabric
  rot: React.RefObject<Rot>
  scale?: number
}) {
  const group = useRef<THREE.Group>(null)
  useFrame((state, delta) => {
    if (!group.current || !rot.current) return
    rot.current.y = THREE.MathUtils.damp(rot.current.y, rot.current.target, 4.5, delta)
    const t = still() ? 0 : state.clock.elapsedTime
    const idle = Math.sin(t * 0.18) * 0.035
    group.current.rotation.y = rot.current.y + idle
    group.current.position.y = -0.6 + Math.sin(t * 0.5) * 0.01
  })
  return (
    <group ref={group} position={[0, -0.6, 0]}>
      <Shirt colour={colour} silhouette={silhouette} fabric={fabric} sway={0.15} scale={scale} />
    </group>
  )
}

/** Camera that moves between the whole garment and a look close enough to count threads. */
function ViewerCamera({ inspect }: { inspect: Inspect }) {
  const look = useRef(new THREE.Vector3(0, 0, 0))
  const goal = inspect === 'detail' ? { z: 1.18, y: 0.64, look: 0.6 } : { z: 4.45, y: 0.12, look: 0 }
  useFrame((state, delta) => {
    const cam = state.camera as THREE.PerspectiveCamera
    cam.position.z = THREE.MathUtils.damp(cam.position.z, goal.z, 4, delta)
    cam.position.y = THREE.MathUtils.damp(cam.position.y, goal.y, 4, delta)
    look.current.y = THREE.MathUtils.damp(look.current.y, goal.look, 4, delta)
    cam.lookAt(look.current)
  })
  return null
}

class ViewerBoundary extends Component<{ children: ReactNode; background: string }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (this.state.failed) {
      return (
        <div
          className="flex h-full w-full items-center justify-center"
          style={{ background: this.props.background }}
          role="img"
          aria-label="3D view not available in this browser"
        >
          <p className="label text-[#A5A8B0]">3D view not available in this browser</p>
        </div>
      )
    }
    return this.props.children
  }
}

const VIEW_TURN: Record<Inspect, number> = { front: 0, back: Math.PI, detail: -0.3 }

export function GarmentViewer({
  colour,
  silhouette,
  fabric,
  className = '',
  background = '#0E1015',
  scale = 1.05,
  controls = true,
  active = true,
}: {
  colour: string
  silhouette?: Silhouette
  fabric?: Fabric
  className?: string
  background?: string
  scale?: number
  controls?: boolean
  /** False pauses the renderer. A viewer the visitor has scrolled past must
   *  not keep the main stage from holding its frame rate. */
  active?: boolean
}) {
  const rot = useRef<Rot>({ y: 0, target: 0 })
  const drag = useRef({ active: false, x: 0 })
  const wrapRef = useRef<HTMLDivElement>(null)
  const dial = useRef<HTMLDivElement>(null)
  const [inspect, setInspect] = useState<Inspect>('front')
  const [grabbing, setGrabbing] = useState(false)
  const [onScreen, setOnScreen] = useState(true)

  useEffect(() => {
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting))
    if (wrapRef.current) io.observe(wrapRef.current)
    return () => io.disconnect()
  }, [])

  const turnTo = (angle: number) => {
    rot.current.target = THREE.MathUtils.clamp(angle, -Math.PI, Math.PI)
    // written straight to the node: a render per pointer move would be waste
    dial.current?.setAttribute('aria-valuenow', String(Math.round(THREE.MathUtils.radToDeg(rot.current.target))))
  }

  const show = (v: Inspect) => {
    setInspect(v)
    turnTo(VIEW_TURN[v])
  }

  const release = () => {
    drag.current.active = false
    setGrabbing(false)
  }

  return (
    <div
      ref={wrapRef}
      className={`relative overflow-hidden ${className}`}
      style={{
        background: 'radial-gradient(circle at 50% 42%, #151923 0%, #0E1015 100%)',
      }}
    >
      <ViewerBoundary background={background}>
        <div
          className="relative h-full w-full touch-pan-y select-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#C9AD82]"
          style={{ cursor: grabbing ? 'grabbing' : 'grab' }}
          ref={dial}
          tabIndex={0}
          role="slider"
          aria-label="Turn the garment"
          aria-valuemin={-180}
          aria-valuemax={180}
          aria-valuenow={0}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
            e.preventDefault()
            turnTo(rot.current.target + (e.key === 'ArrowLeft' ? -0.26 : 0.26))
          }}
          onPointerDown={(e) => {
            if (e.button !== 0) return
            drag.current.active = true
            drag.current.x = e.clientX
            setGrabbing(true)
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (!drag.current.active) return
            const dx = e.clientX - drag.current.x
            drag.current.x = e.clientX
            turnTo(rot.current.target + dx * 0.01)
          }}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
        >
          <Canvas
            dpr={[1, 1.5]}
            frameloop={active && onScreen ? 'always' : 'never'}
            style={{ touchAction: 'pan-y' }}
            camera={{ position: [0, 0.12, 4.45], fov: 34 }}
            gl={{ antialias: true, alpha: false }}
            onCreated={({ gl }) => {
              gl.toneMapping = THREE.NeutralToneMapping
              gl.toneMappingExposure = 1.25
            }}
          >
            <color attach="background" args={[background]} />
            <StudioEnv intensity={0.95} />
            <hemisphereLight args={['#FBF8F5', '#332E2B', 0.6]} />
            <directionalLight position={[-2.8, 4.4, 4.6]} intensity={1.72} color="#FFFDFB" />
            <directionalLight position={[4.6, 2.0, -3.2]} intensity={2.45} color="#E9C58B" />
            <directionalLight position={[-4.6, 2.0, -3.2]} intensity={2.15} color="#E2E4EC" />
            <directionalLight position={[0, -0.5, 4.8]} intensity={0.38} color="#F3EEEA" />
            <ViewerPlinth />
            <ViewerShirt colour={colour} silhouette={silhouette} fabric={fabric} rot={rot} scale={scale} />
            <ViewerCamera inspect={inspect} />
          </Canvas>
          {/* in detail the cloth fills the frame and would swallow the hint */}
          {inspect !== 'detail' && (
            <span className="meta pointer-events-none absolute bottom-14 left-4 text-[#A5A8B0] sm:bottom-4">
              Drag to rotate
            </span>
          )}
        </div>
      </ViewerBoundary>

      {controls && (
        <div className="absolute bottom-3 right-3 flex gap-1.5" role="group" aria-label="View">
          {(['front', 'back', 'detail'] as const).map((v) => {
            const isActive = inspect === v
            return (
              <button
                key={v}
                type="button"
                onClick={() => show(v)}
                aria-pressed={isActive}
                className="meta cursor-pointer border px-3 py-2 transition-colors"
                style={{
                  borderColor: isActive ? '#C9AD82' : '#2B303B',
                  background: isActive ? '#1A1D24' : '#111318',
                  color: isActive ? '#F3EFE6' : '#A5A8B0',
                }}
              >
                {v === 'detail' ? 'Detail' : v === 'back' ? 'Back' : 'Front'}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
