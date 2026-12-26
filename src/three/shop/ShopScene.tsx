import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import plan from '../../lib/shop-plan.json' with { type: 'json' }
import { canStand, nearest, type Spot } from '../../lib/walk'
import { Figure, FIGURES } from './Figures'
import { Shown, type Outfit } from './Garments'
import type { Probe } from './light'
import { Photographs } from './photographs'
import { PIECES, type Place, type ShopRoom } from './room'
import { Walker, type Goal, type Head } from './Walker'

type Probes = { places: Probe[]; fitting: Probe }

/** The room as photographed, and small pictures of it from each display for the cloth to reflect. */
function usePhotographs(room: ShopRoom) {
  const gl = useThree((s) => s.gl)
  const [made, setMade] = useState<{ photos: Photographs; probes: Probes } | null>(null)
  useEffect(() => {
    let photos: Photographs
    let targets: THREE.WebGLRenderTarget[] = []
    let gone = false
    const develop = async () => {
      photos?.dispose()
      targets.forEach((t) => t.dispose())
      targets = []
      const mine = (photos = new Photographs(gl, room.shell))
      await Promise.all([mine.add(0, true), mine.add(1, true)])
      if (gone || mine !== photos) return
      const wear = (o: THREE.Object3D) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = mine.material
      }
      room.shell.traverse(wear)
      const scene = new THREE.Scene()
      const home = room.shell.parent
      scene.add(room.shell)
      const pmrem = new THREE.PMREMGenerator(gl)
      const from = (x: number, z: number): Probe => {
        const at = new THREE.Vector3(x, 1.4, z)
        mine.update(at, null, 0)
        const t = pmrem.fromScene(scene, 0, 0.1, 60, { position: at, size: 128 })
        targets.push(t)
        return { map: t.texture, at }
      }
      const places = plan.places.map((p) => from(...beside(p, 0.95)))
      const fitting = from(plan.fitting.stand[0], plan.fitting.z + 0.9)
      pmrem.dispose()
      home?.add(room.shell)
      setMade({ photos: mine, probes: { places, fitting } })
    }
    const again = () => void develop().catch((e) => console.error(e))
    again()
    const canvas = gl.domElement
    canvas.addEventListener('webglcontextrestored', again)
    return () => {
      gone = true
      canvas.removeEventListener('webglcontextrestored', again)
      photos.dispose()
      targets.forEach((t) => t.dispose())
    }
  }, [gl, room])
  return made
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

export type Target = { kind: 'piece'; index: number } | { kind: 'figure'; index: number } | { kind: 'counter' } | { kind: 'floor'; to: Spot }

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
  /** what each piece on show is set to */
  shown: Outfit[]
  onPick: (t: Target) => void
  onArrive: () => void
}) {
  const made = usePhotographs(room)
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
  useFrame(({ camera }, dt) => {
    made?.photos.update(camera.position, goal.to, Math.min(dt, 0.1))
    const r = ring.current
    if (!r) return
    const p = pointed.current
    r.visible = p !== null && canStand(p)
    if (p) r.position.set(p.x, 0.006, p.z)
  })
  if (!made) return <Walker goal={goal} head={head} position={position} onArrive={onArrive} />
  const { probes } = made

  return (
    <>
      <primitive object={room.shell} />
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse') pointed.current = { x: e.point.x, z: e.point.z }
        }}
        onPointerOut={() => (pointed.current = null)}
        onClick={(e) => {
          if (e.delta <= 6) onPick({ kind: 'floor', to: nearest({ x: e.point.x, z: e.point.z }) })
        }}
      >
        <planeGeometry args={[plan.room.x * 2, plan.room.z * 2]} />
      </mesh>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.17, 0.185, 48]} />
        <meshBasicMaterial color="#fff6e6" transparent opacity={0.8} depthWrite={false} />
      </mesh>

      {PIECES.map((piece, i) => {
        const { kind, face } = plan.places[piece.place]
        const size: [number, number, number] = kind === 'table' ? [0.5, 0.25, 0.4] : piece.slug === 'quiet-crown' ? [0.35, 0.35, 0.35] : [0.7, piece.slug === 'long-line' || piece.slug === 'second-draft' ? 1.15 : 0.9, 0.35]
        const drop = kind === 'table' || piece.slug === 'quiet-crown' ? size[1] / 2 : piece.slug === 'carry' ? -0.2 : -size[1] / 2
        return (
          <group key={piece.slug} onClick={pick({ kind: 'piece', index: i })} onPointerOver={hand(true)} onPointerOut={hand(false)}>
            <Shown piece={piece} colour={shown[i].colour} probe={probes.places[piece.place]} room={room} visitor={position} />
            <mesh position={[piece.at[0], piece.y + drop, piece.at[1]]} rotation={[0, THREE.MathUtils.degToRad(face), 0]} visible={false}>
              <boxGeometry args={size} />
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
      <Mirror />
      <Walker goal={goal} head={head} position={position} onArrive={onArrive} />
    </>
  )
}

/** A point `o` metres out in front of a display. */
export function beside(place: Place, o: number): [number, number] {
  const a = THREE.MathUtils.degToRad(place.face)
  return [place.at[0] + o * Math.sin(a), place.at[1] + o * Math.cos(a)]
}
