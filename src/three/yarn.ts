import * as THREE from 'three'

let twistedYarnNormal: THREE.CanvasTexture | null = null
let twistedYarnRoughness: THREE.CanvasTexture | null = null
const twistedYarnAlbedoCache = new Map<string, THREE.CanvasTexture>()

function periodicNoise(x: number, y: number, period: number, seed: number): number {
  const wx = ((x % period) + period) % period
  const wy = ((y % period) + period) % period
  let h = (wx * 374761393 + wy * 668265263 + seed * 1442695041) | 0
  h = ((h ^ (h >>> 13)) * 1274126177) | 0
  h = h ^ (h >>> 16)
  return (h >>> 0) / 4294967296 - 0.5
}

function buildTwistedHeightfield(size: number): Float32Array {
  const data = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    const v = (y / size) * Math.PI * 2
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2
      // Sharp diagonal S-twist primary grooves + micro multi-filament strand furrows
      const primary = Math.pow(0.5 + 0.5 * Math.cos(u * 6 + v * 3), 0.72)
      const secondary = 0.5 + 0.5 * Math.cos(u * 12 + v * 6 + 0.8)
      const micro = 0.5 + 0.5 * Math.cos(u * 24 + v * 12)
      const slub = periodicNoise(x, y, size, 5147) * 0.065
      data[y * size + x] = Math.min(
        1,
        Math.max(0, primary * 0.62 + secondary * 0.24 + micro * 0.14 + slub),
      )
    }
  }
  return data
}

/**
 * 512×512 procedural S-twist normal map for multi-filament luxury silk yarn.
 */
export function getTwistedYarnNormal(): THREE.CanvasTexture {
  if (twistedYarnNormal) return twistedYarnNormal
  const size = 512
  const heights = buildTwistedHeightfield(size)

  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(size, size)

  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size
    const wy = ((y % size) + size) % size
    return heights[wy * size + wx]
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = sample(x + 1, y) - sample(x - 1, y)
      const dy = sample(x, y + 1) - sample(x, y - 1)
      const nx = -dx * 2.85
      const ny = -dy * 2.85
      const nz = 1.0
      const len = Math.hypot(nx, ny, nz)
      const i = (y * size + x) * 4
      img.data[i] = Math.round(((nx / len) * 0.5 + 0.5) * 255)
      img.data[i + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255)
      img.data[i + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255)
      img.data[i + 3] = 255
    }
  }

  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(42, 2)
  tex.anisotropy = 16
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  twistedYarnNormal = tex
  return tex
}

/**
 * 512×512 anisotropic gloss roughness map along twisted silk ply crests:
 * ~0.24 on mercerized silk crests, ~0.72 in filament valleys.
 */
export function getTwistedYarnRoughness(): THREE.CanvasTexture {
  if (twistedYarnRoughness) return twistedYarnRoughness
  const size = 512
  const heights = buildTwistedHeightfield(size)

  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(size, size)

  for (let i = 0; i < size * size; i++) {
    const h = heights[i]
    const r = 0.72 - h * (0.72 - 0.24)
    const byte = Math.min(255, Math.max(0, Math.round(r * 255)))
    const p = i * 4
    img.data[p] = byte
    img.data[p + 1] = byte
    img.data[p + 2] = byte
    img.data[p + 3] = 255
  }

  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(42, 2)
  tex.anisotropy = 16
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  twistedYarnRoughness = tex
  return tex
}

/**
 * 512×512 spun-fibre albedo striation map blending baseHex and highlightHex.
 */
export function getTwistedYarnAlbedo(
  baseHex = '#E2C28B',
  highlightHex = '#F5F1E8',
): THREE.CanvasTexture {
  const key = `${baseHex}|${highlightHex}`
  const existing = twistedYarnAlbedoCache.get(key)
  if (existing) return existing

  const size = 512
  const base = new THREE.Color(baseHex)
  const hi = new THREE.Color(highlightHex)
  const heights = buildTwistedHeightfield(size)

  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(size, size)

  for (let y = 0; y < size; y++) {
    const v = (y / size) * Math.PI * 2
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2
      const idx = y * size + x
      const striation = 0.5 + 0.5 * Math.cos(u * 18 + v * 9)
      const t = Math.min(1, Math.max(0, heights[idx] * 0.65 + striation * 0.35))
      const r = base.r + (hi.r - base.r) * t
      const g = base.g + (hi.g - base.g) * t
      const b = base.b + (hi.b - base.b) * t
      const p = idx * 4
      img.data[p] = Math.round(Math.pow(r, 1 / 2.2) * 255)
      img.data[p + 1] = Math.round(Math.pow(g, 1 / 2.2) * 255)
      img.data[p + 2] = Math.round(Math.pow(b, 1 / 2.2) * 255)
      img.data[p + 3] = 255
    }
  }

  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(42, 2)
  tex.anisotropy = 16
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  twistedYarnAlbedoCache.set(key, tex)
  return tex
}

export type BraidedYarnOptions = {
  curve: THREE.CatmullRomCurve3
  tubularSegments?: number
  radialSegments?: number
  baseRadius?: number
  twists?: number
  primaryPlies?: number
  whisperPlies?: number
  taperStart?: number
  taperEnd?: number
  plyColors?: string[]
  whisperColors?: string[]
}

// 6 fine silky intertwined plies: 2 warm champagne-gold, 2 luminous ivory, 2 cool silver-pearl
const DEFAULT_PLY_COLORS = [
  '#E2C28B',
  '#F5F1E8',
  '#B8CADC',
  '#D8B57C',
  '#EDE6D8',
  '#CBD8E6',
]
const DEFAULT_WHISPER_COLORS = ['#F5E6C8', '#DCE8F6']

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / Math.max(edge1 - edge0, 1e-6)))
  return t * t * (3 - 2 * t)
}

/**
 * Computes twist-free Bishop parallel-transport frames along a 3D curve so
 * helical plies orbit cleanly through S-curve inflections without flipping.
 */
function computeBishopFrames(curve: THREE.CatmullRomCurve3, segments: number) {
  const points: THREE.Vector3[] = []
  const tangents: THREE.Vector3[] = []
  const normals: THREE.Vector3[] = []
  const binormals: THREE.Vector3[] = []

  for (let i = 0; i <= segments; i++) {
    const u = i / segments
    points.push(curve.getPointAt(u))
    tangents.push(curve.getTangentAt(u).normalize())
  }

  const t0 = tangents[0]
  const up = Math.abs(t0.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
  const n0 = new THREE.Vector3().crossVectors(up, t0).normalize()
  const b0 = new THREE.Vector3().crossVectors(t0, n0).normalize()
  normals.push(n0)
  binormals.push(b0)

  const axis = new THREE.Vector3()
  const q = new THREE.Quaternion()

  for (let i = 1; i <= segments; i++) {
    const prevT = tangents[i - 1]
    const currT = tangents[i]
    const prevN = normals[i - 1]
    axis.crossVectors(prevT, currT)
    const sinA = axis.length()
    const nextN = prevN.clone()
    if (sinA > 1e-6) {
      axis.divideScalar(sinA)
      const angle = Math.atan2(sinA, THREE.MathUtils.clamp(prevT.dot(currT), -1, 1))
      q.setFromAxisAngle(axis, angle)
      nextN.applyQuaternion(q).normalize()
    }
    nextN.addScaledVector(currT, -nextN.dot(currT)).normalize()
    const nextB = new THREE.Vector3().crossVectors(currT, nextN).normalize()
    normals.push(nextN)
    binormals.push(nextB)
  }

  return { points, tangents, normals, binormals }
}

/**
 * Builds a single-draw-call merged couture multi-filament braided silk yarn geometry.
 * Merges `primaryPlies` (default 6) fine intertwined plies + `whisperPlies` (default 2)
 * whisper-fine (~0.0045) companion filaments sweeping in wide graceful organic arcs.
 */
export function buildBraidedYarnGeometry({
  curve,
  tubularSegments = 260,
  radialSegments = 8,
  baseRadius = 0.021,
  twists = 30,
  primaryPlies = 6,
  whisperPlies = 2,
  taperStart = 0.03,
  taperEnd = 0.06,
  plyColors = DEFAULT_PLY_COLORS,
  whisperColors = DEFAULT_WHISPER_COLORS,
}: BraidedYarnOptions): THREE.BufferGeometry {
  const { points, tangents, normals, binormals } = computeBishopFrames(curve, tubularSegments)

  type StrandSpec = {
    orbitMult: number
    plyRadiusMult: number
    twistMult: number
    phaseOffset: number
    waveAmp: number
    waveFreq: number
    color: THREE.Color
  }

  const strands: StrandSpec[] = []

  for (let p = 0; p < primaryPlies; p++) {
    strands.push({
      orbitMult: 0.62,
      plyRadiusMult: 0.34,
      twistMult: 1.0,
      phaseOffset: (p / primaryPlies) * Math.PI * 2,
      waveAmp: 0.14,
      waveFreq: 3.0 + p * 0.55,
      color: new THREE.Color(plyColors[p % plyColors.length]),
    })
  }

  // 2 whisper-fine luminous companion micro-filaments sweeping in wide organic arcs
  for (let w = 0; w < whisperPlies; w++) {
    strands.push({
      orbitMult: 1.68,
      plyRadiusMult: 0.115,
      twistMult: 0.34,
      phaseOffset: (w / Math.max(1, whisperPlies)) * Math.PI * 2 + 0.85,
      waveAmp: 0.44,
      waveFreq: 2.2 + w * 0.85,
      color: new THREE.Color(whisperColors[w % whisperColors.length]),
    })
  }

  const ringsPerStrand = tubularSegments + 1
  const vertsPerRing = radialSegments + 1
  const vertsPerStrand = ringsPerStrand * vertsPerRing
  const totalVerts = strands.length * vertsPerStrand
  const indicesPerStrand = tubularSegments * radialSegments * 6
  const totalIndices = strands.length * indicesPerStrand

  const positions = new Float32Array(totalVerts * 3)
  const normArr = new Float32Array(totalVerts * 3)
  const uvs = new Float32Array(totalVerts * 2)
  const colors = new Float32Array(totalVerts * 3)
  const centers = new Float32Array(totalVerts * 3)
  const along = new Float32Array(totalVerts)
  const indices = new Uint32Array(totalIndices)

  const plyCenters: THREE.Vector3[] = Array.from({ length: ringsPerStrand }, () => new THREE.Vector3())
  const plyTangents: THREE.Vector3[] = Array.from({ length: ringsPerStrand }, () => new THREE.Vector3())
  const ringN = new THREE.Vector3()
  const ringB = new THREE.Vector3()
  const vPos = new THREE.Vector3()
  const vNorm = new THREE.Vector3()

  let vOffset = 0
  let iOffset = 0

  for (let sIdx = 0; sIdx < strands.length; sIdx++) {
    const spec = strands[sIdx]
    const baseVertex = vOffset

    for (let i = 0; i <= tubularSegments; i++) {
      const u = i / tubularSegments
      const envStart = taperStart > 0 ? smoothstep(0, taperStart, u) : 1
      const envEnd = taperEnd > 0 ? 1 - smoothstep(1 - taperEnd, 1, u) : 1
      const env = Math.max(0.05, envStart * envEnd)

      const wave = 1 + spec.waveAmp * Math.sin(u * Math.PI * 2 * spec.waveFreq + spec.phaseOffset)
      const orbitR = baseRadius * spec.orbitMult * env * wave
      const theta = u * twists * spec.twistMult * Math.PI * 2 + spec.phaseOffset

      const c = points[i]
      const n = normals[i]
      const b = binormals[i]
      const cosT = Math.cos(theta)
      const sinT = Math.sin(theta)

      plyCenters[i].set(
        c.x + (n.x * cosT + b.x * sinT) * orbitR,
        c.y + (n.y * cosT + b.y * sinT) * orbitR,
        c.z + (n.z * cosT + b.z * sinT) * orbitR,
      )
    }

    for (let i = 0; i <= tubularSegments; i++) {
      const prev = plyCenters[Math.max(0, i - 1)]
      const next = plyCenters[Math.min(tubularSegments, i + 1)]
      plyTangents[i].subVectors(next, prev)
      if (plyTangents[i].lengthSq() < 1e-10) {
        plyTangents[i].copy(tangents[i])
      } else {
        plyTangents[i].normalize()
      }
    }

    for (let i = 0; i <= tubularSegments; i++) {
      const u = i / tubularSegments
      const envStart = taperStart > 0 ? smoothstep(0, taperStart, u) : 1
      const envEnd = taperEnd > 0 ? 1 - smoothstep(1 - taperEnd, 1, u) : 1
      const env = Math.max(0.035, envStart * envEnd)
      const rPly = baseRadius * spec.plyRadiusMult * env

      const pt = plyCenters[i]
      const centerPt = points[i]
      const ptT = plyTangents[i]

      ringN.copy(normals[i]).addScaledVector(ptT, -normals[i].dot(ptT))
      if (ringN.lengthSq() < 1e-6) {
        ringN.copy(binormals[i]).addScaledVector(ptT, -binormals[i].dot(ptT))
      }
      ringN.normalize()
      ringB.crossVectors(ptT, ringN).normalize()

      for (let j = 0; j <= radialSegments; j++) {
        const v = j / radialSegments
        const phi = v * Math.PI * 2
        const cosP = Math.cos(phi)
        const sinP = Math.sin(phi)

        vNorm.set(
          ringN.x * cosP + ringB.x * sinP,
          ringN.y * cosP + ringB.y * sinP,
          ringN.z * cosP + ringB.z * sinP,
        ).normalize()

        vPos.set(
          pt.x + vNorm.x * rPly,
          pt.y + vNorm.y * rPly,
          pt.z + vNorm.z * rPly,
        )

        const idx3 = vOffset * 3
        const idx2 = vOffset * 2

        positions[idx3] = vPos.x
        positions[idx3 + 1] = vPos.y
        positions[idx3 + 2] = vPos.z

        normArr[idx3] = vNorm.x
        normArr[idx3 + 1] = vNorm.y
        normArr[idx3 + 2] = vNorm.z

        centers[idx3] = centerPt.x
        centers[idx3 + 1] = centerPt.y
        centers[idx3 + 2] = centerPt.z

        uvs[idx2] = u
        uvs[idx2 + 1] = v

        colors[idx3] = spec.color.r
        colors[idx3 + 1] = spec.color.g
        colors[idx3 + 2] = spec.color.b

        along[vOffset] = u
        vOffset++
      }
    }

    for (let i = 0; i < tubularSegments; i++) {
      for (let j = 0; j < radialSegments; j++) {
        const a = baseVertex + i * vertsPerRing + j
        const b = baseVertex + (i + 1) * vertsPerRing + j
        const c = baseVertex + (i + 1) * vertsPerRing + (j + 1)
        const d = baseVertex + i * vertsPerRing + (j + 1)

        indices[iOffset++] = a
        indices[iOffset++] = b
        indices[iOffset++] = d
        indices[iOffset++] = b
        indices[iOffset++] = c
        indices[iOffset++] = d
      }
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.setAttribute('aCenter', new THREE.BufferAttribute(centers, 3))
  geo.setAttribute('aAlong', new THREE.BufferAttribute(along, 1))
  geo.setIndex(new THREE.BufferAttribute(indices, 1))
  geo.computeBoundingSphere()
  return geo
}

export type BraidedYarnMaterialOptions = {
  initialDraw?: number
  initialTail?: number
  normalScale?: number
  albedoBaseHex?: string
  albedoHighlightHex?: string
  sheenColorHex?: string
  rimWarmHex?: string
  rimCoolHex?: string
  rimIntensity?: number
  cacheKeySuffix?: string
}

/**
 * Merges multiple `buildBraidedYarnGeometry()` outputs (including custom `aCenter`,
 * `aAlong`, `color` attributes) into a single draw-call `BufferGeometry` and disposes
 * the temporary source geometries.
 */
export function mergeBraidedGeometries(
  geos: THREE.BufferGeometry[],
): THREE.BufferGeometry {
  if (geos.length === 1) return geos[0]

  let totalVerts = 0
  let totalIndices = 0
  for (let i = 0; i < geos.length; i++) {
    totalVerts += geos[i].attributes.position.count
    totalIndices += geos[i].index ? geos[i].index!.count : 0
  }

  const positions = new Float32Array(totalVerts * 3)
  const normals = new Float32Array(totalVerts * 3)
  const uvs = new Float32Array(totalVerts * 2)
  const colors = new Float32Array(totalVerts * 3)
  const centers = new Float32Array(totalVerts * 3)
  const along = new Float32Array(totalVerts)
  const indices = new Uint32Array(totalIndices)

  let vOffset = 0
  let iOffset = 0

  for (let gIdx = 0; gIdx < geos.length; gIdx++) {
    const g = geos[gIdx]
    const vCount = g.attributes.position.count

    positions.set(g.attributes.position.array as Float32Array, vOffset * 3)
    normals.set(g.attributes.normal.array as Float32Array, vOffset * 3)
    uvs.set(g.attributes.uv.array as Float32Array, vOffset * 2)
    colors.set(g.attributes.color.array as Float32Array, vOffset * 3)
    centers.set(g.attributes.aCenter.array as Float32Array, vOffset * 3)
    along.set(g.attributes.aAlong.array as Float32Array, vOffset)

    const srcIdx = g.index!.array
    for (let k = 0; k < srcIdx.length; k++) {
      indices[iOffset + k] = srcIdx[k] + vOffset
    }

    vOffset += vCount
    iOffset += srcIdx.length
    g.dispose()
  }

  const merged = new THREE.BufferGeometry()
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  merged.setAttribute('aCenter', new THREE.BufferAttribute(centers, 3))
  merged.setAttribute('aAlong', new THREE.BufferAttribute(along, 1))
  merged.setIndex(new THREE.BufferAttribute(indices, 1))
  merged.computeBoundingSphere()
  return merged
}

/**
 * Strictly opaque (`transparent: false`, `depthWrite: true`) couture silk yarn material.
 * Reveal and exit glide use `uDraw` (head) and `uTail` (tail) shader pinching so
 * leading and trailing tips taper to ultra-fine silk points with zero alpha ghosting.
 */
export function createBraidedYarnMaterial(options: BraidedYarnMaterialOptions = {}) {
  const {
    initialDraw = 1.0,
    initialTail = 0.0,
    normalScale = 0.92,
    albedoBaseHex = '#E2C28B',
    albedoHighlightHex = '#F5F1E8',
    sheenColorHex = '#FAF0DE',
    rimWarmHex = '#F5E6C8',
    rimCoolHex = '#DCE8F6',
    rimIntensity = 0.68,
    cacheKeySuffix = 'default',
  } = options

  const normalMap = getTwistedYarnNormal()
  const roughnessMap = getTwistedYarnRoughness()
  const albedoMap = getTwistedYarnAlbedo(albedoBaseHex, albedoHighlightHex)

  const uniforms = {
    uDraw: { value: initialDraw },
    uTail: { value: initialTail },
    uRimWarm: { value: new THREE.Color(rimWarmHex) },
    uRimCool: { value: new THREE.Color(rimCoolHex) },
    uRimIntensity: { value: rimIntensity },
  }

  const material = new THREE.MeshPhysicalMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    map: albedoMap,
    normalMap,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughnessMap,
    roughness: 1.0,
    metalness: 0.18,
    sheen: 0.72,
    sheenRoughness: 0.28,
    sheenColor: new THREE.Color(sheenColorHex),
    envMapIntensity: 1.32,
    transparent: false,
    depthWrite: true,
  })

  material.userData.uniforms = uniforms
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDraw = uniforms.uDraw
    shader.uniforms.uTail = uniforms.uTail
    shader.uniforms.uRimWarm = uniforms.uRimWarm
    shader.uniforms.uRimCool = uniforms.uRimCool
    shader.uniforms.uRimIntensity = uniforms.uRimIntensity

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 aCenter;
attribute float aAlong;
uniform float uDraw;
uniform float uTail;
varying float vAlong;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vAlong = aAlong;
float headPinch = 1.0 - smoothstep(max(0.0, uDraw - 0.065), max(0.0001, uDraw), vAlong);
float tailPinch = (uTail <= 0.0001) ? 1.0 : smoothstep(uTail, min(1.0, uTail + 0.065), vAlong);
float tipPinch = headPinch * tailPinch;
transformed = mix(aCenter, transformed, tipPinch);`,
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vAlong;
uniform float uDraw;
uniform float uTail;
uniform vec3 uRimWarm;
uniform vec3 uRimCool;
uniform float uRimIntensity;`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `if (vAlong > uDraw || vAlong < uTail) discard;
#include <clipping_planes_fragment>`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
vec3 yarnViewDir = normalize(vViewPosition);
float fresnel = pow(1.0 - clamp(abs(dot(normal, yarnViewDir)), 0.0, 1.0), 2.4);
float tipGlow = smoothstep(max(0.0, uDraw - 0.08), max(0.0001, uDraw), vAlong);
vec3 rimTint = mix(uRimCool, uRimWarm, 0.55 + 0.45 * clamp(normal.x * 0.5 + 0.5, 0.0, 1.0));
totalEmissiveRadiance += rimTint * fresnel * (uRimIntensity + tipGlow * 0.4);`,
      )
  }
  material.customProgramCacheKey = () => `ever-braided-yarn-v2-${cacheKeySuffix}`

  const depthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
  })
  depthMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uDraw = uniforms.uDraw
    shader.uniforms.uTail = uniforms.uTail
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 aCenter;
attribute float aAlong;
uniform float uDraw;
uniform float uTail;
varying float vAlong;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vAlong = aAlong;
float headPinch = 1.0 - smoothstep(max(0.0, uDraw - 0.065), max(0.0001, uDraw), vAlong);
float tailPinch = (uTail <= 0.0001) ? 1.0 : smoothstep(uTail, min(1.0, uTail + 0.065), vAlong);
transformed = mix(aCenter, transformed, headPinch * tailPinch);`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vAlong;
uniform float uDraw;
uniform float uTail;`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `if (vAlong > uDraw || vAlong < uTail) discard;
#include <clipping_planes_fragment>`,
      )
  }
  depthMaterial.customProgramCacheKey = () => `ever-braided-yarn-depth-v2-${cacheKeySuffix}`

  return { material, depthMaterial, uniforms }
}

export function disposeYarnTextures() {
  twistedYarnNormal?.dispose()
  twistedYarnRoughness?.dispose()
  twistedYarnAlbedoCache.forEach((tex) => tex.dispose())
  twistedYarnNormal = null
  twistedYarnRoughness = null
  twistedYarnAlbedoCache.clear()
}
