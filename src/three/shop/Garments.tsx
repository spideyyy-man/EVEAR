import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { fabricOf } from '../../lib/fabrics'
import { fitPoint, type Wearer } from '../../lib/fit'
import { productBySlug } from '../../lib/products'
import type { Spot } from '../../lib/walk'
import { still } from '../../lib/still'
import { createFabricMaterial, setFabric } from '../fabricMaterial'
import { computeEmblemColor, useNormalizedShirtGeometry, weldNormals } from '../Shirt'
import { LIGHT_RANGE, setProbe, tracedLight, type Probe } from './light'
import type { Front, Piece, ShopRoom } from './room'

export type Outfit = { slug: string; colour: number; size: number }

/** The shared shirt is 73 cm across the sleeves; its cloth is drawn at that scale. */
const SHIRT = 0.72
/** The weave is drawn for a close-up swatch; at life size the threads are this much finer. */
const LIFE_SIZE = 2.4
/** Screen swatches are brighter than cloth: even white cotton gives back only this much light. */
const COTTON = 0.8

/** A stylist's reflector: a little more light from the left, so soft folds read in white cloth. */
function sideLit(light: Uint8Array, geometry: THREE.BufferGeometry) {
  const normal = geometry.attributes.normal
  return light.map((v, i) => v * (1 - THREE.MathUtils.clamp(normal.getX(Math.floor(i / 3)) * 0.36, -0.12, 0.12)))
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

/** A long sleeve fitted to a person, creased where they bend. */
export function Worn({ outfit, wearer, figure, probe, room }: { outfit: Outfit; wearer: Wearer; figure: number; probe: Probe; room: ShopRoom }) {
  const product = productBySlug(outfit.slug)
  const shirt = useNormalizedShirtGeometry()
  const colour = product.colours[outfit.colour].hex

  const base = useMemo(() => {
    if (!shirt) return null
    const geometry = shirt.geometry.clone()
    const pos = geometry.attributes.position as THREE.BufferAttribute
    const { creases, light } = room.worn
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
    geometry.setAttribute('light', new THREE.BufferAttribute(sideLit(light[figure], geometry), 3, true))
    geometry.computeBoundingSphere()
    return { geometry, chest: onCloth(shirt.geometry, geometry) }
  }, [shirt, wearer, figure, room, product, outfit.size])
  useEffect(() => () => base?.geometry.dispose(), [base])

  const mats = useMemo(
    () => ({
      cloth: tracedLight(createFabricMaterial({ normalScale: new THREE.Vector2(1.1, 1.1), side: THREE.DoubleSide }), true),
      mark: new THREE.MeshStandardMaterial({ roughness: 0.6 }),
    }),
    [],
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

  if (!shirt || !base) return null
  return (
    <>
      <mesh geometry={base.geometry} material={mats.cloth} />
      <mesh geometry={shirt.markGeometry} material={mats.mark} position={base.chest.position} quaternion={base.chest.quaternion} />
    </>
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

/** The air a piece hangs in: disturbed by whoever walks past, then still again. */
function useAir([ax, az]: [number, number], visitor: RefObject<Spot>) {
  const air = useMemo<Air>(() => ({ uPush: { value: new THREE.Vector2() }, uTime: { value: 0 } }), [])
  const last = useRef<Spot | null>(null)
  const speed = useRef(new THREE.Vector2())
  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.04)
    if (still() || dt <= 0) return
    const { x, z } = visitor.current
    const near = 1 - THREE.MathUtils.smoothstep(Math.hypot(x - ax, z - az), 0.9, 3.2)
    const was = last.current ?? { x, z }
    last.current = { x, z }
    const p = air.uPush.value
    const v = speed.current
    // a pendulum of cloth: about a second a swing, damped by its own drag
    v.x += (((x - was.x) / dt) * near * 0.34 - p.x * 36 - v.x * 2.6) * dt
    v.y += (((z - was.z) / dt) * near * 0.34 - p.y * 36 - v.y * 2.6) * dt
    p.addScaledVector(v, dt).clampLength(0, 0.035)
    air.uTime.value = clock.elapsedTime
  })
  return air
}

/** Lies or stands rather than hangs. */
const RESTS = ['plain-word', 'quiet-crown']

/** A piece on show: sewn from its own pattern, in the light the path tracer found on it. */
export function Shown({ piece, colour, probe, room, visitor }: { piece: Piece; colour: number; probe: Probe; room: ShopRoom; visitor: RefObject<Spot> }) {
  const [front, setFront] = useState<Front | null>(null)
  useEffect(() => {
    let here = true
    // a piece that fails to arrive leaves an empty hanger, not an empty shop
    room.fronts.get(piece.slug)!.then((f) => here && setFront(f), (e) => console.error(e))
    return () => {
      here = false
    }
  }, [room, piece.slug])
  const air = useAir(piece.at, visitor)
  const mat = useMemo(() => {
    const cloth = createFabricMaterial({ side: THREE.DoubleSide })
    return tracedLight(RESTS.includes(piece.slug) ? cloth : hanging(cloth, air, -0.1, 0.75, 1))
  }, [air, piece.slug])
  useEffect(() => () => mat.dispose(), [mat])
  const hex = productBySlug(piece.slug).colours[colour].hex
  useLayoutEffect(() => {
    if (!front) return
    mat.lightMap = front.light
    mat.lightMapIntensity = LIGHT_RANGE * Math.PI
    setFabric(mat, fabricOf(piece.slug), hex)
    mat.color.multiplyScalar(COTTON * 0.8) // a stop down from the lamps, so white cloth keeps its folds
    mat.userData.weave.uDensity.value *= LIFE_SIZE / SHIRT // this cloth is modelled in metres
    setProbe(mat, probe)
  }, [mat, front, hex, probe, piece.slug])
  if (!front) return null
  return <mesh geometry={front.geometry} material={mat} position={[piece.at[0], piece.y, piece.at[1]]} />
}
