import * as THREE from 'three'
import type { WeaveKind } from './fabrics'

const SIZE = 512
const THREADS = 32 // per tile; divisible by 4 (twill) and 8 (satin) so tiles never seam
const TAU = Math.PI * 2

const wrap = (v: number, n: number) => ((v % n) + n) % n
const hash = (x: number, y: number) => {
  let h = (x * 374761393 + y * 668265263) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Height 0..1 of the cloth surface at a point measured in threads. */
function height(kind: WeaveKind, u: number, v: number): number {
  if (kind === 'jersey') {
    // columns of V-shaped knit loops
    const col = u / 2
    const side = Math.abs(wrap(col, 1) - 0.5) * 2
    const leg = 0.5 + 0.5 * Math.cos((v / 2 + side * 0.55) * TAU)
    return Math.sqrt(Math.max(0, Math.sin(side * Math.PI))) * (0.45 + 0.55 * leg)
  }
  const i = Math.floor(u)
  const j = Math.floor(v)
  // slub yarns swell and thin along their length
  const slub = kind === 'slub'
  const swellU = slub ? 0.55 + 0.75 * hash(wrap(i, THREADS), 7) * (0.7 + 0.3 * Math.sin((v / THREADS) * TAU * 2 + i)) : 1
  const swellV = slub ? 0.55 + 0.75 * hash(11, wrap(j, THREADS)) * (0.7 + 0.3 * Math.sin((u / THREADS) * TAU * 2 + j)) : 1
  const warp = Math.pow(Math.sin(wrap(u, 1) * Math.PI), 0.6 / swellU) * Math.min(1, swellU)
  const weft = Math.pow(Math.sin(wrap(v, 1) * Math.PI), 0.6 / swellV) * Math.min(1, swellV)
  const over =
    kind === 'twill' ? wrap(i + j, 4) < 2
    : kind === 'satin' ? wrap(i * 3 + j, 8) !== 0
    : wrap(i + j, 2) === 0
  // the thread on top rises over its whole float: 1 crossing in plain weave, 2 in twill, 7 in satin
  let along = over ? wrap(v, 1) : wrap(u, 1)
  if (kind === 'twill') along = over ? wrap(i + v, 4) / 2 : (wrap(u + j, 4) - 2) / 2
  if (kind === 'satin' && over) along = (wrap(i * 3 + v, 8) - 1) / 7
  const bow = Math.pow(Math.max(0, Math.sin(along * Math.PI)), 0.6)
  const lift = kind === 'satin' ? 0.8 + 0.2 * bow : 0.5 + 0.5 * bow
  // twill shows its warp; the weft sits lower, which is what draws the diagonal
  const weftTop = kind === 'twill' ? 0.62 : 1
  return over ? Math.max(warp * lift, weft * 0.3) : Math.max(weft * lift * weftTop, warp * 0.3)
}

export type WeaveMaps = {
  /** tangent-space normal map */
  normal: THREE.CanvasTexture
  /** grey multiplier for colour: valleys dark, thread crests near white */
  shade: THREE.CanvasTexture
}

const cache = new Map<WeaveKind, WeaveMaps>()

/**
 * Seamless weave textures, cached for the page's lifetime and shared by every canvas.
 * `repeat` stays at 1: the consumer scales UVs, so never mutate or dispose these.
 */
export function getWeave(kind: WeaveKind): WeaveMaps {
  const hit = cache.get(kind)
  if (hit) return hit

  const h = new Float32Array(SIZE * SIZE)
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++)
      h[y * SIZE + x] =
        height(kind, ((x + 0.5) / SIZE) * THREADS, ((y + 0.5) / SIZE) * THREADS) * 0.94 + hash(x, y) * 0.06

  const at = (x: number, y: number) => h[wrap(y, SIZE) * SIZE + wrap(x, SIZE)]
  const paint = (srgb: boolean, px: (x: number, y: number, out: Uint8ClampedArray, i: number) => void) => {
    const c = document.createElement('canvas')
    c.width = c.height = SIZE
    const ctx = c.getContext('2d')!
    const img = ctx.createImageData(SIZE, SIZE)
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        const i = (y * SIZE + x) * 4
        px(x, y, img.data, i)
        img.data[i + 3] = 255
      }
    ctx.putImageData(img, 0, 0)
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    return t
  }

  const depth = kind === 'satin' ? 1.1 : kind === 'compact' ? 1.6 : 2.4
  const maps: WeaveMaps = {
    normal: paint(false, (x, y, d, i) => {
      const nx = (at(x - 1, y) - at(x + 1, y)) * depth
      const ny = (at(x, y + 1) - at(x, y - 1)) * depth // canvas y is down, texture v is up
      const l = Math.hypot(nx, ny, 1)
      d[i] = (nx / l) * 127.5 + 127.5
      d[i + 1] = (ny / l) * 127.5 + 127.5
      d[i + 2] = (1 / l) * 127.5 + 127.5
    }),
    shade: paint(true, (x, y, d, i) => {
      d[i] = d[i + 1] = d[i + 2] = 255 * (0.66 + 0.34 * at(x, y))
    }),
  }
  cache.set(kind, maps)
  return maps
}

const swatches = new Map<WeaveKind, string>()

/** A small tileable image of the weave for CSS; multiply it over the cloth colour. */
export function weaveSwatch(kind: WeaveKind): string {
  let url = swatches.get(kind)
  if (!url) {
    const c = document.createElement('canvas')
    c.width = c.height = SIZE / 2 // half a tile is 16 threads, still a whole repeat
    c.getContext('2d')!.drawImage(getWeave(kind).shade.image as HTMLCanvasElement, 0, 0)
    url = c.toDataURL('image/jpeg', 0.85)
    swatches.set(kind, url)
  }
  return url
}
