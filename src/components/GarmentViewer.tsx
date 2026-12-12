import { Component, useEffect, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame } from '@react-three/fiber'
import { Shirt } from '../three/Shirt'
import { StudioEnv } from '../three/StudioEnv'
import type { Silhouette } from '../lib/products'

type Inspect = 'front' | 'back' | 'detail'
type Rot = { y: number; target: number }

function ViewerShirt({
  colour,
  silhouette,
  rot,
  scale = 1.05,
}: {
  colour: string
  silhouette?: Silhouette
  rot: React.RefObject<Rot>
  scale?: number
}) {
  const group = useRef<THREE.Group>(null)
  useFrame((state, delta) => {
    if (!group.current || !rot.current) return
    rot.current.y = THREE.MathUtils.damp(rot.current.y, rot.current.target, 4.5, delta)
    const idle = Math.sin(state.clock.elapsedTime * 0.18) * 0.035
    group.current.rotation.y = rot.current.y + idle
    group.current.position.y = -0.6 + Math.sin(state.clock.elapsedTime * 0.5) * 0.01
  })
  return (
    <group ref={group} position={[0, -0.6, 0]}>
      <Shirt colour={colour} silhouette={silhouette} sway={0.15} scale={scale} />
    </group>
  )
}

/** Camera that moves between the whole garment and a close look at the collar. */
function ViewerCamera({ inspect }: { inspect: Inspect }) {
  const look = useRef(new THREE.Vector3(0, 0, 0))
  const goal = inspect === 'detail' ? { z: 2.0, y: 0.75, look: 0.62 } : { z: 4.45, y: 0.12, look: 0 }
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
          <p className="label text-ink/60">3D view not available in this browser</p>
        </div>
      )
    }
    return this.props.children
  }
}

export function GarmentViewer({
  colour,
  silhouette,
  className = '',
  background = '#e8e3d9',
  scale = 1.05,
  controls = true,
  active = true,
}: {
  colour: string
  silhouette?: Silhouette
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
  const [inspect, setInspect] = useState<Inspect>('front')
  const [grabbing, setGrabbing] = useState(false)

  useEffect(() => {
    rot.current.target = inspect === 'back' ? Math.PI : inspect === 'detail' ? -0.45 : 0
  }, [inspect])

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <ViewerBoundary background={background}>
      <div
        className="relative h-full w-full touch-pan-y select-none"
        style={{ cursor: grabbing ? 'grabbing' : 'grab' }}
        onPointerDown={(e) => {
          drag.current.active = true
          drag.current.x = e.clientX
          setGrabbing(true)
          ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (!drag.current.active) return
          const dx = e.clientX - drag.current.x
          drag.current.x = e.clientX
          rot.current.target = THREE.MathUtils.clamp(rot.current.target + dx * 0.01, -3.8, 3.8)
          if (inspect === 'back') setInspect('front')
        }}
        onPointerUp={() => {
          drag.current.active = false
          setGrabbing(false)
        }}
        onPointerLeave={() => {
          drag.current.active = false
          setGrabbing(false)
        }}
        role="img"
        aria-label="Rotatable 3D view of the garment. Drag sideways to turn it."
      >
        <Canvas
          dpr={[1, 1.75]}
          // The product view must always have a painted frame: a paused loop
          // left the canvas blank when the shop was reached by a fast scroll.
          frameloop={active ? 'always' : 'never'}
          camera={{ position: [0, 0.12, 4.45], fov: 34 }}
          gl={{ antialias: true, alpha: false }}
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.ACESFilmicToneMapping
            gl.toneMappingExposure = 1.08
          }}
        >
          <color attach="background" args={[background]} />
          <StudioEnv intensity={1.05} />
          <ambientLight intensity={0.55} />
          <directionalLight position={[2.4, 3.6, 4]} intensity={2.4} color="#f2efe8" />
          <directionalLight position={[-4, 1.2, 2.4]} intensity={0.9} color="#e8e3d9" />
          <pointLight position={[0, -1.4, 2]} intensity={3} color="#f2efe8" />
          <ViewerShirt colour={colour} silhouette={silhouette} rot={rot} scale={scale} />
          <ViewerCamera inspect={inspect} />
        </Canvas>
        <span className="label pointer-events-none absolute bottom-14 left-3 text-ink/70 sm:bottom-3">Drag to rotate</span>
      </div>
      </ViewerBoundary>

      {controls && (
        <div className="absolute bottom-3 right-3 flex gap-1" role="group" aria-label="View">
          {(['front', 'back', 'detail'] as const).map((v) => (
            <button
              key={v}
              onClick={() => setInspect(v)}
              aria-pressed={inspect === v}
              className="label border px-2.5 py-1.5 backdrop-blur-[2px] transition-colors"
              style={{
                borderColor: inspect === v ? 'rgba(184,120,96,0.9)' : 'rgba(41,37,31,0.22)',
                background: inspect === v ? 'rgba(245,240,231,0.92)' : 'rgba(245,240,231,0.6)',
                color: '#282722',
              }}
            >
              {v === 'detail' ? 'Detail' : v === 'back' ? 'Back' : 'Front'}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
