import * as THREE from 'three'
import { again } from '../../lib/again'
import plan from '../../lib/shop-plan.json' with { type: 'json' }
import type { Spot } from '../../lib/walk'
import { LIGHT_RANGE } from './light'

/**
 * The shop is photographed, not shaded. A path tracer took a picture all round, and a sharper one straight
 * ahead, from every place a visitor stops. Here they are thrown back onto the real shapes of the room, so
 * standing still shows the photograph itself and walking blends the nearest ones with true parallax.
 * Must match tools/render/shoot.py and pack.py.
 */
const files = import.meta.glob<string>('../../assets/shop/stops/*.webp', { eager: true, query: '?url', import: 'default' })
const EYE = 1.58
const HALF = [Math.tan((40 * Math.PI) / 180), (Math.tan((40 * Math.PI) / 180) * 1120) / 1760]
/** How many stops are blended at once, and how many stay in memory. */
const BLEND = 3
const KEEP = matchMedia('(pointer: coarse)').matches ? 4 : 6

const loader = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' })
const pictures = new Map<number, Promise<[ImageBitmap, ImageBitmap]>>()
/** Fetches a stop's two pictures; a failed download can be tried again. */
export function fetchStop(i: number) {
  let p = pictures.get(i)
  if (!p) {
    const url = (kind: string) => files[`../../assets/shop/stops/${kind}-${String(i).padStart(2, '0')}.webp`]
    p = Promise.all(['pano', 'view'].map((kind) => again(() => loader.loadAsync(url(kind))))) as Promise<[ImageBitmap, ImageBitmap]>
    pictures.set(i, p)
    p.catch(() => pictures.delete(i))
  }
  return p
}

type Stop = { index: number; at: THREE.Vector3; aim: THREE.Matrix3; pano: THREE.Texture; view: THREE.Texture; depth: THREE.WebGLCubeRenderTarget; here: number; used: number }

const slot = (i: number) => `uniform sampler2D pano${i}; uniform sampler2D view${i}; uniform samplerCube depth${i}; uniform vec3 at${i}; uniform mat3 aim${i}; uniform float weight${i};`
const slots = Array.from({ length: BLEND }, (_, i) => i)

function photoMaterial() {
  const uniforms: Record<string, THREE.IUniform> = {}
  for (const i of slots)
    Object.assign(uniforms, {
      [`pano${i}`]: { value: null },
      [`view${i}`]: { value: null },
      [`depth${i}`]: { value: null },
      [`at${i}`]: { value: new THREE.Vector3() },
      [`aim${i}`]: { value: new THREE.Matrix3() },
      [`weight${i}`]: { value: 0 },
    })
  return new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    toneMapped: false,
    vertexShader: 'varying vec3 vAt;\nvoid main() { vAt = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0); }',
    fragmentShader: /* glsl */ `
varying vec3 vAt;
${slots.map(slot).join('\n')}
vec4 seenFrom(sampler2D pano, sampler2D view, samplerCube depth, vec3 at, mat3 aim, float w) {
  if (w <= 0.0) return vec4(0.0);
  vec3 d = vAt - at;
  float away = length(d);
  vec3 n = d / away;
  vec3 c = textureLod(pano, vec2(atan(n.x, -n.z) / 6.2831853 + 0.5, asin(clamp(n.y, -1.0, 1.0)) / 3.1415927 + 0.5), 0.0).rgb;
  vec3 q = aim * n;
  if (q.z < 0.0) {
    vec2 p = q.xy / (-q.z * vec2(${HALF[0].toFixed(6)}, ${HALF[1].toFixed(6)}));
    vec2 e = 1.0 - abs(p);
    float inside = smoothstep(0.0, 0.1, min(e.x, e.y));
    if (inside > 0.0) c = mix(c, textureLod(view, p * 0.5 + 0.5, 0.0).rgb, inside);
  }
  // a picture says nothing about what stood behind something when it was taken
  float hidden = smoothstep(0.02, 0.09, away * 0.985 - textureLod(depth, n, 0.0).r);
  w *= mix(1.0, 0.0004, hidden);
  return vec4(c * w, w);
}
void main() {
  vec4 sum = vec4(0.0);
  ${slots.map((i) => `sum += seenFrom(pano${i}, view${i}, depth${i}, at${i}, aim${i}, weight${i});`).join('\n  ')}
  gl_FragColor = vec4(sum.rgb / max(sum.a, 1e-9) * ${LIGHT_RANGE.toFixed(1)}, 1.0);
}`,
  })
}

const measure = () =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vAt;\nvoid main() { vAt = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0); }',
    fragmentShader: 'varying vec3 vAt;\nvoid main() { gl_FragColor = vec4(distance(vAt, cameraPosition), 0.0, 0.0, 1.0); }',
  })

/** The stops around the visitor: loads what is near or next, blends the closest, lets go of the rest. */
export class Photographs {
  readonly material = photoMaterial()
  private readonly ruler = measure()
  private readonly stops = new Map<number, Stop>()
  private readonly asked = new Set<number>()
  private clock = 0
  private gone = false

  constructor(
    private readonly gl: THREE.WebGLRenderer,
    /** the room's shapes, used to tell what each picture could see */
    private readonly room: THREE.Object3D,
  ) {}

  /** Puts a stop's pictures on the graphics card. */
  async add(index: number, at_once = false) {
    if (this.asked.has(index)) return
    this.asked.add(index)
    try {
      const [pano, view] = await fetchStop(index)
      if (this.gone) return
      const { at, look } = plan.stops[index]
      const eye = new THREE.Vector3(at[0], EYE, at[1])
      const turn = new THREE.Matrix4().lookAt(eye, new THREE.Vector3(...(look as [number, number, number])), new THREE.Vector3(0, 1, 0))
      const picture = (image: ImageBitmap, wrap: THREE.Wrapping) => {
        const t = new THREE.Texture(image as unknown as HTMLImageElement)
        t.colorSpace = THREE.SRGBColorSpace
        t.flipY = false
        t.generateMipmaps = false
        t.minFilter = t.magFilter = THREE.LinearFilter
        t.wrapS = wrap
        t.needsUpdate = true
        this.gl.initTexture(t)
        return t
      }
      this.stops.set(index, {
        index,
        at: eye,
        aim: new THREE.Matrix3().setFromMatrix4(turn).transpose(),
        pano: picture(pano, THREE.RepeatWrapping),
        view: picture(view, THREE.ClampToEdgeWrapping),
        depth: this.survey(eye),
        here: at_once ? 1 : 0,
        used: this.clock,
      })
    } finally {
      this.asked.delete(index)
    }
  }

  private survey(eye: THREE.Vector3) {
    const target = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, format: THREE.RedFormat, generateMipmaps: false, minFilter: THREE.LinearFilter })
    const camera = new THREE.CubeCamera(0.05, 60, target)
    camera.position.copy(eye)
    const scene = new THREE.Scene()
    const home = this.room.parent
    scene.add(this.room)
    scene.overrideMaterial = this.ruler
    camera.update(this.gl, scene)
    if (home) home.add(this.room)
    return target
  }

  /** Call every frame with where the visitor is and where they are heading. */
  update(me: THREE.Vector3, next: Spot | null, dt: number) {
    this.clock += dt
    const far = (i: number, x: number, z: number) => Math.hypot(plan.stops[i].at[0] - x, plan.stops[i].at[1] - z)
    const rank = (x: number, z: number) => plan.stops.map((_, i) => i).sort((a, b) => far(a, x, z) - far(b, x, z))
    const wanted = [...(next ? rank(next.x, next.z).slice(0, 1) : []), ...rank(me.x, me.z).slice(0, BLEND)]
    for (const i of wanted) {
      const s = this.stops.get(i)
      if (s) s.used = this.clock
      else if (this.asked.size < 2) this.add(i).catch(() => {}) // the pictures already here still cover the room
    }
    for (const s of this.stops.values()) s.here = Math.min(1, s.here + dt / 0.6)

    const near = [...this.stops.values()].map((s) => ({ s, d: s.at.distanceTo(me) })).sort((a, b) => a.d - b.d)
    // each stop's say fades to nothing just where the next one takes its place, so nothing pops
    const reach = near[BLEND]?.d ?? (near[near.length - 1]?.d ?? 1) * 1.6 + 0.5
    const u = this.material.uniforms
    for (const i of slots) {
      const n = near[i]
      if (n) {
        u[`pano${i}`].value = n.s.pano
        u[`view${i}`].value = n.s.view
        u[`depth${i}`].value = n.s.depth.texture
        u[`at${i}`].value.copy(n.s.at)
        u[`aim${i}`].value.copy(n.s.aim)
      }
      u[`weight${i}`].value = n ? Math.max(1e-7, ((reach - n.d) / (reach * (n.d + 0.02))) ** 2 * n.s.here) : 0
    }

    if (this.stops.size > KEEP) {
      const [old] = [...this.stops.values()].sort((a, b) => a.used - b.used)
      if (!near.slice(0, BLEND).some((n) => n.s === old)) {
        this.stops.delete(old.index)
        this.free(old)
      }
    }
  }

  private free(s: Stop) {
    s.pano.dispose()
    s.view.dispose()
    s.depth.dispose()
  }

  dispose() {
    this.gone = true
    for (const s of this.stops.values()) this.free(s)
    this.stops.clear()
    this.material.dispose()
    this.ruler.dispose()
  }
}
