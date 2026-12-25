import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { glyphGeometry } from '../lib/glyphs'
import { fabricOf, type Fabric } from '../lib/fabrics'
import { SLEEVE_START, sleeveWeight } from '../lib/fit'
import { still } from './air'
import { createFabricMaterial, setFabric } from './fabricMaterial'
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

export const COTTON_MATERIAL_CONFIG = {
  sheenRoughness: 0.64,
  envMapIntensity: 0.78,
  normalScaleX: 1.12,
  normalScaleY: 1.12,
} as const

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
export function getChestMarkGeometry(): THREE.BufferGeometry {
  if (!markCache) {
    markCache = glyphGeometry('E', 0.006)
    markCache.scale(0.066, 0.066, 0.066)
  }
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

/**
 * Shared normalized tee.glb loader so Scene 05 (ShapeScene) and Scene 06 / Showroom
 * use the exact same geometry, scale, textures, and chest E mark placement.
 */
export function useNormalizedShirtGeometry(
  silhouette: Silhouette = DEFAULT_SILHOUETTE,
): NormalizedShirtGeometry | null {
  const tee = useTee()
  const markGeometry = useMemo(getChestMarkGeometry, [])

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
      markGeometry,
    }
  }, [tee, silhouette, markGeometry])
}

/* ------------------------------------------------------------------ */
/*  Shirt                                                              */
/* ------------------------------------------------------------------ */

export type ShirtProps = {
  colour: string
  /** the garment's own proportion; the shared mesh is shaped to it */
  silhouette?: Silhouette
  /** the product's cloth: weave, roughness and sheen */
  fabric?: Fabric
  sheen?: string
  mark?: boolean
  sway?: number
  position?: [number, number, number]
  rotation?: [number, number, number]
  scale?: number
  onPointerOver?: (e: { stopPropagation: () => void }) => void
  onPointerOut?: (e: { stopPropagation: () => void }) => void
  onClick?: (e: { stopPropagation: () => void }) => void
  ghost?: number
  /** 0..1, a soft champagne response used by the showroom for hover and focus. */
  highlight?: number
}

const PLAIN = fabricOf('the-quiet-one')

export function Shirt({
  colour,
  silhouette = DEFAULT_SILHOUETTE,
  fabric = PLAIN,
  sheen,
  mark = true,
  sway = 0.4,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  onPointerOver,
  onPointerOut,
  onClick,
  ghost = 1,
  highlight = 0,
}: ShirtProps) {
  const normalized = useNormalizedShirtGeometry(silhouette)
  const geometry = normalized?.geometry ?? null
  const chest = normalized?.chest ?? null
  const markGeo = useMemo(getChestMarkGeometry, [])
  const group = useRef<THREE.Group>(null)
  const hoverLight = useRef<THREE.PointLight>(null)
  const hoverProgress = useRef(0)
  const glow = useRef(0)

  const material = useMemo(
    () =>
      createFabricMaterial({
        envMapIntensity: COTTON_MATERIAL_CONFIG.envMapIntensity,
        sheenRoughness: COTTON_MATERIAL_CONFIG.sheenRoughness,
        normalScale: new THREE.Vector2(
          COTTON_MATERIAL_CONFIG.normalScaleX,
          COTTON_MATERIAL_CONFIG.normalScaleY,
        ),
        side: THREE.DoubleSide,
        shadowSide: THREE.FrontSide,
        transparent: ghost < 1,
        opacity: ghost,
        depthWrite: ghost >= 1,
      }),
    // Created once per Shirt mount; reactive props updated in dedicated effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  useEffect(() => {
    const wantTransparent = ghost < 1
    const transparentChanged = material.transparent !== wantTransparent
    setFabric(material, fabric, colour, sheen)
    material.opacity = ghost
    material.transparent = wantTransparent
    material.depthWrite = !wantTransparent
    if (transparentChanged) {
      material.needsUpdate = true
    }
  }, [material, fabric, colour, sheen, ghost])

  useEffect(() => {
    if (!normalized) return
    material.map = normalized.map
    material.normalMap = normalized.normalMap
    material.normalScale.set(
      COTTON_MATERIAL_CONFIG.normalScaleX,
      COTTON_MATERIAL_CONFIG.normalScaleY,
    )
    material.roughnessMap = normalized.roughnessMap
    material.needsUpdate = true
  }, [material, normalized])

  const markMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: computeEmblemColor(colour),
        roughness: 0.36,
        metalness: 0.25,
        envMapIntensity: 0.85,
        transparent: false,
        depthWrite: true,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  useEffect(() => {
    markMat.color.set(computeEmblemColor(colour))
  }, [markMat, colour])

  useEffect(() => {
    return () => {
      material.dispose()
      markMat.dispose()
    }
  }, [material, markMat])

  useFrame((state, delta) => {
    if (!group.current) return
    const t = state.clock.elapsedTime

    // Hover: scale 1.000 -> 1.025 over exact 220ms ease-out and subtle +6% local light boost.
    // No bloom, no emissive halo: the cloth stays matte cotton.
    const step = Math.min(delta, 0.05) / 0.22
    if (highlight > hoverProgress.current) {
      hoverProgress.current = Math.min(highlight, hoverProgress.current + step)
    } else if (highlight < hoverProgress.current) {
      hoverProgress.current = Math.max(highlight, hoverProgress.current - step)
    }
    const easedGlow = 1 - Math.pow(1 - hoverProgress.current, 3)
    glow.current = easedGlow
    group.current.scale.setScalar(scale * (1 + 0.025 * easedGlow))
    if (hoverLight.current) hoverLight.current.intensity = easedGlow * 0.1

    if (sway > 0 && !still()) {
      group.current.rotation.z = Math.sin(t * 0.5) * 0.012 * sway
      group.current.rotation.y = Math.sin(t * 0.32) * 0.03 * sway
      group.current.position.y = position[1] + Math.sin(t * 0.6) * 0.012 * sway
    } else {
      group.current.rotation.z = 0
      group.current.rotation.y = 0
      group.current.position.y = position[1]
    }
  })

  return (
    <group ref={group} position={position} rotation={rotation} scale={scale}>
      <pointLight
        ref={hoverLight}
        position={[0, 0.9, 0.7]}
        intensity={0}
        distance={3.2}
        decay={2}
        color="#f2efe8"
      />
      <group onPointerOver={onPointerOver} onPointerOut={onPointerOut} onClick={onClick}>
        {geometry && (
          <>
            {/* shadowSide=FrontSide & receiveShadow=false avoids shadow-map banding on folds */}
            <mesh geometry={geometry} material={material} castShadow receiveShadow={false} />
            {mark && chest && (
              <mesh
                geometry={markGeo}
                material={markMat}
                position={chest.position}
                quaternion={chest.quaternion}
              />
            )}
          </>
        )}
      </group>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/*  Mannequin — graphite form under the garment                        */
/* ------------------------------------------------------------------ */

export function Mannequin({
  position = [0, 0, 0],
  scale = 1,
  tone = '#282722',
}: {
  position?: [number, number, number]
  scale?: number
  tone?: string
}) {
  const mat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: tone, roughness: 0.62, metalness: 0.18 }),
    [tone],
  )
  useEffect(() => {
    return () => {
      mat.dispose()
    }
  }, [mat])
  return (
    <group position={position} scale={scale}>
      {/* neck */}
      <mesh position={[0, 1.37, -0.01]} material={mat}>
        <cylinderGeometry args={[0.072, 0.085, 0.14, 20]} />
      </mesh>

      {/* bust form, hidden under the garment */}
      <mesh position={[0, 0.52, 0]} scale={[0.33, 0.62, 0.15]} material={mat}>
        <sphereGeometry args={[1, 24, 20]} />
      </mesh>
    </group>
  )
}
