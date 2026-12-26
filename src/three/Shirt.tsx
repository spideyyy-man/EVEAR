import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { SLEEVE_START, sleeveWeight } from '../lib/fit'
import type { Silhouette } from '../lib/products'
import teeUrl from '../assets/tee.glb?url'

/* ------------------------------------------------------------------ */
/*  Garment                                                            */
/*  A scanned-style long sleeve shirt (CC0, mint.gg "Long Sleeve       */
/*  T-Shirt"). The downloaded mesh carries the folds, cuffs, ribbed    */
/*  neck and seam maps; we keep its normal and roughness maps, drop    */
/*  the baked colour and tint it to the product colourway.             */
/* ------------------------------------------------------------------ */

export const TARGET_WIDTH = 1.02
export const TARGET_HEIGHT = 1.46
export const TARGET_DEPTH = 0.5

const _probeColor = new THREE.Color()
export function computeEmblemColor(colour: string): string {
  _probeColor.set(colour)
  const lum = 0.2126 * _probeColor.r + 0.7152 * _probeColor.g + 0.0722 * _probeColor.b
  return lum < 0.14 ? '#7B7F8A' : '#4C5059'
}

type TeeAsset = {
  geometry: THREE.BufferGeometry
  map: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap: THREE.Texture
  chest: { position: THREE.Vector3; quaternion: THREE.Quaternion }
}

/**
 * The scan splits its vertices along every UV island, so plain vertex normals leave
 * hard edges across the chest. Vertices at the same point share one normal instead,
 * unless they face apart: at the hem and cuffs the inside and outside must stay separate.
 */
export function weldNormals(geo: THREE.BufferGeometry) {
  geo.computeVertexNormals()
  const pos = geo.attributes.position as THREE.BufferAttribute
  const nor = geo.attributes.normal as THREE.BufferAttribute
  const sums = new Map<string, THREE.Vector3[]>()
  const shared: THREE.Vector3[] = []
  const n = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`
    let facings = sums.get(key)
    if (!facings) sums.set(key, (facings = []))
    n.fromBufferAttribute(nor, i)
    let sum = facings.find((f) => f.dot(n) > 0.5 * f.length())
    if (!sum) facings.push((sum = new THREE.Vector3()))
    shared.push(sum.add(n))
  }
  for (let i = 0; i < pos.count; i++) {
    n.copy(shared[i])
    if (n.lengthSq() > 1e-8) n.normalize()
    else n.fromBufferAttribute(nor, i)
    nor.setXYZ(i, n.x, n.y, n.z)
  }
}

let asset: TeeAsset | null = null
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

function loadTee() {
  if (loading) return
  loading = new GLTFLoader()
    .loadAsync(teeUrl)
    .then((gltf) => {
      gltf.scene.updateMatrixWorld(true)
      const found: THREE.Mesh[] = []
      gltf.scene.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh && found.length === 0) found.push(m)
      })
      const source = found[0]
      if (!source) return
      const material = source.material as THREE.MeshStandardMaterial

      const geometry = source.geometry.clone()
      geometry.applyMatrix4(source.matrixWorld)
      geometry.computeBoundingBox()
      const box = geometry.boundingBox!
      const size = box.getSize(new THREE.Vector3())
      const centre = box.getCenter(new THREE.Vector3())

      // real scale, then brought into the frame of the normalized garment
      geometry.translate(-centre.x, -box.min.y, -centre.z)
      geometry.scale(
        TARGET_WIDTH / size.x,
        TARGET_HEIGHT / size.y,
        TARGET_DEPTH / size.z,
      )
      weldNormals(geometry)
      geometry.computeBoundingBox()

      // find the chest surface so the mark sits on the cloth, not in front of it
      const probe = new THREE.Mesh(geometry)
      const ray = new THREE.Raycaster(new THREE.Vector3(0.2, 1.02, 3), new THREE.Vector3(0, 0, -1))
      const hit = ray.intersectObject(probe)[0]
      const normal =
        hit?.face?.normal.clone().applyQuaternion(probe.quaternion).normalize() ??
        new THREE.Vector3(0, 0, 1)
      const chest = {
        position: (hit?.point ?? new THREE.Vector3(0.2, 1.02, TARGET_DEPTH / 2))
          .clone()
          .addScaledVector(normal, 0.0035),
        quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal),
      }

      asset = {
        geometry,
        map: material.map ?? new THREE.Texture(),
        normalMap: material.normalMap ?? new THREE.Texture(),
        roughnessMap: material.roughnessMap ?? new THREE.Texture(),
        chest,
      }
      listeners.forEach((fn) => fn())
    })
    .catch(() => {
      // keep the site standing if the asset cannot be read
    })
}

// start the download as the module is imported, so the garment is there on mount
loadTee()

function useTee(): TeeAsset | null {
  const [ready, setReady] = useState(Boolean(asset))
  useEffect(() => {
    if (asset) {
      setReady(true)
      return
    }
    const fn = () => setReady(true)
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  }, [])
  return ready ? asset : null
}

/* ------------------------------------------------------------------ */
/*  Silhouette                                                         */
/*  One scanned mesh, six garments. Each product supplies multipliers    */
/*  for the body, the hem and the sleeve, so the cloth keeps its folds   */
/*  and seams but takes that garment's proportion.                      */
/* ------------------------------------------------------------------ */

export const DEFAULT_SILHOUETTE: Silhouette = {
  bodyWidth: 1,
  bodyLength: 1,
  sleeve: 1,
  drop: 0,
}
const variants = new Map<string, THREE.BufferGeometry>()

function silhouetteGeometry(base: THREE.BufferGeometry, s: Silhouette) {
  const key = `${s.bodyWidth}|${s.bodyLength}|${s.sleeve}|${s.drop}|${s.depth ?? 1}`
  const cached = variants.get(key)
  if (cached) return cached
  const geo = shapeTo(base, s)
  variants.set(key, geo)
  return geo
}

/** A copy of `base` in one garment's proportion. */
export function shapeTo(base: THREE.BufferGeometry, s: Silhouette) {
  const geo = base.clone()
  const pos = geo.attributes.position as THREE.BufferAttribute
  const depth = s.depth ?? 1

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const sleeve = sleeveWeight(x)

    let nx = x * (1 + (s.bodyWidth - 1) * (1 - sleeve))
    let ny = y * s.bodyLength

    if (sleeve > 0) {
      // the sleeve grows outward from the shoulder seam, then falls
      const pivot = Math.sign(x) * SLEEVE_START * s.bodyWidth
      nx = pivot + (nx - pivot) * s.sleeve
      ny -= sleeve * s.drop * (Math.abs(x) - SLEEVE_START)
    }

    pos.setXYZ(i, nx, ny, z * depth)
  }

  pos.needsUpdate = true
  weldNormals(geo)
  geo.computeBoundingBox()
  return geo
}

let markCache: THREE.BufferGeometry | null = null
/** The E on the chest, drawn in a 1 em box. */
function chestMark() {
  if (markCache) return markCache
  const outline = [[0, 0], [0.58, 0], [0.58, 0.17], [0.17, 0.17], [0.17, 0.43], [0.5, 0.43], [0.5, 0.6], [0.17, 0.6], [0.17, 0.83], [0.58, 0.83], [0.58, 1], [0, 1]]
  markCache = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y))), {
    depth: 0.006,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
    curveSegments: 1,
  })
  markCache.translate(-0.29, 0, 0).scale(0.066, 0.066, 0.066)
  return markCache
}

export type NormalizedShirtGeometry = {
  geometry: THREE.BufferGeometry
  map: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap: THREE.Texture
  chest: { position: THREE.Vector3; quaternion: THREE.Quaternion }
  markGeometry: THREE.BufferGeometry
}

/** The shared shirt mesh, shaped to one garment's proportion. */
export function useNormalizedShirtGeometry(
  silhouette: Silhouette = DEFAULT_SILHOUETTE,
): NormalizedShirtGeometry | null {
  const tee = useTee()

  return useMemo(() => {
    if (!tee) return null
    const geometry = silhouetteGeometry(tee.geometry, silhouette)
    const p = tee.chest.position.clone()
    const sleeve = sleeveWeight(p.x)
    p.x = p.x * (1 + (silhouette.bodyWidth - 1) * (1 - sleeve))
    p.y = p.y * silhouette.bodyLength
    p.z = p.z * (silhouette.depth ?? 1)
    return {
      geometry,
      map: tee.map,
      normalMap: tee.normalMap,
      roughnessMap: tee.roughnessMap,
      chest: { position: p, quaternion: tee.chest.quaternion },
      markGeometry: chestMark(),
    }
  }, [tee, silhouette])
}
