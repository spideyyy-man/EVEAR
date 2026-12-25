import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * Geometric letterform builders for EVEAR (legacy scenes) and EVER (Scene 02).
 * Every glyph is defined in a 1em height box, y up.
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
  [
    [0, 0],
    [0.17, 0],
    [0.17, 1],
    [0, 1],
  ],
  [
    [0.05, 0.44],
    [0.58, 0.44],
    [0.58, 1],
    [0.05, 1],
  ],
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

export const WORDMARK_WIDTH =
  WORDMARK.split('').reduce((acc, ch) => acc + (GLYPHS[ch as 'E']?.width ?? 0.6) + TRACK, 0) - TRACK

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
  const merged = mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)))
  geos.forEach((g) => g.dispose())
  if (!merged) throw new Error('glyph geometry failed')
  merged.translate(-glyph.width / 2, 0, 0)
  merged.computeVertexNormals()
  merged.computeBoundingBox()
  return merged
}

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

/* ------------------------------------------------------------------ */
/*  Refined architectural EVER wordmark for Scene 02                   */
/* ------------------------------------------------------------------ */

function createArchitecturalEShape(): THREE.Shape {
  const w = 0.5
  const midW = 0.4
  const s = 0.098 // architectural vertical stem
  const b = 0.068 // crisp slender horizontal bars

  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  shape.lineTo(w, 0)
  shape.lineTo(w, b)
  shape.lineTo(s, b)
  shape.lineTo(s, 0.5 - b * 0.5)
  shape.lineTo(midW, 0.5 - b * 0.5)
  shape.lineTo(midW, 0.5 + b * 0.5)
  shape.lineTo(s, 0.5 + b * 0.5)
  shape.lineTo(s, 1 - b)
  shape.lineTo(w, 1 - b)
  shape.lineTo(w, 1)
  shape.lineTo(0, 1)
  shape.closePath()
  return shape
}

function createArchitecturalVShape(): THREE.Shape {
  const w = 0.58
  const s = 0.098
  const apexHalf = 0.046
  const cx = w / 2

  const shape = new THREE.Shape()
  shape.moveTo(0, 1)
  shape.lineTo(s, 1)
  shape.quadraticCurveTo(s + (cx - s) * 0.48, 0.56, cx, 0.148)
  shape.quadraticCurveTo(w - s - (cx - s) * 0.48, 0.56, w - s, 1)
  shape.lineTo(w, 1)
  shape.quadraticCurveTo(w - 0.105, 0.5, cx + apexHalf, 0)
  shape.lineTo(cx - apexHalf, 0)
  shape.quadraticCurveTo(0.105, 0.5, 0, 1)
  shape.closePath()
  return shape
}

function createArchitecturalRShape(): THREE.Shape {
  const s = 0.098
  const b = 0.068
  const bowlRight = 0.56
  const waistY = 0.47

  const shape = new THREE.Shape()
  shape.moveTo(0, 0)
  shape.lineTo(s, 0)
  shape.lineTo(s, waistY)
  shape.lineTo(0.255, waistY)
  shape.quadraticCurveTo(0.39, 0.24, 0.5, 0)
  shape.lineTo(0.62, 0)
  shape.quadraticCurveTo(0.495, 0.26, 0.37, waistY + 0.02)
  shape.bezierCurveTo(bowlRight + 0.03, waistY + 0.07, bowlRight + 0.03, 1.0, 0.32, 1.0)
  shape.lineTo(0, 1.0)
  shape.closePath()

  const hole = new THREE.Path()
  hole.moveTo(s, waistY + b)
  hole.lineTo(0.31, waistY + b)
  hole.bezierCurveTo(
    bowlRight - s * 0.85,
    waistY + b,
    bowlRight - s * 0.85,
    1 - b,
    0.31,
    1 - b,
  )
  hole.lineTo(s, 1 - b)
  hole.closePath()
  shape.holes.push(hole)

  return shape
}

/**
 * Builds the 3D architectural EVER wordmark centered around (0, 0, 0) in X/Y.
 * Returns individual glyph geometries, dimensions, and the lower-right R
 * terminal point where the outgoing bronze thread emerges.
 */
export function buildEverLogo(depth = 0.16): {
  parts: THREE.BufferGeometry[]
  width: number
  height: number
  rTerminal: THREE.Vector3
} {
  const spec: { shape: () => THREE.Shape; width: number }[] = [
    { shape: createArchitecturalEShape, width: 0.5 },
    { shape: createArchitecturalVShape, width: 0.58 },
    { shape: createArchitecturalEShape, width: 0.5 },
    { shape: createArchitecturalRShape, width: 0.62 },
  ]
  const track = 0.28
  const totalWidth = spec.reduce((acc, g) => acc + g.width + track, 0) - track

  const bevelSize = 0.016
  const extrudeOpts: THREE.ExtrudeGeometryOptions = {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.026,
    bevelSize,
    bevelSegments: 6,
    curveSegments: 40,
  }

  const parts: THREE.BufferGeometry[] = []
  let x = -totalWidth / 2
  spec.forEach((item) => {
    const geo = new THREE.ExtrudeGeometry(item.shape(), extrudeOpts)
    geo.translate(x, -0.5, -depth / 2)
    geo.computeVertexNormals()
    geo.computeBoundingBox()
    parts.push(geo)
    x += item.width + track
  })

  // Lower-right foot of R in local wordmark space
  const rTerminal = new THREE.Vector3(totalWidth / 2 - 0.015, -0.5 - bevelSize * 0.5, 0.02)

  return {
    parts,
    width: totalWidth + bevelSize * 2,
    height: 1.0 + bevelSize * 2,
    rTerminal,
  }
}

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

export function contourTube(points: THREE.Vector3[], radius = 0.008): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.08)
  return new THREE.TubeGeometry(curve, Math.max(48, points.length * 8), radius, 6, true)
}

type TrimMaterial = THREE.MeshStandardMaterial & {
  userData: { uniforms: { uProgress: { value: number } } }
}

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
