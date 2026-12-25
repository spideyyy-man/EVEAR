import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import plan from '../../lib/shop-plan.json' with { type: 'json' }
import { canStand, nearest, type Spot } from '../../lib/walk'
import { Figure, FIGURES } from './Figures'
import { Display, type Outfit } from './Garments'
import { EYE_OF_ROOM, setProbe, type Probe } from './light'
import { beside, type ShopRoom } from './room'
import { Walker, type Goal, type Head } from './Walker'

type Probes = { places: Probe[]; fitting: Probe }

/** The shop photographs itself: once from the middle for its own reflections, and once where each garment is. */
function useProbes(room: ShopRoom) {
  const gl = useThree((s) => s.gl)
  const [probes, setProbes] = useState<Probes | null>(null)
  useEffect(() => {
    let targets: THREE.WebGLRenderTarget[] = []
    const shoot = () => {
      const scene = new THREE.Scene()
      const home = room.scene.parent
      scene.add(room.scene)
      const pmrem = new THREE.PMREMGenerator(gl)
      targets.forEach((t) => t.dispose())
      targets = []
      const from = (position: THREE.Vector3, size: number): Probe => {
        const t = pmrem.fromScene(scene, 0, 0.1, 60, { position, size })
        targets.push(t)
        return { map: t.texture, at: position }
      }
      const main = from(EYE_OF_ROOM, 512)
      const places = plan.places.map((p) => {
        const [x, z] = beside(p, 0, 0.75)
        return from(new THREE.Vector3(x, 1.4, z), 128)
      })
      const fitting = from(new THREE.Vector3(plan.fitting.stand[0], 1.4, plan.fitting.z + 0.9), 128)
      pmrem.dispose()
      home?.add(room.scene)
      for (const m of room.glossy) setProbe(m, main)
      setProbes({ places, fitting })
    }
    shoot()
    const canvas = gl.domElement
    canvas.addEventListener('webglcontextrestored', shoot)
    return () => {
      canvas.removeEventListener('webglcontextrestored', shoot)
      for (const m of room.glossy) m.envMap = null
      targets.forEach((t) => t.dispose())
    }
  }, [gl, room])
  return probes
}

function Mirror() {
  const mirror = useMemo(() => {
    const { x } = plan.fitting
    const wide = x[3] - x[0] + 1.05
    const m = new Reflector(new THREE.PlaneGeometry(wide, 2.36), {
      textureWidth: 896,
      textureHeight: Math.round((896 * 2.36) / wide),
      color: 0xb9bab6,
      multisample: 2,
    })
    m.position.set((x[0] + x[3]) / 2, 1.45, -plan.room.z + 0.045)
    return m
  }, [])
  useEffect(
    () => () => {
      mirror.geometry.dispose()
      mirror.dispose()
    },
    [mirror],
  )
  return <primitive object={mirror} />
}

export type Target = { kind: 'place'; index: number } | { kind: 'figure'; index: number } | { kind: 'counter' } | { kind: 'floor'; to: Spot }

export function ShopScene({
  room,
  goal,
  head,
  position,
  turn,
  outfits,
  shown,
  onPick,
  onArrive,
}: {
  room: ShopRoom
  goal: Goal
  head: RefObject<Head>
  position: RefObject<Spot>
  turn: RefObject<number[]>
  outfits: Outfit[]
  /** the piece each display holds up */
  shown: Outfit[]
  onPick: (t: Target) => void
  onArrive: () => void
}) {
  const probes = useProbes(room)
  const ring = useRef<THREE.Mesh>(null)
  const gl = useThree((s) => s.gl)

  // a drag is a look around, not a choice
  const pick = (t: Target) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (e.delta <= 6) onPick(t)
  }
  const hand = (on: boolean) => () => {
    gl.domElement.style.cursor = on ? 'pointer' : ''
  }

  const pointed = useRef<Spot | null>(null)
  useFrame(() => {
    const r = ring.current
    if (!r) return
    const p = pointed.current
    r.visible = p !== null && canStand(p)
    if (p) r.position.set(p.x, 0.004, p.z)
  })

  return (
    <>
      <primitive object={room.scene} />
      <mesh
        geometry={room.floor.geometry}
        visible={false}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse') pointed.current = { x: e.point.x, z: e.point.z }
        }}
        onPointerOut={() => (pointed.current = null)}
        onClick={(e) => {
          if (e.delta <= 6) onPick({ kind: 'floor', to: nearest({ x: e.point.x, z: e.point.z }) })
        }}
      />
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.17, 0.185, 48]} />
        <meshBasicMaterial color="#fff6e6" transparent opacity={0.8} depthWrite={false} />
      </mesh>

      {probes && (
        <>
          {plan.places.map((place, i) => {
            const rail = place.kind === 'rail'
            const [x, z] = beside(place, 0, 0.1)
            const side = Math.abs(place.face) === 90
            return (
              <group key={place.slug}>
                <Display place={place} outfit={shown[i]} probe={probes.places[i]} room={room} visitor={position} />
                <mesh
                  position={[x, 1.3, z]}
                  visible={false}
                  onClick={pick({ kind: 'place', index: i })}
                  onPointerOver={hand(true)}
                  onPointerOut={hand(false)}
                >
                  <boxGeometry args={rail ? (side ? [0.9, 1.5, 2.4] : [2.4, 1.5, 0.9]) : [0.9, 1.3, 0.6]} />
                </mesh>
              </group>
            )
          })}
          {FIGURES.map((_, i) => (
            <group key={i} onPointerOver={hand(true)} onPointerOut={hand(false)}>
              <Figure
                index={i}
                outfit={outfits[i]}
                probe={probes.fitting}
                room={room}
                turn={turn}
                onPick={pick({ kind: 'figure', index: i })}
              />
            </group>
          ))}
          <mesh
            position={[plan.counter.at[0], 0.6, plan.counter.at[1]]}
            visible={false}
            onClick={pick({ kind: 'counter' })}
            onPointerOver={hand(true)}
            onPointerOut={hand(false)}
          >
            <boxGeometry args={[2.2, 1.2, 0.8]} />
          </mesh>
        </>
      )}
      <Mirror />
      <Walker goal={goal} head={head} position={position} onArrive={onArrive} />
    </>
  )
}
