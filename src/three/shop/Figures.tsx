import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { fabricOf } from '../../lib/fabrics'
import figures from '../../lib/figures.json' with { type: 'json' }
import plan from '../../lib/shop-plan.json' with { type: 'json' }
import { still } from '../air'
import { createFabricMaterial, setFabric } from '../fabricMaterial'
import { Garment, type Outfit } from './Garments'
import type { ShopRoom } from './room'

export const FIGURES = [
  { ...figures.a, skin: '#d9a886', size: 1 },
  { ...figures.b, skin: '#7a4c33', size: 3 },
  { ...figures.c, skin: '#b87f5c', size: 2 },
  { ...figures.d, skin: '#54341f', size: 4 },
]

/** Soft contact shade: the baked light does not know the figures are there. */
const shade = (() => {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64)
  g.addColorStop(0, 'rgba(34,22,14,.62)')
  g.addColorStop(0.45, 'rgba(34,22,14,.3)')
  g.addColorStop(1, 'rgba(34,22,14,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(canvas)
})()

const DRESSING = 1.15 // seconds to pull a shirt on

export function Figure({
  index,
  outfit,
  probe,
  room,
  turn,
  onPick,
}: {
  index: number
  outfit: Outfit
  probe: THREE.Texture
  room: ShopRoom
  /** how far the visitor has turned each figure */
  turn: RefObject<number[]>
  onPick: (e: ThreeEvent<MouseEvent>) => void
}) {
  const me = FIGURES[index]
  const wearer = useMemo(() => ({ size: me.size, hip: me.hip[0] / me.scale[0] }), [me])
  const body = useRef<THREE.Group>(null)
  const [worn, setWorn] = useState(outfit)
  const [off, setOff] = useState<Outfit | null>(null)
  const pulled = useRef(1)

  // the new shirt comes down from the shoulders while the old one is still underneath
  const clips = useMemo(
    () => ({ on: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), off: new THREE.Plane(new THREE.Vector3(0, -1, 0), 0) }),
    [],
  )
  useEffect(() => {
    if (outfit === worn) return
    const sameShirt = outfit.slug === worn.slug && outfit.size === worn.size && outfit.colour === worn.colour
    if (!sameShirt && !still()) {
      setOff(worn)
      pulled.current = 0
    }
    setWorn(outfit)
  }, [outfit, worn])

  const mats = useMemo(() => {
    const trousers = createFabricMaterial({ side: THREE.DoubleSide, envMap: probe })
    setFabric(trousers, fabricOf('field-study'), index % 2 ? '#2b2c2e' : '#3a3630')
    const skin = new THREE.MeshPhysicalMaterial({
      color: me.skin,
      roughness: 0.58,
      sheen: 0.25,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color('#ff9d7a'),
      envMap: probe,
    })
    return { trousers, skin }
  }, [index, me, probe])
  useEffect(
    () => () => {
      mats.trousers.dispose()
      mats.skin.dispose()
    },
    [mats],
  )

  const top = plan.fitting.step + me.height
  const hem = plan.fitting.step + me.y - 0.12
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    if (pulled.current < 1) {
      pulled.current = Math.min(1, pulled.current + dt / DRESSING)
      if (pulled.current === 1) setOff(null)
    }
    const u = pulled.current
    const line = top + (hem - top) * (u * u * (3 - 2 * u))
    clips.on.constant = -line
    clips.off.constant = line
    if (body.current)
      body.current.rotation.y = still()
        ? turn.current[index]
        : THREE.MathUtils.damp(body.current.rotation.y, turn.current[index], 6, dt)
  })

  return (
    <group position={[plan.fitting.x[index], plan.fitting.step, plan.fitting.z]} onClick={onPick}>
      <mesh position={[0.05, 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.95, 0.66]} />
        <meshBasicMaterial map={shade} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <group ref={body}>
        <mesh geometry={room.figures[index].skin} material={mats.skin} />
        <mesh geometry={room.figures[index].trousers} material={mats.trousers} />
        <group position={[0, me.y, 0]} scale={me.scale as [number, number, number]}>
          <Garment outfit={worn} wearer={wearer} probe={probe} clip={off ? clips.on : undefined} />
          {off && <Garment outfit={off} wearer={wearer} probe={probe} clip={clips.off} />}
        </group>
      </group>
    </group>
  )
}
