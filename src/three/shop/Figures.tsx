import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { fabricOf } from '../../lib/fabrics'
import figures from '../../lib/figures.json' with { type: 'json' }
import plan from '../../lib/shop-plan.json' with { type: 'json' }
import { still } from '../../lib/still'
import { createFabricMaterial, setFabric } from '../fabricMaterial'
import { Worn, type Outfit } from './Garments'
import { setProbe, tracedLight, type Probe } from './light'
import type { ShopRoom } from './room'

export const FIGURES = [
  { ...figures.a, size: 1 },
  { ...figures.b, size: 3 },
  { ...figures.c, size: 2 },
  { ...figures.d, size: 4 },
]

const STAND = plan.fitting.step + 0.012 // on a steel plate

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
  probe: Probe
  room: ShopRoom
  /** how far the visitor has turned each figure */
  turn: RefObject<number[]>
  onPick: (e: ThreeEvent<MouseEvent>) => void
}) {
  const me = FIGURES[index]
  const wearer = useMemo(() => ({ size: me.size, hip: me.hip[0] / me.scale[0] }), [me])
  const body = useRef<THREE.Group>(null)
  const mats = useMemo(() => {
    const trousers = tracedLight(createFabricMaterial({ side: THREE.DoubleSide }), true)
    setFabric(trousers, fabricOf('field-study'), index % 2 ? '#34363a' : '#4a443b')
    trousers.userData.weave.uDensity.value *= 6
    // a shop mannequin: matt lacquer over plaster
    const body = tracedLight(new THREE.MeshStandardMaterial({ color: '#d9d3c9', roughness: 0.62 }), true)
    for (const m of [trousers, body]) setProbe(m, probe)
    return { trousers, body }
  }, [index, probe])
  useEffect(
    () => () => {
      mats.trousers.dispose()
      mats.body.dispose()
    },
    [mats],
  )

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    if (body.current)
      body.current.rotation.y = still()
        ? turn.current[index]
        : THREE.MathUtils.damp(body.current.rotation.y, turn.current[index], 6, dt)
  })

  return (
    <group position={[plan.fitting.x[index], STAND, plan.fitting.z]} onClick={onPick}>
      <group ref={body}>
        <mesh geometry={room.figures[index].body} material={mats.body} />
        <mesh geometry={room.figures[index].trousers} material={mats.trousers} />
        <group position={[0, me.y, 0]} scale={me.scale as [number, number, number]}>
          <Worn outfit={outfit} wearer={wearer} figure={index} probe={probe} room={room} />
        </group>
      </group>
    </group>
  )
}
