import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { fabricOf } from '../../lib/fabrics'
import { fitPoint, type Wearer } from '../../lib/fit'
import { productBySlug } from '../../lib/products'
import type { Spot } from '../../lib/walk'
import plan from '../../lib/shop-plan.json' with { type: 'json' }
import { still } from '../air'
import { createFabricMaterial, setFabric } from '../fabricMaterial'
import { computeEmblemColor, shapeTo, useNormalizedShirtGeometry, weldNormals } from '../Shirt'
import { setProbe, tracedLight, type Probe } from './light'
import { beside, type Place, type ShopRoom } from './room'

export type Outfit = { slug: string; colour: number; size: number }

/** Real proportions for the shared shirt: 73 cm across the sleeves, 73 cm long, nearly flat on a hanger. */
const HUNG: [number, number, number] = [0.72, 0.5, 0.3]
const HANG_Y = 1.05
const RAIL_Y = 1.86
/** The weave is drawn for a close-up swatch; at life size the threads are this much finer. */
const LIFE_SIZE = 2.4
/** Screen swatches are brighter than cloth: even white cotton gives back only this much light. */
const COTTON = 0.8

type Base = { geometry: THREE.BufferGeometry; chest: { position: THREE.Vector3; quaternion: THREE.Quaternion } }

/** A stylist's reflector: a little more light from the left, so soft folds read in white cloth. */
function sideLit(light: Uint8Array, geometry: THREE.BufferGeometry) {
  const normal = geometry.attributes.normal
  return light.map((v, i) => v * (1 - THREE.MathUtils.clamp(normal.getX(Math.floor(i / 3)) * 0.36, -0.12, 0.12)))
}

/** The shared shirt as it hangs, in one product's proportion. Kept for the visit. */
const hungShapes = new Map<string, Base>()
function hangingShirt(plain: THREE.BufferGeometry, room: ShopRoom, slug: string): Base {
  const kept = hungShapes.get(slug)
  if (kept) return kept
  const { silhouette } = productBySlug(slug)
  const draped = plain.clone()
  ;(draped.attributes.position as THREE.BufferAttribute).set(room.cloth.hung)
  const geometry = shapeTo(draped, silhouette)
  draped.dispose()
  const layer = plan.places.findIndex((p) => p.slug === slug)
  geometry.setAttribute('light', new THREE.BufferAttribute(sideLit(room.cloth.light[layer], geometry), 3, true))
  const made = { geometry, chest: onCloth(plain, geometry) }
  hungShapes.set(slug, made)
  return made
}

/** Finds where the chest mark lands once the cloth under it has moved. */
function onCloth(plain: THREE.BufferGeometry, moved: THREE.BufferGeometry) {
  const flat = plain.attributes.position as THREE.BufferAttribute
  const p = new THREE.Vector3()
  let best = 0
  let least = Infinity
  for (let i = 0; i < flat.count; i++) {
    p.fromBufferAttribute(flat, i)
    if (p.z < 0) continue
    const d = Math.hypot(p.x - 0.2, p.y - 1.02)
    if (d < least) [least, best] = [d, i]
  }
  const normal = new THREE.Vector3().fromBufferAttribute(moved.attributes.normal as THREE.BufferAttribute, best)
  const position = new THREE.Vector3().fromBufferAttribute(moved.attributes.position as THREE.BufferAttribute, best)
  return {
    position: position.addScaledVector(normal, 0.0045),
    quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal),
  }
}

/** A garment in its cloth, shaped to its product, or fitted to a person when `wearer` is given. */
export function Garment({
  outfit,
  wearer,
  figure = 0,
  probe,
  room,
  air,
}: {
  outfit: Outfit
  wearer?: Wearer
  figure?: number
  probe: Probe
  room: ShopRoom
  /** what moves the cloth, when it hangs free */
  air?: Air
}) {
  const product = productBySlug(outfit.slug)
  const shirt = useNormalizedShirtGeometry()
  const colour = product.colours[outfit.colour].hex

  const worn = useMemo(() => {
    if (!shirt || !wearer) return null
    const geometry = shirt.geometry.clone()
    const pos = geometry.attributes.position as THREE.BufferAttribute
    const { creases, light } = room.cloth
    for (let i = 0; i < pos.count; i++)
      pos.setXYZ(
        i,
        ...fitPoint(
          [pos.getX(i) + creases[i * 3], pos.getY(i) + creases[i * 3 + 1], pos.getZ(i) + creases[i * 3 + 2]],
          product.silhouette,
          outfit.size,
          wearer,
        ),
      )
    weldNormals(geometry)
    geometry.setAttribute('light', new THREE.BufferAttribute(sideLit(light[plan.places.length + figure], geometry), 3, true))
    geometry.computeBoundingSphere()
    return { geometry, chest: onCloth(shirt.geometry, geometry) }
  }, [shirt, wearer, figure, room, product, outfit.size])
  useEffect(() => () => worn?.geometry.dispose(), [worn])
  const base = worn ?? (shirt && hangingShirt(shirt.geometry, room, outfit.slug))

  const mats = useMemo(
    () => ({
      cloth: tracedLight(
        hanging(createFabricMaterial({ normalScale: new THREE.Vector2(1.1, 1.1), side: THREE.DoubleSide }), air, 1.3, 1.3, 1 / HUNG[0]),
        true,
      ),
      mark: new THREE.MeshStandardMaterial({ roughness: 0.6 }),
    }),
    [air],
  )
  useEffect(
    () => () => {
      mats.cloth.dispose()
      mats.mark.dispose()
    },
    [mats],
  )
  useLayoutEffect(() => {
    if (!shirt) return
    const { cloth, mark } = mats
    cloth.map = shirt.map
    cloth.normalMap = shirt.normalMap
    cloth.roughnessMap = shirt.roughnessMap
    setFabric(cloth, fabricOf(outfit.slug), colour)
    cloth.color.multiplyScalar(COTTON)
    cloth.userData.weave.uDensity.value *= LIFE_SIZE
    mark.color.set(computeEmblemColor(colour))
    for (const m of [cloth, mark]) setProbe(m, probe)
  }, [mats, shirt, probe, outfit.slug, colour])

  // every cut hangs from the same hanger, whatever its length
  const lift = useMemo(() => {
    if (!base || wearer) return 0
    base.geometry.computeBoundingBox()
    return base.geometry.boundingBox!.max.y * (1.035 / product.silhouette.bodyLength - 1)
  }, [base, wearer, product])

  if (!shirt || !base) return null
  return (
    <group position={[0, lift, 0]}>
      <mesh geometry={base.geometry} material={mats.cloth} />
      <mesh
        geometry={shirt.markGeometry}
        material={mats.mark}
        position={base.chest.position}
        quaternion={base.chest.quaternion}
      />
    </group>
  )
}

type Air = { uPush: { value: THREE.Vector2 }; uTime: { value: number } }

/** Lets cloth swing below the point it hangs from; the hem trails, the shoulders stay on the hanger. */
function hanging<T extends THREE.Material>(mat: T, air: Air | undefined, top: number, length: number, scale: number): T {
  if (!air) return mat
  const before = mat.onBeforeCompile
  const key = mat.customProgramCacheKey()
  mat.onBeforeCompile = (shader, renderer) => {
    before.call(mat, shader, renderer)
    Object.assign(shader.uniforms, air)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uPush;\nuniform float uTime;')
      .replace(
        '#include <project_vertex>',
        `float slack = clamp((${top.toFixed(3)} - transformed.y) / ${length.toFixed(3)}, 0.0, 1.0);
slack *= slack;
float ripple = sin(uTime * 2.3 - slack * 3.2 + dot(transformed.xz, vec2(5.0, 7.0)));
transformed.xz += ${scale.toFixed(3)} * slack * (uPush * (1.0 + 0.35 * ripple) + 0.0016 * vec2(ripple, sin(uTime * 1.1 + transformed.x * 4.0)));
#include <project_vertex>`,
      )
  }
  mat.customProgramCacheKey = () => `${key}|hang${top}|${scale}`
  return mat
}

/** The air one display's garments hang in: disturbed by whoever walks past, then still again. */
function useAir(at: [number, number], visitor: RefObject<Spot>) {
  const air = useMemo<{ room: Air; piece: Air }>(() => {
    const uTime = { value: 0 }
    return { room: { uPush: { value: new THREE.Vector2() }, uTime }, piece: { uPush: { value: new THREE.Vector2() }, uTime } }
  }, [])
  const last = useRef<Spot | null>(null)
  const speed = useRef(new THREE.Vector2())
  const tick = (now: number, delta: number, face: number) => {
    const dt = Math.min(delta, 0.04)
    if (still() || dt <= 0) return
    const { x, z } = visitor.current
    const near = 1 - THREE.MathUtils.smoothstep(Math.hypot(x - at[0], z - at[1]), 0.9, 3.2)
    const was = last.current ?? { x, z }
    last.current = { x, z }
    const p = air.room.uPush.value
    const v = speed.current
    // a pendulum of cloth: about a second a swing, damped by its own drag
    v.x += ((((x - was.x) / dt) * near * 0.34 - p.x * 36 - v.x * 2.6) * dt)
    v.y += ((((z - was.z) / dt) * near * 0.34 - p.y * 36 - v.y * 2.6) * dt)
    p.addScaledVector(v, dt).clampLength(0, 0.035)
    // the front piece is turned to face its aisle, so turn the push with it
    const c = Math.cos(face)
    const s = Math.sin(face)
    air.piece.uPush.value.set(p.x * c - p.y * s, p.x * s + p.y * c)
    air.room.uTime.value = now
  }
  return { air, tick }
}

/** One stop in the shop: the front-facing piece, and the rest of its size run where there is a rail. */
export function Display({
  place,
  outfit,
  probe,
  room,
  visitor,
}: {
  place: Place
  outfit: Outfit
  probe: Probe
  room: ShopRoom
  visitor: RefObject<Spot>
}) {
  const rail = place.kind === 'rail'
  const [x, z] = beside(place, 0, rail ? 0.14 : 0)
  const face = THREE.MathUtils.degToRad(place.face)
  const { air, tick } = useAir([x, z], visitor)
  useFrame(({ clock }, dt) => tick(clock.elapsedTime, dt, face))
  return (
    <>
      <group position={[x, 0, z]} rotation={[0, face, 0]}>
        <group position={[0, HANG_Y, 0]} scale={rail ? HUNG : [0.72, 0.5, 0.42]}>
          <Garment outfit={outfit} probe={probe} room={room} air={air.piece} />
        </group>
        <group position={[0, RAIL_Y, 0]}>
          <Hanger room={room} probe={probe} />
        </group>
        <mesh position={[0, RAIL_Y + 0.004, rail ? -0.07 : 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.007, 0.007, rail ? 0.17 : 0.05, 10]} />
          <meshStandardMaterial color="#a39b8c" metalness={1} roughness={0.35} envMap={probe.map} />
        </mesh>
      </group>
      {rail && <Stock slug={place.slug} probe={probe} room={room} air={air.room} />}
    </>
  )
}

function Hanger({ room, probe }: { room: ShopRoom; probe: Probe }) {
  return (
    <>
      <mesh geometry={room.hanger}>
        <meshStandardMaterial color="#8d7660" roughness={0.5} envMap={probe.map} />
      </mesh>
      <mesh geometry={room.hook}>
        <meshStandardMaterial color="#c9b48f" metalness={1} roughness={0.3} envMap={probe.map} />
      </mesh>
    </>
  )
}

/** The rest of the size run, hung side on. */
function Stock({ slug, room, probe, air }: { slug: string; room: ShopRoom; probe: Probe; air: Air }) {
  const run = useMemo(
    () =>
      room.stock
        .filter((s) => s.slug === slug)
        .map(({ colour, geometry }) => {
          const mat = tracedLight(hanging(createFabricMaterial({ side: THREE.DoubleSide }), air, 1.7, 0.66, 1), true)
          setFabric(mat, fabricOf(slug), productBySlug(slug).colours[colour].hex)
          mat.color.multiplyScalar(COTTON)
          mat.userData.weave.uDensity.value *= LIFE_SIZE / HUNG[0] // this cloth is modelled in metres
          setProbe(mat, probe)
          return { mat, geometry }
        }),
    [room, slug, probe, air],
  )
  useEffect(() => () => run.forEach((r) => r.mat.dispose()), [run])
  return run.map(({ mat, geometry }, i) => <mesh key={i} geometry={geometry} material={mat} />)
}
