import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import {
  CLOTH_CENTER_Y_WEAVE,
  CLOTH_HEIGHT,
  CLOTH_WIDTH,
  clothDrapeOffset,
} from '../../lib/cloth'
import { clamp01, easeCamera, view } from '../../lib/scenes'
import { dye } from '../air'
import { DYE_GAIN, createTwillMaterial } from '../fabricMaterial'
import { useNarrowView } from '../useNarrowView'
import {
  buildBraidedYarnGeometry,
  createBraidedYarnMaterial,
  getTwistedYarnAlbedo,
  getTwistedYarnNormal,
  getTwistedYarnRoughness,
  mergeBraidedGeometries,
} from '../yarn'

const STRAND_COUNT = 18
const LOOM_SPAN = 2.86
const STRAND_SPACING = LOOM_SPAN / (STRAND_COUNT - 1)
const STRAND_LENGTH = 3.56
const WEAVE_AMP = 0.024

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / Math.max(edge1 - edge0, 1e-6)))
  return t * t * (3 - 2 * t)
}

/**
 * Builds a true 3-ply helically twisted sinusoidal over-under strand template
 * running along local X (`-STRAND_LENGTH/2 .. +STRAND_LENGTH/2`) with `aCenter`
 * and `aAlong` attributes for smooth instanced tip-pinch reveal.
 */
function buildTwistedWeaveStrandTemplate(): THREE.BufferGeometry {
  const plies = 3
  const tubularSegments = 144
  const radialSegments = 7
  const twists = 30
  const orbitR = 0.0155
  const plyR = 0.0135

  const ringsPerPly = tubularSegments + 1
  const vertsPerRing = radialSegments + 1
  const vertsPerPly = ringsPerPly * vertsPerRing
  const totalVerts = plies * vertsPerPly
  const totalIndices = plies * tubularSegments * radialSegments * 6

  const positions = new Float32Array(totalVerts * 3)
  const normals = new Float32Array(totalVerts * 3)
  const uvs = new Float32Array(totalVerts * 2)
  const centers = new Float32Array(totalVerts * 3)
  const along = new Float32Array(totalVerts)
  const indices = new Uint32Array(totalIndices)

  const spinePts: THREE.Vector3[] = []
  const spineTans: THREE.Vector3[] = []
  const spineNorms: THREE.Vector3[] = []
  const spineBins: THREE.Vector3[] = []

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments
    const x = (u - 0.5) * STRAND_LENGTH
    const z = WEAVE_AMP * Math.cos((x / STRAND_SPACING + 0.5) * Math.PI)
    spinePts.push(new THREE.Vector3(x, 0, z))
  }

  for (let i = 0; i <= tubularSegments; i++) {
    const prev = spinePts[Math.max(0, i - 1)]
    const next = spinePts[Math.min(tubularSegments, i + 1)]
    const tan = new THREE.Vector3().subVectors(next, prev).normalize()
    const bin = new THREE.Vector3(0, 1, 0)
    const nrm = new THREE.Vector3().crossVectors(bin, tan).normalize()
    spineTans.push(tan)
    spineNorms.push(nrm)
    spineBins.push(bin)
  }

  const plyCenters: THREE.Vector3[] = Array.from({ length: ringsPerPly }, () => new THREE.Vector3())
  const plyTans: THREE.Vector3[] = Array.from({ length: ringsPerPly }, () => new THREE.Vector3())
  const ringN = new THREE.Vector3()
  const ringB = new THREE.Vector3()
  const vNorm = new THREE.Vector3()

  let vOffset = 0
  let iOffset = 0

  for (let p = 0; p < plies; p++) {
    const baseVertex = vOffset
    const phase = (p / plies) * Math.PI * 2

    for (let i = 0; i <= tubularSegments; i++) {
      const u = i / tubularSegments
      const env = Math.max(0.08, smoothstep(0, 0.03, u) * (1 - smoothstep(0.97, 1, u)))
      const theta = u * twists * Math.PI * 2 + phase
      const c = spinePts[i]
      const n = spineNorms[i]
      const b = spineBins[i]
      const cosT = Math.cos(theta)
      const sinT = Math.sin(theta)
      plyCenters[i].set(
        c.x + (n.x * cosT + b.x * sinT) * orbitR * env,
        c.y + (n.y * cosT + b.y * sinT) * orbitR * env,
        c.z + (n.z * cosT + b.z * sinT) * orbitR * env,
      )
    }

    for (let i = 0; i <= tubularSegments; i++) {
      const prev = plyCenters[Math.max(0, i - 1)]
      const next = plyCenters[Math.min(tubularSegments, i + 1)]
      plyTans[i].subVectors(next, prev)
      if (plyTans[i].lengthSq() < 1e-10) plyTans[i].copy(spineTans[i])
      else plyTans[i].normalize()
    }

    for (let i = 0; i <= tubularSegments; i++) {
      const u = i / tubularSegments
      const env = Math.max(0.08, smoothstep(0, 0.03, u) * (1 - smoothstep(0.97, 1, u)))
      const rPly = plyR * env
      const pt = plyCenters[i]
      const cPt = spinePts[i]
      const ptT = plyTans[i]

      ringN.copy(spineNorms[i]).addScaledVector(ptT, -spineNorms[i].dot(ptT))
      if (ringN.lengthSq() < 1e-6) {
        ringN.copy(spineBins[i]).addScaledVector(ptT, -spineBins[i].dot(ptT))
      }
      ringN.normalize()
      ringB.crossVectors(ptT, ringN).normalize()

      for (let j = 0; j <= radialSegments; j++) {
        const v = j / radialSegments
        const phi = v * Math.PI * 2
        const cosP = Math.cos(phi)
        const sinP = Math.sin(phi)

        vNorm
          .set(
            ringN.x * cosP + ringB.x * sinP,
            ringN.y * cosP + ringB.y * sinP,
            ringN.z * cosP + ringB.z * sinP,
          )
          .normalize()

        const idx3 = vOffset * 3
        const idx2 = vOffset * 2

        positions[idx3] = pt.x + vNorm.x * rPly
        positions[idx3 + 1] = pt.y + vNorm.y * rPly
        positions[idx3 + 2] = pt.z + vNorm.z * rPly

        normals[idx3] = vNorm.x
        normals[idx3 + 1] = vNorm.y
        normals[idx3 + 2] = vNorm.z

        centers[idx3] = cPt.x
        centers[idx3 + 1] = cPt.y
        centers[idx3 + 2] = cPt.z

        uvs[idx2] = u
        uvs[idx2 + 1] = v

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
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geo.setAttribute('aCenter', new THREE.BufferAttribute(centers, 3))
  geo.setAttribute('aAlong', new THREE.BufferAttribute(along, 1))
  geo.setIndex(new THREE.BufferAttribute(indices, 1))
  geo.computeBoundingSphere()
  return geo
}

/**
 * 100% opaque instanced multi-ply silk cord material with Fresnel grazing sheen
 * and continuous per-instance `aStrandReveal` needle-tip reveal.
 */
function createInstancedWeaveStrandMaterial(
  baseHex: string,
  highlightHex: string,
  sheenHex: string,
  cacheKey: string,
): THREE.MeshPhysicalMaterial {
  const normalMap = getTwistedYarnNormal()
  const roughnessMap = getTwistedYarnRoughness()
  const albedoMap = getTwistedYarnAlbedo(baseHex, highlightHex)

  const mat = new THREE.MeshPhysicalMaterial({
    color: '#FFFFFF',
    map: albedoMap,
    normalMap,
    normalScale: new THREE.Vector2(1.08, 1.08),
    roughnessMap,
    roughness: 0.92,
    metalness: 0.22,
    sheen: 0.82,
    sheenRoughness: 0.26,
    sheenColor: new THREE.Color(sheenHex),
    envMapIntensity: 1.38,
    transparent: false,
    depthWrite: true,
  })

  const uniforms = {
    uRimColor: { value: new THREE.Color(highlightHex) },
  }

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = uniforms.uRimColor

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 aCenter;
attribute float aAlong;
attribute float aStrandReveal;
varying float vAlong;
varying float vReveal;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vAlong = aAlong;
vReveal = aStrandReveal;
float headPinch = 1.0 - smoothstep(max(0.0, vReveal - 0.085), max(0.0001, vReveal), vAlong);
transformed = mix(aCenter, transformed, headPinch);`,
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vAlong;
varying float vReveal;
uniform vec3 uRimColor;`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `if (vReveal <= 0.002 || vAlong > vReveal) discard;
#include <clipping_planes_fragment>`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
vec3 strandViewDir = normalize(vViewPosition);
float fresnel = pow(1.0 - clamp(abs(dot(normal, strandViewDir)), 0.0, 1.0), 2.2);
float tipAccent = smoothstep(max(0.0, vReveal - 0.09), max(0.0001, vReveal), vAlong);
totalEmissiveRadiance += uRimColor * fresnel * (0.48 + tipAccent * 0.35);`,
      )
  }
  mat.customProgramCacheKey = () => `ever-weave-instanced-${cacheKey}`
  return mat
}

/**
 * Scene 02 — Thread & Weaving (`view.progress = 2.00..3.00`, <= 8 draw calls).
 *
 *   Stage 1 (0.00..0.30): Seamless incoming 6-ply silk chord from LetterArch fans
 *     into 8 hyperbolic 3D multi-ply curved silk ribbons (4 warm champagne + 4 cool
 *     silver-platinum) via opaque `uDraw`/`uTail` shader glide.
 *   Stage 2 (0.22..0.78): Monumental 45° diagonal macro 3-ply twisted weave
 *     rendered in 2 `InstancedMesh` draws (18 silver-graphite warp + 18 champagne-gold
 *     weft cords) with smooth over-under wave & per-instance `aStrandReveal`.
 *   Stage 3 (0.72..1.00): Strands tighten ~12% while the dark luxury diagonal twill
 *     cloth plane rises smoothly out of obsidian shadow behind the weave for a
 *     zero-jump opaque handoff into Scene 03 (`FabricScene`).
 */
export function ThreadScene() {
  const narrow = useNarrowView()
  const rootRef = useRef<THREE.Group>(null)
  const warmRibbonRef = useRef<THREE.Mesh>(null)
  const coolRibbonRef = useRef<THREE.Mesh>(null)
  const loomRef = useRef<THREE.Group>(null)
  const warpRef = useRef<THREE.InstancedMesh>(null)
  const weftRef = useRef<THREE.InstancedMesh>(null)
  const clothRef = useRef<THREE.Mesh>(null)
  const loomKeyCoolRef = useRef<THREE.DirectionalLight>(null)
  const loomKeyWarmRef = useRef<THREE.DirectionalLight>(null)
  const clothKeyRef = useRef<THREE.DirectionalLight>(null)
  const clothRimRef = useRef<THREE.DirectionalLight>(null)
  const prevClothFold = useRef(-1)


  // Stage 1: 8 sweeping hyperbolic 3D multi-ply ribbons crossing boldly across center-diagonal
  const { warmRibbonGeo, coolRibbonGeo } = useMemo(() => {
    const baseScale = narrow ? 0.64 : 0.96
    const entryA = new THREE.Vector3(2.38 * baseScale, -0.3 * baseScale + 0.22, 1.85 * baseScale)
    const entryB = new THREE.Vector3(1.42 * baseScale, -0.2 * baseScale + 0.22, 0.28 * baseScale)
    const hub = new THREE.Vector3(0.74, 0.04, 0.16)

    const warmSpecs = [
      { mid: [0.16, 0.22, 0.32], far: [-0.62, -0.14, 0.22], end: [-1.85, -0.62, -0.06] },
      { mid: [0.24, -0.18, 0.36], far: [-0.52, 0.26, 0.2], end: [-1.72, 0.66, -0.04] },
      { mid: [0.08, 0.38, 0.28], far: [-0.88, 0.12, 0.18], end: [-2.18, -0.22, -0.08] },
      { mid: [0.32, -0.36, 0.26], far: [-0.28, -0.44, 0.24], end: [-1.36, 0.42, -0.04] },
    ] as const

    const coolSpecs = [
      { mid: [0.22, 0.08, 0.38], far: [-0.48, -0.32, 0.24], end: [-1.64, -0.78, -0.06] },
      { mid: [0.12, -0.26, 0.32], far: [-0.76, 0.06, 0.26], end: [-2.05, 0.36, -0.06] },
      { mid: [0.28, 0.34, 0.24], far: [-0.36, 0.44, 0.18], end: [-1.42, -0.46, -0.04] },
      { mid: [0.04, -0.04, 0.42], far: [-0.94, -0.24, 0.16], end: [-2.24, 0.08, -0.08] },
    ] as const

    const buildRibbon = (
      spec: { mid: readonly [number, number, number]; far: readonly [number, number, number]; end: readonly [number, number, number] },
      plyColors: string[],
      whisperColors: string[],
    ) => {
      const curve = new THREE.CatmullRomCurve3(
        [
          entryA.clone(),
          entryB.clone(),
          hub.clone(),
          new THREE.Vector3(...spec.mid),
          new THREE.Vector3(...spec.far),
          new THREE.Vector3(...spec.end),
        ],
        false,
        'centripetal',
        0.5,
      )
      return buildBraidedYarnGeometry({
        curve,
        tubularSegments: 160,
        radialSegments: 7,
        baseRadius: 0.0145,
        twists: 22,
        primaryPlies: 4,
        whisperPlies: 2,
        taperStart: 0.03,
        taperEnd: 0.05,
        plyColors,
        whisperColors,
      })
    }

    const warmGeos = warmSpecs.map((s) =>
      buildRibbon(
        s,
        ['#D8B782', '#F3E2C4', '#C8A876', '#E8CFA0'],
        ['#F5E6C8', '#D8B782'],
      ),
    )
    const coolGeos = coolSpecs.map((s) =>
      buildRibbon(
        s,
        ['#A6B8CA', '#DCE6F2', '#8E9EB0', '#C2D0DF'],
        ['#DCE6F2', '#A6B8CA'],
      ),
    )

    return {
      warmRibbonGeo: mergeBraidedGeometries(warmGeos),
      coolRibbonGeo: mergeBraidedGeometries(coolGeos),
    }
  }, [narrow])

  const warmRibbonMat = useMemo(
    () =>
      createBraidedYarnMaterial({
        initialDraw: 0.22,
        initialTail: 0,
        normalScale: 0.96,
        albedoBaseHex: '#D8B782',
        albedoHighlightHex: '#F3E2C4',
        sheenColorHex: '#F5E6C8',
        rimWarmHex: '#F5E6C8',
        rimCoolHex: '#E8CFA0',
        rimIntensity: 0.62,
        cacheKeySuffix: 'thread-warm-ribbons',
      }),
    [],
  )

  const coolRibbonMat = useMemo(
    () =>
      createBraidedYarnMaterial({
        initialDraw: 0.22,
        initialTail: 0,
        normalScale: 0.96,
        albedoBaseHex: '#A6B8CA',
        albedoHighlightHex: '#DCE6F2',
        sheenColorHex: '#E8F0FA',
        rimWarmHex: '#DCE6F2',
        rimCoolHex: '#A6B8CA',
        rimIntensity: 0.62,
        cacheKeySuffix: 'thread-cool-ribbons',
      }),
    [],
  )

  // Stage 2: 2 InstancedMesh geometries + per-instance reveal attributes
  const { warpGeo, weftGeo, warpRevealArr, weftRevealArr, warpRevealAttr, weftRevealAttr } =
    useMemo(() => {
      const baseTemplate = buildTwistedWeaveStrandTemplate()
      const wGeo = baseTemplate.clone()
      const fGeo = baseTemplate.clone()
      baseTemplate.dispose()

      const wArr = new Float32Array(STRAND_COUNT)
      const fArr = new Float32Array(STRAND_COUNT)
      const wAttr = new THREE.InstancedBufferAttribute(wArr, 1)
      wAttr.setUsage(THREE.DynamicDrawUsage)
      const fAttr = new THREE.InstancedBufferAttribute(fArr, 1)
      fAttr.setUsage(THREE.DynamicDrawUsage)

      wGeo.setAttribute('aStrandReveal', wAttr)
      fGeo.setAttribute('aStrandReveal', fAttr)

      return {
        warpGeo: wGeo,
        weftGeo: fGeo,
        warpRevealArr: wArr,
        weftRevealArr: fArr,
        warpRevealAttr: wAttr,
        weftRevealAttr: fAttr,
      }
    }, [])

  const warpMat = useMemo(
    () =>
      createInstancedWeaveStrandMaterial(
        '#8E9EB0',
        '#DCE6F2',
        '#DCE6F2',
        'warp-silver-graphite',
      ),
    [],
  )

  const weftMat = useMemo(
    () =>
      createInstancedWeaveStrandMaterial(
        '#C8A876',
        '#F3E2C4',
        '#F3E2C4',
        'weft-champagne-gold',
      ),
    [],
  )

  // Stage 3: Dark luxury diagonal twill backing plane matching FabricScene 1:1
  const clothGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(CLOTH_WIDTH, CLOTH_HEIGHT, 112, 72)
    geo.userData.rest = Float32Array.from(geo.attributes.position.array)
    return geo
  }, [])

  const clothMat = useMemo(createTwillMaterial, [])

  // Pre-allocated scratch transforms (zero per-frame allocations)
  const scratch = useMemo(
    () => ({
      mat: new THREE.Matrix4(),
      pos: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      scale: new THREE.Vector3(1, 1, 1),
      euler: new THREE.Euler(),
      drapeOffset: [0, 0, 0] as [number, number, number],
    }),
    [],
  )

  useEffect(() => {
    return () => {
      warmRibbonGeo.dispose()
      coolRibbonGeo.dispose()
      warmRibbonMat.material.dispose()
      warmRibbonMat.depthMaterial.dispose()
      coolRibbonMat.material.dispose()
      coolRibbonMat.depthMaterial.dispose()
      warpGeo.dispose()
      weftGeo.dispose()
      warpMat.dispose()
      weftMat.dispose()
      clothGeo.dispose()
      clothMat.dispose()
    }
  }, [
    warmRibbonGeo,
    coolRibbonGeo,
    warmRibbonMat,
    coolRibbonMat,
    warpGeo,
    weftGeo,
    warpMat,
    weftMat,
    clothGeo,
    clothMat,
  ])

  useFrame(() => {
    const raw = view.progress - 2.0
    const p = clamp01(raw)

    // 1. Stage 1 (0.00..0.44): Incoming silk chord fans boldly across center-diagonal and glides away
    const ribbonDraw = 0.22 + easeCamera(clamp01(p / 0.24)) * 0.78
    const ribbonTail = p > 0.26 ? easeCamera(clamp01((p - 0.26) / 0.18)) : 0.0
    warmRibbonMat.uniforms.uDraw.value = ribbonDraw
    warmRibbonMat.uniforms.uTail.value = ribbonTail
    coolRibbonMat.uniforms.uDraw.value = ribbonDraw
    coolRibbonMat.uniforms.uTail.value = ribbonTail
    const showRibbons = ribbonTail < 0.996
    if (warmRibbonRef.current) warmRibbonRef.current.visible = showRibbons
    if (coolRibbonRef.current) coolRibbonRef.current.visible = showRibbons

    // 2. Stage 2 & 3: 45deg Diagonal Macro Multi-Ply Loom (0.14..0.93)
    //    Strands tighten ~12% (0.72..0.84) and cleanly retract via aStrandReveal (0.80..0.93)
    //    before the dark twill cloth advances forward, guaranteeing ZERO Z-intersection.
    const compressK = easeCamera(clamp01((p - 0.72) / 0.14))
    const spacingScale = 1 - 0.12 * compressK
    const loomScale = 1 + 0.06 * compressK
    const loomLiftZ = 0.03 * easeCamera(clamp01((p - 0.8) / 0.13))

    if (loomRef.current) {
      loomRef.current.position.set(0, CLOTH_CENTER_Y_WEAVE, loomLiftZ)
      loomRef.current.rotation.set(-0.1, 0, Math.PI * 0.22)
      loomRef.current.scale.setScalar(loomScale)
    }

    const { mat, pos, quat, scale, euler, drapeOffset } = scratch
    const warpMesh = warpRef.current
    const weftMesh = weftRef.current

    if (warpMesh && weftMesh) {
      const showLoom = p >= 0.14 && p < 0.935
      warpMesh.visible = showLoom
      weftMesh.visible = showLoom

      if (showLoom) {
        const effSpacing = STRAND_SPACING * spacingScale

        // 18 Warp cords (cool silver-graphite): center-out sweep across frame (0.14..0.44)
        // then cleanly retract (0.80..0.93)
        for (let col = 0; col < STRAND_COUNT; col++) {
          const xCoord = (col - (STRAND_COUNT - 1) * 0.5) * effSpacing
          const centerDist = Math.abs(col - (STRAND_COUNT - 1) * 0.5) / ((STRAND_COUNT - 1) * 0.5)
          const start = 0.14 + centerDist * 0.16
          const enterReveal = easeCamera(clamp01((p - start) / 0.14))
          const exitStart = 0.8 + (1 - centerDist) * 0.04
          const exitRetract = p > exitStart ? easeCamera(clamp01((p - exitStart) / 0.09)) : 0
          warpRevealArr[col] = enterReveal * (1 - exitRetract)

          pos.set(xCoord, 0, 0)
          euler.set(col % 2 === 0 ? 0 : Math.PI, 0, Math.PI * 0.5)
          quat.setFromEuler(euler)
          scale.set(1, 1, 1)
          mat.compose(pos, quat, scale)
          warpMesh.setMatrixAt(col, mat)
        }
        warpMesh.instanceMatrix.needsUpdate = true
        warpRevealAttr.needsUpdate = true

        // 18 Weft cords (warm champagne-gold): weave over-under row by row (0.32..0.72)
        // then cleanly retract (0.80..0.93)
        for (let row = 0; row < STRAND_COUNT; row++) {
          const yCoord = (row - (STRAND_COUNT - 1) * 0.5) * effSpacing
          const rowFrac = row / (STRAND_COUNT - 1)
          const start = 0.32 + rowFrac * 0.24
          const enterReveal = easeCamera(clamp01((p - start) / 0.16))
          const exitStart = 0.8 + Math.abs(rowFrac - 0.5) * 0.06
          const exitRetract = p > exitStart ? easeCamera(clamp01((p - exitStart) / 0.09)) : 0
          weftRevealArr[row] = enterReveal * (1 - exitRetract)

          pos.set(0, yCoord, 0)
          euler.set(row % 2 === 0 ? Math.PI : 0, 0, 0)
          quat.setFromEuler(euler)
          scale.set(1, 1, 1)
          mat.compose(pos, quat, scale)
          weftMesh.setMatrixAt(row, mat)
        }
        weftMesh.instanceMatrix.needsUpdate = true
        weftRevealAttr.needsUpdate = true
      }
    }

    // 3. Stage 3 (0.68..0.96): Dark-charcoal twill backing lights up cleanly at z = -0.36
    //    behind the lattice, then glides forward to z = -0.02 (0.82..0.96) with zero intersection.
    const clothLightK = easeCamera(clamp01((p - 0.68) / 0.18))
    const clothAdvance = easeCamera(clamp01((p - 0.82) / 0.14))
    const clothFold = easeCamera(clamp01((p - 0.8) / 0.16)) * 0.18

    if (clothRef.current) {
      const showCloth = p >= 0.68
      clothRef.current.visible = showCloth
      if (showCloth) {
        dye(clothMat.color, DYE_GAIN)
        const cz = THREE.MathUtils.lerp(-0.36, -0.02, clothAdvance)
        clothRef.current.position.set(0, CLOTH_CENTER_Y_WEAVE, cz)

        if (Math.abs(clothFold - prevClothFold.current) > 1e-4) {
          prevClothFold.current = clothFold
          const posAttr = clothGeo.attributes.position as THREE.BufferAttribute
          const rest = clothGeo.userData.rest as Float32Array
          for (let i = 0; i < posAttr.count; i++) {
            const rx = rest[i * 3]
            const ry = rest[i * 3 + 1]
            clothDrapeOffset(rx, ry, clothFold, drapeOffset)
            posAttr.setXYZ(i, rx + drapeOffset[0], ry + drapeOffset[1], drapeOffset[2])
          }
          posAttr.needsUpdate = true
          clothGeo.computeVertexNormals()
        }
      }
    }

    // Smoothly cross-ramp loom grazing lights -> cloth studio lights for zero-pop Page 3 -> 4 handoff
    const loomFade = 1 - easeCamera(clamp01((p - 0.8) / 0.14))
    if (loomKeyCoolRef.current) loomKeyCoolRef.current.intensity = 1.7 * loomFade
    if (loomKeyWarmRef.current) loomKeyWarmRef.current.intensity = 1.8 * loomFade
    if (clothKeyRef.current) {
      clothKeyRef.current.intensity = THREE.MathUtils.lerp(0.0, 2.9, clothLightK)
    }
    if (clothRimRef.current) {
      clothRimRef.current.intensity = THREE.MathUtils.lerp(0.0, 1.6, clothLightK)
    }

    if (rootRef.current) {
      rootRef.current.visible = view.progress >= 1.98 && view.progress < 3.0
    }
  })

  return (
    <group ref={rootRef} scale={narrow ? 0.78 : 1}>
      {/* Dedicated dual-temperature grazing studio lights for twisted silk ply ridges */}
      <hemisphereLight args={['#FBF8F5', '#332E2B', 0.24]} />
      <directionalLight
        ref={loomKeyCoolRef}
        position={[-4.0, 3.0, 3.6]}
        color="#DCE8F6"
        intensity={2.5}
      />
      <directionalLight
        ref={loomKeyWarmRef}
        position={[4.2, -1.8, 3.2]}
        color="#E8C48A"
        intensity={2.7}
      />

      {/* Cloth handoff studio lights ramping cleanly from dark shadow (0.72..1.00) */}
      <directionalLight
        ref={clothKeyRef}
        position={[-5.2, 1.8, 2.2]}
        color="#FFFDFB"
        intensity={0}
      />
      <directionalLight
        ref={clothRimRef}
        position={[3.6, -1.4, -1.6]}
        color="#E6C28B"
        intensity={0}
      />

      {/* Stage 1: 8 hyperbolic 3D multi-ply silk ribbons (2 draw calls) */}
      <mesh
        ref={warmRibbonRef}
        geometry={warmRibbonGeo}
        material={warmRibbonMat.material}
        frustumCulled={false}
        renderOrder={2}
      />
      <mesh
        ref={coolRibbonRef}
        geometry={coolRibbonGeo}
        material={coolRibbonMat.material}
        frustumCulled={false}
        renderOrder={2}
      />

      {/* Stage 2: 45deg Diagonal Macro 3-Ply Twisted Weave (2 InstancedMesh draw calls) */}
      <group
        ref={loomRef}
        position={[0, CLOTH_CENTER_Y_WEAVE, 0]}
        rotation={[-0.1, 0, Math.PI * 0.22]}
      >
        <instancedMesh
          ref={warpRef}
          args={[warpGeo, warpMat, STRAND_COUNT]}
          frustumCulled={false}
          renderOrder={2}
        />
        <instancedMesh
          ref={weftRef}
          args={[weftGeo, weftMat, STRAND_COUNT]}
          frustumCulled={false}
          renderOrder={2}
        />
      </group>

      {/* Stage 3: High-res dark luxury twill cloth rising out of shadow (1 draw call) */}
      <mesh
        ref={clothRef}
        geometry={clothGeo}
        material={clothMat}
        position={[0, CLOTH_CENTER_Y_WEAVE, -0.36]}
        visible={false}
        renderOrder={1}
      />
    </group>
  )
}
