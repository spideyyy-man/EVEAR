import * as THREE from 'three'
import plan from '../../lib/shop-plan.json' with { type: 'json' }
import depthUrl from '../../assets/shop/depth.bin?url'
import peopleUrl from '../../assets/shop/people.bin?url'
import { again } from '../../lib/again'
import { fetchStop } from './photographs'

export type Place = (typeof plan.places)[number]
export type Piece = { slug: string; at: [number, number]; y: number; place: number }
/** Every piece on show, in the order of the plan. */
export const PIECES: Piece[] = plan.places.flatMap((p, place) => p.pieces.map((x) => ({ ...x, at: x.at as [number, number], place })))

export type Front = { geometry: THREE.BufferGeometry; light: THREE.Texture }
export type ShopRoom = {
  /** the shapes the photographs are thrown on */
  shell: THREE.Mesh
  /** body and trousers for figures a to d, with the light they were traced in */
  figures: { body: THREE.BufferGeometry; trousers: THREE.BufferGeometry }[]
  /** how the shared shirt creases when worn, and the light on it for each figure */
  worn: { creases: Float32Array; light: Uint8Array[] }
  /** arrives piece by piece, nearest the door first */
  fronts: Map<string, Promise<Front>>
}

type Arrays = Record<string, Float32Array | Int16Array | Uint16Array | Uint32Array | Uint8Array | Int8Array>
const KINDS = { f4: Float32Array, i2: Int16Array, u2: Uint16Array, u4: Uint32Array, u1: Uint8Array, i1: Int8Array }

/** Reads a file written by tools/render/pack.py: a gzipped list of named number arrays. Gzipped by us, as not every host compresses unknown types. */
async function read(url: string): Promise<Arrays> {
  const data = await again(async () => {
    const r = await fetch(url)
    if (!r.ok || !r.body) throw new Error(`${url}: ${r.status}`)
    return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  })
  const head = new DataView(data).getUint32(0, true)
  const list = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, head))) as [string, keyof typeof KINDS, number][]
  const out: Arrays = {}
  let at = (4 + head + 3) & ~3
  for (const [name, kind, count] of list) {
    out[name] = new KINDS[kind](data, at, count)
    at = (at + out[name].byteLength + 3) & ~3
  }
  return out
}

/** Positions travel as short integers; `reach` is the metres the largest one stands for. */
const metres = (a: ArrayLike<number>, reach: number) => Float32Array.from(a, (v) => (v / 32767) * reach)

function shape(a: Arrays, name: string, reach: number) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(metres(a[`${name}pos`], reach), 3))
  if (a[`${name}nrm`]) g.setAttribute('normal', new THREE.BufferAttribute(a[`${name}nrm`], 3, true))
  if (a[`${name}light`]) g.setAttribute('light', new THREE.BufferAttribute(a[`${name}light`], 3, true))
  if (a[`${name}sheet`]) {
    const sheet = new THREE.BufferAttribute(a[`${name}sheet`], 2, true)
    g.setAttribute('uv', sheet)
    g.setAttribute('uv1', sheet)
  }
  g.setIndex(new THREE.BufferAttribute(a[`${name}idx`], 1))
  g.computeBoundingSphere()
  return g
}

const shapes = import.meta.glob<string>('../../assets/shop/fronts/*.bin', { eager: true, query: '?url', import: 'default' })
const sheets = import.meta.glob<string>('../../assets/shop/fronts/*.webp', { eager: true, query: '?url', import: 'default' })

async function front(slug: string): Promise<Front> {
  const file = `../../assets/shop/fronts/${slug}`
  const [a, light] = await Promise.all([read(shapes[`${file}.bin`]), again(() => new THREE.TextureLoader().loadAsync(sheets[`${file}.webp`]))])
  light.flipY = false
  light.channel = 1
  light.colorSpace = THREE.SRGBColorSpace
  light.anisotropy = 4
  return { geometry: shape(a, '', 1.6), light }
}

async function load(): Promise<ShopRoom> {
  const [depth, people] = await Promise.all([read(depthUrl), read(peopleUrl), fetchStop(0), fetchStop(1)])
  const shell = new THREE.Mesh(shape(depth, '', 32))
  shell.matrixAutoUpdate = false
  // what the windows look out on stands far away, so it hardly moves as the visitor does
  const outside = new THREE.Mesh(new THREE.SphereGeometry(30, 48, 32))
  outside.position.y = 1.6
  shell.add(outside)

  const fronts: ShopRoom['fronts'] = new Map()
  const [x, z] = plan.stops[1].at
  for (const p of [...PIECES].sort((a, b) => Math.hypot(a.at[0] - x, a.at[1] - z) - Math.hypot(b.at[0] - x, b.at[1] - z)))
    fronts.set(p.slug, front(p.slug))
  return {
    shell,
    fronts,
    figures: ['a', 'b', 'c', 'd'].map((k) => ({ body: shape(people, `fig_${k}.`, 2.2), trousers: shape(people, `trs_${k}.`, 2.2) })),
    worn: { creases: metres(people.creases, 1.6), light: ['a', 'b', 'c', 'd'].map((k) => people[`tee_${k}`] as Uint8Array) },
  }
}

let loading: Promise<ShopRoom> | null = null
/** One room per visit. A failed download can be tried again. */
export const loadRoom = () =>
  (loading ??= load().catch((error) => {
    loading = null
    throw error
  }))
