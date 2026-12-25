import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { FABRICS } from '../lib/fabrics'
import { getWeave } from '../lib/weave'
import { air } from './air'
import { CameraRig } from './CameraRig'
import { StudioEnv } from './StudioEnv'
import { TunnelArch } from './TunnelArch'
import { Birth } from './scenes/Birth'
import { LetterArch } from './scenes/LetterArch'
import { ThreadScene } from './scenes/ThreadScene'
import { FabricScene } from './scenes/FabricScene'
import { PresentationScene, ShapeScene } from './scenes/Garment'
import { CollectionScene } from './scenes/Collection'
import { Doorway } from './scenes/Doorway'
import { Showroom } from './scenes/Showroom'
import { Memory } from './scenes/Memory'
import {
  CINEMATIC_COUNT,
  SCENES,
  SCENE_BG,
  clamp01,
  easeCamera,
  useMemoryReady,
  useSceneIndex,
  view,
} from '../lib/scenes'

const SCENE_COMPONENTS = [
  Birth, // 00 opening
  LetterArch, // 01 logo
  ThreadScene, // 02 weaving
  FabricScene, // 03 fabric
  ShapeScene, // 04 formation
  PresentationScene, // 05 presentation
  CollectionScene, // 06 collection
  Doorway, // 07 entrance
  Showroom, // 08 showroom
  Memory, // 09 ending
]

/** Carries the scene colour, fog and a tinted sky light smoothly from one scene to the next. */
function Atmosphere() {
  const scene = useThree((s) => s.scene)
  const sky = useRef<THREE.HemisphereLight>(null)
  const next = useMemo(() => new THREE.Color(), [])
  const fog = useMemo(() => new THREE.Fog(SCENE_BG[0], 7, 36), [])

  useEffect(() => {
    scene.background = air
    scene.fog = fog
    return () => {
      scene.background = null
      scene.fog = null
    }
  }, [scene, fog])

  useFrame(() => {
    const progress = THREE.MathUtils.clamp(view.progress, 0, CINEMATIC_COUNT)
    const i = Math.min(Math.floor(progress), SCENE_BG.length - 1)
    const j = Math.min(i + 1, SCENE_BG.length - 1)

    air.set(SCENE_BG[i]).lerp(next.set(SCENE_BG[j]), THREE.MathUtils.smoothstep(progress - i, 0.72, 1))
    fog.color.copy(air)

    // the room's colour bounces softly onto everything in it
    if (sky.current) {
      sky.current.color
        .copy(air)
        .multiplyScalar(1 / Math.max(air.r, air.g, air.b))
        .lerp(next.set('#ffffff'), 0.45)
    }

    // Dynamic depth fog: tight atmospheric falloff in tunnel (7..36), opening out to gallery (16..56)
    const galleryBlend = easeCamera(clamp01((progress - 1.55) / 4.5))
    fog.near = THREE.MathUtils.lerp(7, 16, galleryBlend)
    fog.far = THREE.MathUtils.lerp(36, 56, galleryBlend)
  })

  return <hemisphereLight ref={sky} args={['#ffffff', '#2a2320', 0.3]} />
}

/** Lowers the pixel ratio when frames run long. It never climbs back, so it cannot flicker. */
function AdaptiveDpr({ dpr, onSlow }: { dpr: number; onSlow: (dpr: number) => void }) {
  const run = useRef({ time: 0, frames: 0 })
  useFrame((_, delta) => {
    // a hidden tab or a scene mounting is not a slow device
    if (delta > 1) return
    const r = run.current
    r.time += delta
    if (++r.frames < 60) return
    if (r.time / r.frames > 1 / 40 && dpr > 0.75) onSlow(Math.max(0.75, dpr * 0.8))
    r.time = r.frames = 0
  })
  return null
}

function SceneSlot({ index, Comp }: { index: number; Comp: React.ComponentType }) {
  const group = useRef<THREE.Group>(null)

  useFrame(() => {
    if (!group.current || index < 6) return
    if (index === 6) {
      // PresentationScene stays visible up to 6.02; hand off at 6.02 without double lighting
      group.current.visible = view.progress >= 6.02 && view.progress < 7.0
      return
    }
    if (index === 8) {
      // Showroom hands off cleanly to Memory at 8.98
      group.current.visible = view.progress >= 8.0 && view.progress < 8.98
      return
    }
    if (index === 9) {
      group.current.visible = view.progress >= 8.98
      return
    }
    const active = Math.min(Math.floor(view.progress), CINEMATIC_COUNT - 1)
    group.current.visible = active === index
  })

  if (index < 6) {
    // Scenes 01..06 manage overlapping handoff visibility directly in useFrame
    return <Comp />
  }

  return (
    <group ref={group} visible={false}>
      <Comp />
    </group>
  )
}

function SceneRouter() {
  const activeIndex = useSceneIndex()
  const memoryReady = useMemoryReady()
  return (
    <>
      {SCENE_COMPONENTS.map((Comp, i) => {
        if (i === 9) {
          if (!memoryReady) return null
          return <SceneSlot key={SCENES[i].id} index={i} Comp={Comp} />
        }
        if (Math.abs(i - activeIndex) > 1) return null
        return <SceneSlot key={SCENES[i].id} index={i} Comp={Comp} />
      })}
    </>
  )
}

let webgl: boolean | null = null

function webglAvailable(): boolean {
  if (webgl !== null) return webgl
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    webgl = !!gl
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    webgl = false
  }
  return webgl
}

class StageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (this.state.failed) {
      return (
        <div className="stage-fallback" role="note">
          <p className="display">The story needs WebGL.</p>
          <p>
            Your browser cannot show the 3D scenes. The collection and the store
            below still work: every garment, colour, size and the cart are
            fully usable without 3D.
          </p>
        </div>
      )
    }
    return this.props.children
  }
}

export function Stage({ active = true }: { active?: boolean }) {
  const [dpr, setDpr] = useState(() => Math.min(Math.max(window.devicePixelRatio || 1, 1), 1.5))

  // paint one weave at a time while the visitor is still in the tunnel, so no garment scene stalls
  useEffect(() => {
    if (!webglAvailable()) return
    const kinds = Object.values(FABRICS).map((f) => f.weave)
    let timer = window.setTimeout(function warm() {
      const kind = kinds.shift()
      if (!kind) return
      getWeave(kind)
      timer = window.setTimeout(warm, 250)
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [])

  if (!webglAvailable()) {
    return (
      <div className="stage-fallback" role="note">
        <p className="display">The story needs WebGL.</p>
        <p>
          Your browser cannot show the 3D scenes. The collection and the store
          below still work: every garment, colour, size and the cart are
          fully usable without 3D.
        </p>
      </div>
    )
  }

  return (
    <StageBoundary>
      <Canvas
        dpr={dpr}
        shadows="soft"
        frameloop={active ? 'always' : 'never'}
        camera={{ position: [0, -0.14, 7.2], fov: 54, near: 0.05, far: 95 }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          alpha: false,
          stencil: false,
        }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.NeutralToneMapping // keeps product hues true; ACES greys them
          gl.toneMappingExposure = 1.25
        }}
      >
        <Suspense fallback={null}>
          <Atmosphere />
          <AdaptiveDpr dpr={dpr} onSlow={setDpr} />
          <StudioEnv intensity={0.95} />
          <CameraRig />
          <TunnelArch />
          <SceneRouter />
        </Suspense>
      </Canvas>
    </StageBoundary>
  )
}
