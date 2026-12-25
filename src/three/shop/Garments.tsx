import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { fabricOf } from '../../lib/fabrics'
import { fitPoint, type Wearer } from '../../lib/fit'
import { productBySlug } from '../../lib/products'
import { still } from '../air'
import { createFabricMaterial, setFabric } from '../fabricMaterial'
import { computeEmblemColor, useNormalizedShirtGeometry, weldNormals } from '../Shirt'
import { beside, type Place, type ShopRoom } from './room'

export type Outfit = { slug: string; colour: number; size: number }

/** Real proportions for the shared shirt: 73 cm across the sleeves, 73 cm long, nearly flat on a hanger. */
export const HUNG: [number, number, number] = [0.72, 0.5, 0.3]
export const HANG_Y = 1.05
const RAIL_Y = 1.86

/** A garment in its cloth, shaped to its product, or fitted to a person when `wearer` is given. */
export function Garment({
  outfit,
  wearer,
  probe,
  clip,
}: {
  outfit: Outfit
  wearer?: Wearer
  probe: THREE.Texture
  clip?: THREE.Plane
}) {
  const product = productBySlug(outfit.slug)
  const shirt = useNormalizedShirtGeometry(wearer ? undefined : product.silhouette)
  const colour = product.colours[outfit.colour].hex

  const worn = useMemo(() => {
    if (!shirt || !wearer) return null
    const geometry = shirt.geometry.clone()
    const pos = geometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++)
      pos.setXYZ(i, ...fitPoint([pos.getX(i), pos.getY(i), pos.getZ(i)], product.silhouette, outfit.size, wearer))
    weldNormals(geometry)
    geometry.computeBoundingSphere()
    const chest = fitPoint(shirt.chest.position.toArray(), product.silhouette, outfit.size, wearer)
    return { geometry, chest: new THREE.Vector3(...chest) }
  }, [shirt, wearer, product, outfit.size])
  useEffect(() => () => worn?.geometry.dispose(), [worn])

  const mats = useMemo(
    () => ({
      cloth: createFabricMaterial({ normalScale: new THREE.Vector2(1.1, 1.1), side: THREE.DoubleSide }),
      mark: new THREE.MeshStandardMaterial({ roughness: 0.4 }),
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
    mark.color.set(computeEmblemColor(colour))
    for (const m of [cloth, mark]) {
      m.envMap = probe
      m.envMapIntensity = 0.9
      m.clippingPlanes = clip ? [clip] : null
      m.needsUpdate = true
    }
  }, [mats, shirt, probe, clip, outfit.slug, colour])

  // every cut hangs from the same hanger, whatever its length
  const lift = useMemo(() => {
    if (!shirt || wearer) return 0
    shirt.geometry.computeBoundingBox()
    return shirt.geometry.boundingBox!.max.y * (1.035 / product.silhouette.bodyLength - 1)
  }, [shirt, wearer, product])

  if (!shirt) return null
  return (
    <group position={[0, lift, 0]}>
      <mesh geometry={worn?.geometry ?? shirt.geometry} material={mats.cloth} />
      <mesh
        geometry={shirt.markGeometry}
        material={mats.mark}
        position={worn?.chest ?? shirt.chest.position}
        quaternion={shirt.chest.quaternion}
      />
    </group>
  )
}

/** The front-facing piece on a display. It gives a little as the visitor walks up. */
export function Hero({
  place,
  outfit,
  probe,
  room,
  near,
}: {
  place: Place
  outfit: Outfit
  probe: THREE.Texture
  room: ShopRoom
  near: boolean
}) {
  const swing = useRef<THREE.Group>(null)
  const push = useRef(0)
  const rail = place.kind === 'rail'
  const [x, z] = beside(place, 0, rail ? 0.14 : 0)
  useEffect(() => {
    if (near && !still()) push.current = 1
  }, [near])
  useFrame(({ clock }, dt) => {
    push.current = THREE.MathUtils.damp(push.current, 0, 0.9, Math.min(dt, 0.05))
    if (swing.current) swing.current.rotation.y = Math.sin(clock.elapsedTime * 2.1) * 0.05 * push.current
  })
  return (
    <group position={[x, 0, z]} rotation={[0, THREE.MathUtils.degToRad(place.face), 0]}>
      <group ref={swing}>
        <group position={[0, HANG_Y, 0]} scale={rail ? HUNG : [0.72, 0.5, 0.42]}>
          <Garment outfit={outfit} probe={probe} />
        </group>
        <group position={[0, RAIL_Y, 0]}>
          <Hanger room={room} probe={probe} />
        </group>
      </group>
      <mesh position={[0, RAIL_Y + 0.004, rail ? -0.07 : 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.007, 0.007, rail ? 0.17 : 0.05, 10]} />
        <meshStandardMaterial color="#b08d57" metalness={1} roughness={0.35} envMap={probe} />
      </mesh>
    </group>
  )
}

function Hanger({ room, probe }: { room: ShopRoom; probe: THREE.Texture }) {
  return (
    <>
      <mesh geometry={room.hanger}>
        <meshStandardMaterial color="#8a6442" roughness={0.45} envMap={probe} />
      </mesh>
      <mesh geometry={room.hook}>
        <meshStandardMaterial color="#c9b48f" metalness={1} roughness={0.3} envMap={probe} />
      </mesh>
    </>
  )
}

/** The rest of the size run, hung side on. One draw call per colour. */
export function RailStock({ place, probe, room }: { place: Place; probe: THREE.Texture; room: ShopRoom }) {
  const product = productBySlug(place.slug)
  const { group, dispose } = useMemo(() => {
    const group = new THREE.Group()
    const owned: { dispose: () => void }[] = []
    const add = (geometry: THREE.BufferGeometry, material: THREE.Material, spots: THREE.Matrix4[]) => {
      const mesh = new THREE.InstancedMesh(geometry, material, spots.length)
      spots.forEach((m, i) => {
        mesh.setMatrixAt(i, m)
        // garments packed together sit in each other's shade
        mesh.setColorAt(i, new THREE.Color().setScalar(0.84 + ((i * 7) % 5) * 0.04))
      })
      mesh.computeBoundingSphere()
      group.add(mesh)
      owned.push(material, mesh)
    }
    const spin = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const spots = Array.from({ length: 8 }, (_, i) => {
      const [x, z] = beside(place, (i % 2 ? 1 : -1) * (0.55 + 0.13 * (i >> 1)), 0)
      const lean = Math.sin(i * 12.9 + place.at[1]) * 0.09
      spin.setFromAxisAngle(up, THREE.MathUtils.degToRad(place.face) + Math.PI / 2 + lean)
      return { x, z, turn: spin.clone() }
    })
    const at = (s: (typeof spots)[number], y: number, scale: THREE.Vector3) =>
      new THREE.Matrix4().compose(new THREE.Vector3(s.x, y, s.z), s.turn, scale)
    product.colours.forEach((c, k) => {
      const cloth = createFabricMaterial({ side: THREE.DoubleSide, envMap: probe, envMapIntensity: 0.9 })
      setFabric(cloth, fabricOf(place.slug), c.hex)
      add(
        room.railShirt,
        cloth,
        spots.filter((_, i) => (i >> 1) % 3 === k).map((s) => at(s, HANG_Y, new THREE.Vector3(...HUNG))),
      )
    })
    const one = new THREE.Vector3(1, 1, 1)
    const all = spots.map((s) => at(s, RAIL_Y, one))
    add(room.hanger, new THREE.MeshStandardMaterial({ color: '#8a6442', roughness: 0.45, envMap: probe }), all)
    add(
      room.hook,
      new THREE.MeshStandardMaterial({ color: '#c9b48f', metalness: 1, roughness: 0.3, envMap: probe }),
      all,
    )
    return { group, dispose: () => owned.forEach((o) => o.dispose()) }
  }, [place, probe, product, room])
  useEffect(() => dispose, [dispose])
  return <primitive object={group} />
}
