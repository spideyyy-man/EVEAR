import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { glyphGeometry } from '../lib/glyphs'
import type { Silhouette } from '../lib/products'
import teeUrl from '../assets/tee.glb?url'

/* ------------------------------------------------------------------ */
/*  Garment                                                            */
/*  A scanned-style long sleeve shirt (CC0, mint.gg "Long Sleeve       */
/*  T-Shirt"). The downloaded mesh carries the folds, cuffs, ribbed    */
/*  neck and seam maps; we keep its normal and roughness maps, drop    */
/*  the baked colour and tint it to the product colourway.             */
/* ------------------------------------------------------------------ */

const TARGET_WIDTH = 1.02
const TARGET_HEIGHT = 1.46
const TARGET_DEPTH = 0.5

type TeeAsset = {
  geometry: THREE.BufferGeometry
  map: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap: THREE.Texture
  chest: { position: THREE.Vector3; quaternion: THREE.Quaternion }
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

      // real scale, then brought into the frame of the old garment
      geometry.translate(-centre.x, -box.min.y, -centre.z)
      geometry.scale(
        TARGET_WIDTH / size.x,
        TARGET_HEIGHT / size.y,
        TARGET_DEPTH / size.z,
      )
      geometry.computeVertexNormals()
      geometry.computeBoundingBox()

      // find the chest surface so the mark sits on the cloth, not in front of it
      const probe = new THREE.Mesh(geometry)
      const ray = new THREE.Raycaster(new THREE.Vector3(0.2, 1.02, 3), new THREE.Vector3(0, 0, -1))
      const hit = ray.intersectObject(probe)[0]
      const normal = hit?.face?.normal.clone().applyQuaternion(probe.quaternion).normalize() ??
        new THREE.Vector3(0, 0, 1)
      const chest = {
        position: (hit?.point ?? new THREE.Vector3(0.2, 1.02, TARGET_DEPTH / 2)).clone().addScaledVector(normal, 0.0035),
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

const DEFAULT_SILHOUETTE: Silhouette = { bodyWidth: 1, bodyLength: 1, sleeve: 1, drop: 0 }
const SLEEVE_START = 0.26
const SLEEVE_BLEND = 0.09

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1)
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** How much of the vertex belongs to a sleeve rather than the body. */
const sleeveWeight = (x: number) => smoothstep(SLEEVE_START, SLEEVE_START + SLEEVE_BLEND, Math.abs(x))

const variants = new Map<string, THREE.BufferGeometry>()

function silhouetteGeometry(base: THREE.BufferGeometry, s: Silhouette) {
  const key = `${s.bodyWidth}|${s.bodyLength}|${s.sleeve}|${s.drop}|${s.depth ?? 1}`
  const cached = variants.get(key)
  if (cached) return cached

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
  geo.computeVertexNormals()
  geo.computeBoundingBox()
  variants.set(key, geo)
  return geo
}

let markCache: THREE.BufferGeometry | null = null
function getMark() {
  if (!markCache) {
    markCache = glyphGeometry('E', 0.006)
    markCache.scale(0.066, 0.066, 0.066)
  }
  return markCache
}

/* ------------------------------------------------------------------ */
/*  Shirt                                                              */
/* ------------------------------------------------------------------ */

export type ShirtProps = {
  colour: string
  /** the garment's own proportion; the shared mesh is shaped to it */
  silhouette?: Silhouette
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

export function Shirt({
  colour,
  silhouette = DEFAULT_SILHOUETTE,
  sheen = '#ffffff',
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
  const tee = useTee()
  const geometry = useMemo(
    () => (tee ? silhouetteGeometry(tee.geometry, silhouette) : null),
    [tee, silhouette],
  )

  // the chest mark sits on the shaped cloth, not on the shape it started as
  const chest = useMemo(() => {
    if (!tee) return null
    const p = tee.chest.position.clone()
    const s = silhouette
    const sleeve = sleeveWeight(p.x)
    p.x = p.x * (1 + (s.bodyWidth - 1) * (1 - sleeve))
    p.y = p.y * s.bodyLength
    p.z = p.z * (s.depth ?? 1)
    return { position: p, quaternion: tee.chest.quaternion }
  }, [tee, silhouette])

  const markGeo = useMemo(getMark, [])
  const group = useRef<THREE.Group>(null)
  const hoverLight = useRef<THREE.PointLight>(null)
  const glow = useRef(0)

  const material = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(colour),
        roughness: 0.94,
        metalness: 0,
        envMapIntensity: 0.85,
        sheen: 0.55,
        sheenRoughness: 0.72,
        sheenColor: new THREE.Color(sheen),
        side: THREE.DoubleSide,
        transparent: ghost < 1,
        opacity: ghost,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  material.color.set(colour)
  material.opacity = ghost
  material.transparent = ghost < 1
  material.sheenColor.set(sheen)
  if (tee) {
    material.map = tee.map
    material.normalMap = tee.normalMap
    material.normalScale.set(0.85, 0.85)
    material.roughnessMap = tee.roughnessMap
    material.needsUpdate = true
  }

  const markMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#454139',
        roughness: 0.62,
        metalness: 0.1,
        envMapIntensity: 0.7,
      }),
    [],
  )

  useFrame((state, delta) => {
    if (!group.current) return
    const t = state.clock.elapsedTime

    // Hover: scale 1.000 → 1.025 over ~220ms and 6% more local light.
    // No bloom, no emissive halo: the cloth stays cloth.
    glow.current = THREE.MathUtils.damp(glow.current, highlight, 9, delta)
    group.current.scale.setScalar(scale * (1 + 0.025 * glow.current))
    if (hoverLight.current) hoverLight.current.intensity = glow.current * 0.6

    group.current.rotation.z = Math.sin(t * 0.5) * 0.012 * sway
    group.current.rotation.y = Math.sin(t * 0.32) * 0.03 * sway
    group.current.position.y = position[1] + Math.sin(t * 0.6) * 0.012 * sway
  })

  return (
    <group ref={group} position={position} rotation={rotation} scale={scale}>
      <pointLight
        ref={hoverLight}
        position={[0, 0.9, 0.7]}
        intensity={0}
        distance={2.6}
        color="#f2efe8"
      />
      <group onPointerOver={onPointerOver} onPointerOut={onPointerOut} onClick={onClick}>
        {geometry && (
          <>
            {/* the shadow map marks the cloth with banding, so the garment only casts */}
            <mesh geometry={geometry} material={material} castShadow />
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
