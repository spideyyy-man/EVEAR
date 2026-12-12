import { Component, Suspense, useEffect, useMemo, type ReactNode } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { CameraRig } from './CameraRig'
import { StudioEnv } from './StudioEnv'
import { Birth } from './scenes/Birth'
import { LetterArch } from './scenes/LetterArch'
import { Meaning } from './scenes/Meaning'
import { ThreadScene } from './scenes/ThreadScene'
import { FabricScene } from './scenes/FabricScene'
import {
  DetailScene,
  ExpressionScene,
  HumanScene,
  PerspectivesScene,
  ShapeScene,
} from './scenes/Garment'
import { ChoiceScene, CollectionScene } from './scenes/Collection'
import { Doorway } from './scenes/Doorway'
import { Showroom } from './scenes/Showroom'
import { Memory } from './scenes/Memory'
import { useSceneIndex, view } from '../lib/scenes'

const SCENE_COMPONENTS = [
  Birth,
  LetterArch,
  Meaning,
  ThreadScene,
  FabricScene,
  ShapeScene,
  DetailScene,
  HumanScene,
  ExpressionScene,
  PerspectivesScene,
  CollectionScene,
  ChoiceScene,
  Doorway,
  Showroom,
  Memory,
]

/**
 * One base surface per chapter, straight from the art direction:
 * chalk for editorial shots, porcelain for the studio, oat for the weave and
 * the ending, and one deliberate ink room for the manifesto.
 */
const BASE = [
  '#f2efe8', // 01 opening
  '#e8e3d9', // 02 logo
  '#f2efe8', // 03 meaning
  '#d5cabb', // 04 weaving
  '#f2efe8', // 05 fabric
  '#e8e3d9', // 06 shirt formation
  '#f2efe8', // 07 detail
  '#f2efe8', // 08 body
  '#282722', // 09 manifesto (intentional dark room)
  '#e8e3d9', // 10 perspectives
  '#e8e3d9', // 11 collection
  '#f2efe8', // 12 your choice
  '#d5cabb', // 13 threshold
  '#e8e3d9', // 14 showroom
  '#d5cabb', // 15 memory
]

const smoothstep = (t: number) => t * t * (3 - 2 * t)

/**
 * One atmosphere. The background crosses to the next room during the tail of
 * each shot, on the same clock as the camera, so no frame cuts to a new colour.
 */
function Atmosphere() {
  const scene = useThree((s) => s.scene)
  const current = useMemo(() => new THREE.Color(BASE[0]), [])
  const next = useMemo(() => new THREE.Color(BASE[1]), [])
  const fog = useMemo(() => new THREE.Fog(BASE[0], 16, 52), [])

  useEffect(() => {
    scene.background = current
    scene.fog = fog
    return () => {
      scene.background = null
      scene.fog = null
    }
  }, [scene, current, fog])

  useFrame(() => {
    const i = Math.min(view.index, BASE.length - 1)
    const j = Math.min(i + 1, BASE.length - 1)
    const TAIL = 0.34
    const raw = THREE.MathUtils.clamp((view.local - (1 - TAIL)) / TAIL, 0, 1)
    const k = smoothstep(raw)
    current.set(BASE[i]).lerp(next.set(BASE[j]), k)
    fog.color.copy(current)
    // A light room gets a long lens, an ink room closes in.
    const dark = i === 8 || (i === 7 && raw > 0.5)
    fog.near = dark ? 10 : 16
    fog.far = dark ? 34 : 54
  })

  return null
}

function SceneRouter() {
  const index = useSceneIndex()
  const Active = SCENE_COMPONENTS[Math.min(index, SCENE_COMPONENTS.length - 1)]
  return <Active key={index} />
}

function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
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
            below still work — every garment, colour, size and the cart are
            fully usable without 3D.
          </p>
        </div>
      )
    }
    return this.props.children
  }
}

export function Stage({ active = true }: { active?: boolean }) {
  // A heavy scene at 2x pixel density on a 4K screen is the quickest way to
  // lose the frame rate. The cloth still reads well at these caps.
  const dpr = useMemo<[number, number]>(() => {
    const isSmall = window.innerWidth < 820
    const cap = isSmall ? 1.15 : 1.6
    return [1, Math.min(window.devicePixelRatio || 1, cap)]
  }, [])

  if (!webglAvailable()) {
    return (
      <div className="stage-fallback" role="note">
        <p className="display">The story needs WebGL.</p>
        <p>
          Your browser cannot show the 3D scenes. The collection and the store
          below still work — every garment, colour, size and the cart are
          fully usable without 3D.
        </p>
      </div>
    )
  }

  return (
    <StageBoundary>
      <Canvas
        dpr={dpr}
        shadows
        frameloop={active ? 'always' : 'never'}
        camera={{ position: [0, 0, 6.4], fov: 36, near: 0.05, far: 80 }}
        performance={{ min: 0.7 }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          alpha: false,
          stencil: false,
        }}
        onCreated={({ gl }) => {
          // Restrained exposure: white cloth keeps its folds, and nothing in
          // the frame clips to a flat white.
          gl.toneMapping = THREE.ACESFilmicToneMapping
          gl.toneMappingExposure = 1.0
        }}
      >
        <Suspense fallback={null}>
          <Atmosphere />
          <StudioEnv intensity={0.8} />
          <CameraRig />
          <SceneRouter />
        </Suspense>
      </Canvas>
    </StageBoundary>
  )
}
