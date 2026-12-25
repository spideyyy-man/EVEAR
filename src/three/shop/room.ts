import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import plan from '../../lib/shop-plan.json' with { type: 'json' }
import glbUrl from '../../assets/shop/shop.glb?url'
import floorLight from '../../assets/shop/shop-floor.webp'
import shellLight from '../../assets/shop/shop-shell.webp'
import parquet from '../../assets/shop/parquet.jpg'
import parquetRough from '../../assets/shop/parquet-rough.jpg'
import parquetNormal from '../../assets/shop/parquet-normal.jpg'
import plasterNormal from '../../assets/shop/plaster-normal.jpg'
import oak from '../../assets/shop/oak.jpg'

/** Lightmaps hold up to this brightness; stacks keep theirs per vertex. Both match the bake. */
const LIGHT_RANGE = 4
const STACK_RANGE = 2.5

export type ShopRoom = {
  scene: THREE.Group
  floor: THREE.Mesh
  railShirt: THREE.BufferGeometry
  hanger: THREE.BufferGeometry
  hook: THREE.BufferGeometry
  /** skin and trousers for figures a to d */
  figures: { skin: THREE.BufferGeometry; trousers: THREE.BufferGeometry }[]
  /** materials that mirror the room once its probe exists */
  glossy: THREE.MeshStandardMaterial[]
}

/** The light is baked, so lamps must not light the room twice and the probe only adds reflections. */
function baked(mat: THREE.MeshStandardMaterial) {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <lights_fragment_maps>',
        `#include <lights_fragment_maps>
#if defined( RE_IndirectDiffuse ) && defined( USE_ENVMAP )
  iblIrradiance = vec3(0.0);
#endif`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
reflectedLight.directDiffuse = vec3(0.0);
reflectedLight.directSpecular = vec3(0.0);`,
      )
  }
  mat.customProgramCacheKey = () => 'ever-baked'
  return mat
}

/** What the windows and the door look out on: an overexposed street, as a camera indoors sees it. */
function daylight() {
  const canvas = document.createElement('canvas')
  canvas.width = 4
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const sky = ctx.createLinearGradient(0, 0, 0, 256)
  sky.addColorStop(0, '#b9d2ea')
  sky.addColorStop(0.47, '#f4f7f8')
  sky.addColorStop(0.53, '#e6dfd2')
  sky.addColorStop(1, '#b3a895')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 4, 256)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const mat = new THREE.MeshBasicMaterial({ map, side: THREE.BackSide })
  mat.color.setScalar(2.4)
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(24, 24, 26, 24, 1, true), mat)
  mesh.position.y = 1.6
  return mesh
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
  const [gltf, onFloor, onShell, wood, woodRough, woodNormal, plaster, veneer] = await Promise.all([
    new GLTFLoader().loadAsync(glbUrl),
    light(floorLight),
    light(shellLight),
    texture(parquet, 0.55, true),
    texture(parquetRough, 0.55),
    texture(parquetNormal, 0.55),
    texture(plasterNormal, 0.5),
    texture(oak, 0.8, true),
  ])

  const lightMapIntensity = LIGHT_RANGE * Math.PI
  const scene = new THREE.Group()
  const glossy: THREE.MeshStandardMaterial[] = []
  const shapes = new Map<string, THREE.BufferGeometry>()
  let floor!: THREE.Mesh
  const meshes: THREE.Mesh[] = []
  gltf.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh)
  })

  for (const mesh of meshes) {
    const source = mesh.material as THREE.MeshStandardMaterial
    const part = mesh.name.split('_')[0]
    if (['fig', 'trs', 'rail', 'hanger', 'hook'].includes(part)) {
      shapes.set(mesh.name, mesh.geometry)
      continue
    }
    if (part === 'floor') {
      floor = mesh
      const mat = baked(
        new THREE.MeshStandardMaterial({
          map: wood,
          color: new THREE.Color(0.95, 1, 1.14),
          roughnessMap: woodRough,
          normalMap: woodNormal,
          normalScale: new THREE.Vector2(0.5, 0.5),
          roughness: 0.75,
          lightMap: onFloor,
          lightMapIntensity,
        }),
      )
      glossy.push(mat)
      mesh.material = mat
    } else if (source.name.startsWith('cloth')) {
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true })
      mat.color.copy(source.color).multiply(new THREE.Color(0.93, 1, 1.22)).multiplyScalar(STACK_RANGE) // same white balance as the light maps
      mesh.material = mat
    } else {
      const mat = baked(
        new THREE.MeshStandardMaterial({
          color: source.color,
          roughness: source.roughness,
          metalness: source.metalness,
          lightMap: onShell,
          lightMapIntensity,
        }),
      )
      if (source.name === 'oak') {
        mat.map = veneer
        mat.color.setRGB(0.95, 1, 1.12)
      }
      // painted walls sit back so the garments carry the colour
      if (source.name.startsWith('panel')) mat.color.lerp(new THREE.Color('#8f8a80'), 0.38)
      if (source.name === 'plaster' || source.name.startsWith('panel')) {
        mat.normalMap = plaster
        mat.normalScale.setScalar(0.35)
      }
      if (source.metalness > 0.5 || ['oak', 'stone'].includes(source.name)) glossy.push(mat)
      mesh.material = mat
    }
    mesh.matrixAutoUpdate = false
    mesh.updateMatrix()
    scene.add(mesh)
  }
  scene.add(daylight())

  return {
    scene,
    floor,
    railShirt: shapes.get('rail_shirt')!,
    hanger: shapes.get('hanger')!,
    hook: shapes.get('hook')!,
    figures: ['a', 'b', 'c', 'd'].map((k) => ({
      skin: shapes.get(`fig_${k}`)!,
      trousers: shapes.get(`trs_${k}`)!,
    })),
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
