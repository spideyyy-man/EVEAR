import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import plan from '../../lib/shop-plan.json' with { type: 'json' }
import glbUrl from '../../assets/shop/room.bin?url'
import floorLight from '../../assets/shop/shop-floor.webp'
import shellLight from '../../assets/shop/shop-shell.webp'
import parquet from '../../assets/shop/parquet.jpg'
import parquetRough from '../../assets/shop/parquet-rough.jpg'
import parquetNormal from '../../assets/shop/parquet-normal.jpg'
import plasterTone from '../../assets/shop/plaster.jpg'
import plasterNormal from '../../assets/shop/plaster-normal.jpg'
import oak from '../../assets/shop/oak.jpg'
import oakRough from '../../assets/shop/oak-rough.jpg'
import jersey from '../../assets/shop/jersey-normal.jpg'
import street from '../../assets/shop/street.webp'
import clothUrl from '../../assets/shop/cloth.bin?url'
import { LIGHT_RANGE, tracedLight } from './light'

export type ShopRoom = {
  scene: THREE.Group
  floor: THREE.Mesh
  hanger: THREE.BufferGeometry
  hook: THREE.BufferGeometry
  /** the size runs on the rails, one mesh per product and colour */
  stock: { slug: string; colour: number; geometry: THREE.BufferGeometry }[]
  /** body and trousers for figures a to d */
  figures: { body: THREE.BufferGeometry; trousers: THREE.BufferGeometry }[]
  cloth: Cloth
  /** materials that mirror the room once its probe exists */
  glossy: THREE.MeshStandardMaterial[]
}

/** Per vertex of the shared shirt: how it hangs, how it creases when worn, and the light it was traced in. */
export type Cloth = {
  hung: Float32Array
  creases: Float32Array
  /** one per display, in the order of the plan, then one per figure */
  light: Uint8Array[]
}

/** Layout written by tools/shop/pack.py: hung and creases as int16 triples, then ten light layers of byte triples. */
function unpackCloth(data: ArrayBuffer): Cloth {
  const layers = plan.places.length + plan.fitting.x.length
  const n = data.byteLength / (12 + 3 * layers)
  const reach = 1.6 / 32767
  const shape = (at: number) => Float32Array.from(new Int16Array(data, at, n * 3), (v) => v * reach)
  return {
    hung: shape(0),
    creases: shape(n * 6),
    light: Array.from({ length: layers }, (_, i) => new Uint8Array(data, n * 12 + i * n * 3, n * 3)),
  }
}

/** The street outside, a stop or two brighter than the room, as a camera indoors sees it. */
function outside(map: THREE.Texture) {
  map.wrapS = THREE.RepeatWrapping
  const mat = new THREE.MeshBasicMaterial({ map, side: THREE.BackSide })
  mat.color.setScalar(3.4)
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(30, 48, 32), mat)
  mesh.position.y = 1.6
  mesh.rotation.y = Math.PI * 0.5
  return mesh
}

/** The file stores positions as short integers under a scaled node; used on its own, a shape needs real metres. */
function unpacked(mesh: THREE.Mesh) {
  const from = mesh.geometry.getAttribute('position')
  const metres = new Float32Array(from.count * 3)
  for (let i = 0; i < from.count; i++) metres.set([from.getX(i), from.getY(i), from.getZ(i)], i * 3)
  mesh.geometry.setAttribute('position', new THREE.BufferAttribute(metres, 3).applyMatrix4(mesh.matrixWorld))
  mesh.geometry.computeBoundingSphere()
  mesh.geometry.computeBoundingBox()
  return mesh.geometry
}

/** The models are gzipped by us: not every host compresses unknown file types. */
async function unzip(url: string) {
  const r = await fetch(url)
  if (!r.ok || !r.body) throw new Error(`${url}: ${r.status}`)
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

async function load(): Promise<ShopRoom> {
  const images = new THREE.TextureLoader()
  const texture = async (url: string, repeat: number, colour = false) => {
    const t = await images.loadAsync(url)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.setScalar(repeat)
    t.anisotropy = 8
    if (colour) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  const light = async (url: string) => {
    const t = await images.loadAsync(url)
    t.flipY = false
    t.channel = 1
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }
  const [gltf, onFloor, onShell, wood, woodRough, woodNormal, tone, plaster, veneer, veneerRough, knit, view, cloth] =
    await Promise.all([
      unzip(glbUrl).then((data) => new GLTFLoader().parseAsync(data, '')),
      light(floorLight),
      light(shellLight),
      texture(parquet, 0.55, true),
      texture(parquetRough, 0.55),
      texture(parquetNormal, 0.55),
      texture(plasterTone, 0.3),
      texture(plasterNormal, 0.3),
      texture(oak, 0.9, true),
      texture(oakRough, 0.9),
      texture(jersey, 5),
      texture(street, 1, true),
      unzip(clothUrl),
    ])

  const lightMapIntensity = LIGHT_RANGE * Math.PI
  const scene = new THREE.Group()
  const glossy: THREE.MeshStandardMaterial[] = []
  const shapes = new Map<string, THREE.BufferGeometry>()
  const stock: ShopRoom['stock'] = []
  let floor!: THREE.Mesh
  const meshes: THREE.Mesh[] = []
  gltf.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh)
  })

  const wool = (color: THREE.ColorRepresentation) => {
    const mat = tracedLight(new THREE.MeshStandardMaterial({ color, roughness: 0.95, normalMap: knit }), true)
    mat.normalScale.setScalar(1.1)
    return mat
  }

  for (const mesh of meshes) {
    const source = mesh.material as THREE.MeshStandardMaterial
    // the traced light travels as vertex colour; it is light, not paint
    const traced = mesh.geometry.getAttribute('color') as THREE.BufferAttribute | undefined
    if (traced) {
      mesh.geometry.deleteAttribute('color')
      mesh.geometry.setAttribute('light', traced)
    }
    // a mesh with several materials arrives as a named group of parts
    const name = mesh.parent === gltf.scene ? mesh.name : mesh.parent!.name
    mesh.updateWorldMatrix(true, false)
    const part = name.split('_')[0]
    if (part === 'rail') {
      const [, slug, colour] = name.split('_')
      stock.push({ slug, colour: Number(colour), geometry: unpacked(mesh) })
      continue
    }
    if (['fig', 'trs', 'hanger', 'hook'].includes(part)) {
      shapes.set(name, unpacked(mesh))
      continue
    }
    let mat: THREE.Material
    if (part === 'floor') {
      floor = mesh
      mat = tracedLight(
        new THREE.MeshStandardMaterial({
          map: wood,
          color: new THREE.Color(1.02, 1.12, 1.32), // the photograph is of an oiled floor; this one is soaped oak
          roughnessMap: woodRough,
          normalMap: woodNormal,
          normalScale: new THREE.Vector2(0.35, 0.35),
          roughness: 0.52,
          lightMap: onFloor,
          lightMapIntensity,
        }),
      )
      glossy.push(mat as THREE.MeshStandardMaterial)
    } else if (part === 'glow') {
      mat = new THREE.MeshBasicMaterial()
      ;(mat as THREE.MeshBasicMaterial).color.setRGB(14, 11.5, 8.6)
    } else if (part === 'stacks') {
      mat = wool(source.color)
      glossy.push(mat as THREE.MeshStandardMaterial) // without a probe the traced light is never applied
    } else if (part === 'prop') {
      const made = tracedLight(source, true)
      made.side = source.alphaTest > 0 || source.transparent ? THREE.DoubleSide : source.side
      if (source.transparent) {
        made.transparent = false
        made.alphaTest = 0.5
      }
      glossy.push(made)
      mat = made
    } else {
      const byVertex = part.startsWith('stock')
      const made = tracedLight(
        new THREE.MeshStandardMaterial({
          color: source.color,
          roughness: source.roughness,
          metalness: source.metalness,
          ...(byVertex ? {} : { lightMap: onShell, lightMapIntensity }),
        }),
        byVertex,
      )
      if (source.name === 'metal') made.color.set('#a39b8c') // brushed nickel
      if (source.name === 'oak' && !byVertex) {
        made.map = veneer
        made.roughnessMap = veneerRough
        made.roughness = 0.85
        made.color.setRGB(1.35, 1.38, 1.42)
      }
      if (source.name === 'plaster' || source.name === 'stone' || source.name.startsWith('panel')) {
        made.map = tone
        made.normalMap = plaster
        made.normalScale.setScalar(0.5)
        made.color.multiplyScalar(1.12)
      }
      if (source.name === 'rug' || source.name === 'cushion') {
        made.normalMap = knit
        made.normalScale.setScalar(1.4)
      }
      glossy.push(made)
      mat = made
    }
    mesh.material = mat
    mesh.matrix.copy(mesh.matrixWorld)
    mesh.matrixAutoUpdate = false
    scene.add(mesh)
  }
  scene.add(outside(view))

  return {
    scene,
    floor,
    hanger: shapes.get('hanger')!,
    hook: shapes.get('hook')!,
    stock,
    figures: ['a', 'b', 'c', 'd'].map((k) => ({
      body: shapes.get(`fig_${k}`)!,
      trousers: shapes.get(`trs_${k}`)!,
    })),
    cloth: unpackCloth(cloth),
    glossy,
  }
}

let loading: Promise<ShopRoom> | null = null
/** One room per visit. A failed download can be tried again. */
export const loadRoom = () =>
  (loading ??= load().catch((error) => {
    loading = null
    throw error
  }))

export type Place = (typeof plan.places)[number]

/** A point in front of a display: `r` along it, `o` out towards the visitor. */
export function beside(place: Place, r: number, o: number): [number, number] {
  const a = THREE.MathUtils.degToRad(place.face)
  return [
    place.at[0] + r * Math.cos(a) + o * Math.sin(a),
    place.at[1] - r * Math.sin(a) + o * Math.cos(a),
  ]
}
