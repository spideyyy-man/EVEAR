import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * EVEAR is drawn from a geometric, blocky letterform family.
 * Every glyph is a list of polygons in a 1em box, y up.
 * Blocky forms extrude into a modular, architectural wordmark.
 */
type Poly = number[][]

const E_OUTER: Poly = [
  [0, 0],
  [0.58, 0],
  [0.58, 0.17],
  [0.17, 0.17],
  [0.17, 0.43],
  [0.5, 0.43],
  [0.5, 0.6],
  [0.17, 0.6],
  [0.17, 0.83],
  [0.58, 0.83],
  [0.58, 1],
  [0, 1],
]

const V_OUTER: Poly = [
  [0, 1],
  [0.17, 1],
  [0.29, 0.26],
  [0.41, 1],
  [0.58, 1],
  [0.36, 0],
  [0.22, 0],
]

const A_OUTER: Poly = [
  [0, 0],
  [0.22, 0],
  [0.33, 0.34],
  [0.47, 0.34],
  [0.58, 0],
  [0.8, 0],
  [0.53, 1],
  [0.27, 1],
]
const A_HOLE: Poly = [
  [0.325, 0.95],
  [0.475, 0.95],
  [0.445, 0.52],
  [0.355, 0.52],
]

const R_SHAPES: Poly[] = [
  // stem
  [
    [0, 0],
    [0.17, 0],
    [0.17, 1],
    [0, 1],
  ],
  // bowl
  [
    [0.05, 0.44],
    [0.58, 0.44],
    [0.58, 1],
    [0.05, 1],
  ],
  // leg
  [
    [0.2, 0.52],
    [0.42, 0.52],
    [0.72, 0],
    [0.5, 0],
  ],
]

const R_HOLE: Poly = [
  [0.17, 0.62],
  [0.17, 0.86],
  [0.44, 0.86],
  [0.44, 0.62],
]

type Glyph = { polys: Poly[]; holes: Poly[]; width: number }

export const GLYPHS: Record<'E' | 'V' | 'A' | 'R', Glyph> = {
  E: { polys: [E_OUTER], holes: [], width: 0.58 },
  V: { polys: [V_OUTER], holes: [], width: 0.58 },
  A: { polys: [A_OUTER], holes: [A_HOLE], width: 0.8 },
  R: { polys: R_SHAPES, holes: [R_HOLE], width: 0.72 },
}

export const WORDMARK = 'EVEAR'
const TRACK = 0.17

function toShape(polys: Poly[], holes: Poly[]): THREE.Shape[] {
  return polys.map((poly, i) => {
    const shape = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, y)))
    if (i === 0) {
      holes.forEach((h) => {
        shape.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))))
      })
    }
    return shape
  })
}

/** Width of the whole wordmark, in em. */
export const WORDMARK_WIDTH =
  WORDMARK.split('').reduce((acc, ch) => acc + (GLYPHS[ch as 'E']?.width ?? 0.6) + TRACK, 0) - TRACK

/** Extruded geometry of a single glyph, centred horizontally. */
export function glyphGeometry(char: keyof typeof GLYPHS, depth = 0.16): THREE.BufferGeometry {
  const glyph = GLYPHS[char]
  const shapes = toShape(glyph.polys, glyph.holes)
  const geos = shapes.map((shape) =>
    new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 1,
      curveSegments: 1,
    }),
  )
  const merged = mergeGeometries(geos.map((g) => g.toNonIndexed()))
  geos.forEach((g) => g.dispose())
  if (!merged) throw new Error('glyph geometry failed')
  merged.translate(-glyph.width / 2, 0, 0)
  merged.computeVertexNormals()
  merged.computeBoundingBox()
  return merged
}

/** All glyphs of EVEAR in one geometry, centred on the origin. */
export function wordmarkGeometry(depth = 0.16): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = []
  let x = -WORDMARK_WIDTH / 2
  WORDMARK.split('').forEach((ch) => {
    const glyph = GLYPHS[ch as 'E']
    if (!glyph) return
    const geo = glyphGeometry(ch as 'E', depth)
    geo.translate(x + glyph.width / 2, -0.5, 0)
    parts.push(geo)
    x += glyph.width + TRACK
  })
  return parts
}

/** Closed outline curves of the wordmark, for the thread to trace. */
export function wordmarkContours(): { points: THREE.Vector3[]; order: number }[] {
  const contours: { points: THREE.Vector3[]; order: number }[] = []
  let x = -WORDMARK_WIDTH / 2
  let order = 0
  WORDMARK.split('').forEach((ch) => {
    const glyph = GLYPHS[ch as 'E']
    if (!glyph) return
    ;[...glyph.polys, ...glyph.holes].forEach((poly) => {
      contours.push({
        order: order++,
        points: poly.map(([px, py]) => new THREE.Vector3(px + x, py - 0.5, 0.08)),
      })
      contours[contours.length - 1].points.push(
        new THREE.Vector3(poly[0][0] + x, poly[0][1] - 0.5, 0.08),
      )
    })
    x += glyph.width + TRACK
  })
  return contours
}

/** A single metal thread that follows a closed contour. */
export function contourTube(points: THREE.Vector3[], radius = 0.008): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.08)
  const geo = new THREE.TubeGeometry(curve, Math.max(48, points.length * 8), radius, 6, true)
  return geo
}

type TrimMaterial = THREE.MeshStandardMaterial & {
  userData: { uniforms: { uProgress: { value: number } } }
}

/** Standard material that reveals a tube from its start with a progress uniform. */
export function createTrimMaterial(color: THREE.ColorRepresentation, metalness = 0.7): TrimMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.28,
    metalness,
  }) as TrimMaterial
  const uniforms = { uProgress: { value: 0 } }
  mat.userData = { uniforms }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uProgress = uniforms.uProgress
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vAlong;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlong = uv.x;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vAlong;\nuniform float uProgress;',
      )
      .replace(
        '#include <clipping_planes_fragment>',
        'if (vAlong > uProgress) discard;\n#include <clipping_planes_fragment>',
      )
  }
  mat.customProgramCacheKey = () => 'evear-trim'
  return mat
}

export const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1)
export const smooth = (edge0: number, edge1: number, x: number) => {
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}
export const range = (v: number, a: number, b: number) => clamp01((v - a) / (b - a))
