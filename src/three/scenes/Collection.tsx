import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { Shirt } from '../Shirt'
import { PRODUCTS } from '../../lib/products'
import { stageStore, useStage, view } from '../../lib/scenes'
import { smooth } from '../../lib/glyphs'
import { Floor } from './Garment'
import { useNarrowView } from '../useNarrowView'

/**
 * Scene 11 — the collection reveal.
 *
 * Storyboard, driven by scroll progress through the scene:
 *   0.00–0.32  one shirt rises into the frame while the camera holds close
 *   0.20–0.70  the camera pulls back and the rest of the catalogue travels in
 *              from the wings on their own paths, one after another
 *   0.70–1.00  the six settle into a balanced composition: hero forward,
 *              two either side, one wider and further back. The catalogue
 *              has six garments, so all six arrive.
 *
 * Hover only works once a garment has landed, so the arrival choreography is
 * never interrupted by the pointer.
 */
const HERO = 3

const BASE: { pos: [number, number, number]; rot: number }[] = [
  { pos: [-3.05, -0.78, -1.55], rot: 0.52 },
  { pos: [-2.05, -0.84, -0.6], rot: 0.26 },
  { pos: [-1.02, -0.78, 0.12], rot: 0.12 },
  { pos: [0, -0.66, 0.55], rot: 0 },
  { pos: [1.35, -0.84, -0.4], rot: -0.18 },
  { pos: [2.75, -0.78, -1.3], rot: -0.44 },
]

const ARRIVE: { from: [number, number, number]; rot: number; start: number }[] = [
  { from: [-6.8, 2.5, -5.8], rot: 1.18, start: 0.08 },
  { from: [-4.8, -2.5, -3.2], rot: 0.88, start: 0.14 },
  { from: [-1.0, -2.9, -2.2], rot: 0.4, start: 0.2 },
  { from: [0, 0.02, 0.68], rot: 0.04, start: 0 },
  { from: [4.8, -2.5, -2.4], rot: -0.85, start: 0.26 },
  { from: [6.8, 2.5, -5.8], rot: -1.18, start: 0.33 },
]

export function CollectionScene() {
  const narrow = useNarrowView()
  const hover = useStage((s) => s.hover)
  const refs = useRef<(THREE.Group | null)[]>([])

  const picks = useMemo(() => PRODUCTS.slice(0, 6), [])

  // A phone cannot hold six garments at full spacing, so the row closes up
  // and the garments shrink a little instead of leaving the frame.
  const spread = narrow ? 0.44 : 1
  const shrink = narrow ? 0.78 : 1

  useFrame((state) => {
    const t = state.clock.elapsedTime
    const l = view.local

    refs.current.forEach((g, i) => {
      if (!g) return
      const shot = ARRIVE[i]
      const enter = smooth(shot.start, shot.start + (i === HERO ? 0.2 : 0.28), l)
      const e = 1 - Math.pow(1 - enter, 3)
      const landed = enter > 0.86
      const isHover = landed && hover === picks[i].slug
      const float = Math.sin(t * 0.42 + i * 1.4) * 0.028

      g.position.x = THREE.MathUtils.lerp(shot.from[0] * spread, BASE[i].pos[0] * spread, e)
      g.position.y = THREE.MathUtils.lerp(shot.from[1], BASE[i].pos[1], e) + float
      g.position.z = THREE.MathUtils.lerp(shot.from[2], BASE[i].pos[2], e) + (isHover ? 0.95 : 0)
      g.rotation.y = THREE.MathUtils.lerp(shot.rot, BASE[i].rot, e) + (isHover ? 0.14 : 0)
      g.rotation.z = THREE.MathUtils.lerp(shot.rot * 0.25, 0, e)

      const rest = (i === HERO ? 0.98 : 0.9) * shrink
      g.scale.setScalar((0.9 + 0.1 * e) * rest + (isHover ? 0.05 : 0))
    })
  })

  return (
    <group>
      <ambientLight intensity={0.4} />
      <directionalLight position={[1.5, 3.4, 6]} intensity={2.3} color="#f2efe8" />
      <directionalLight position={[-3.2, 1.2, 4]} intensity={0.8} color="#d5cabb" />
      <spotLight position={[-4, 4, 3]} angle={0.7} penumbra={1} intensity={36} color="#d5cabb" distance={18} />
      <spotLight position={[4.5, 3, 2.5]} angle={0.7} penumbra={1} intensity={28} color="#ffffff" distance={18} />

      {picks.map((p, i) => (
        <group
          key={p.slug}
          ref={(el) => {
            refs.current[i] = el
          }}
          position={ARRIVE[i].from}
          onPointerOver={(e) => {
            e.stopPropagation()
            if (view.local < ARRIVE[i].start + 0.3) return
            stageStore.set({ hover: p.slug })
            document.body.style.cursor = 'pointer'
          }}
          onPointerOut={(e) => {
            e.stopPropagation()
            if (stageStore.get().hover === p.slug) stageStore.set({ hover: null })
            document.body.style.cursor = ''
          }}
        >
          <Shirt
            colour={p.colours[[0, 1, 0, 1, 2, 1][i] % p.colours.length].hex}
            silhouette={p.silhouette}
            sway={i === HERO ? 0.35 : 0.5}
            scale={1.02}
            mark={i % 2 === 0}
            highlight={hover === p.slug ? 1 : 0}
          />
        </group>
      ))}
    </group>
  )
}

/** Scene 12 — your choice: the garment turns with the pointer, colour is yours. */
export function ChoiceScene() {
  const narrow = useNarrowView()
  const selected = useStage((s) => s.selected)
  const colourIndex = useStage((s) => s.color)
  const group = useRef<THREE.Group>(null)
  const { pointer } = useThree()
  const product = useMemo(
    () => PRODUCTS.find((p) => p.slug === selected) ?? PRODUCTS[0],
    [selected],
  )
  const colour = product.colours[colourIndex % product.colours.length]

  useEffect(() => {
    return () => {
      document.body.style.cursor = ''
    }
  }, [])

  useFrame((state, delta) => {
    if (!group.current) return
    const target = pointer.x * 0.55
    group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, target, 3.2, delta)
    group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, -pointer.y * 0.1, 3, delta)
    group.current.position.y = -0.5 + Math.sin(state.clock.elapsedTime * 0.5) * 0.015
  })

  return (
    <group scale={narrow ? 0.78 : 1}>
      <ambientLight intensity={0.5} />
      <directionalLight position={[2, 3.4, 4]} intensity={2.6} color="#f2efe8" castShadow={false} />
      <directionalLight position={[-4, 1, 2]} intensity={1.2} color="#d5cabb" />

      <group
        ref={group}
        position={[0, -0.5, 0]}
        onPointerOver={() => {
          document.body.style.cursor = 'grab'
        }}
        onPointerOut={() => {
          document.body.style.cursor = ''
        }}
      >
        <Shirt colour={colour.hex} silhouette={product.silhouette} sway={0.2} scale={1.02} />
      </group>

      <Floor y={-1.35} colour="#454139" />
    </group>
  )
}
