import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { still } from '../../lib/still'

const vertexShader = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'

/** A quarter-size blur: what spills over inside a lens around a bright window. */
const blur = () =>
  new THREE.ShaderMaterial({
    uniforms: { tMap: { value: null }, uStep: { value: new THREE.Vector2() }, uKnee: { value: 0 } },
    vertexShader,
    fragmentShader: /* glsl */ `
varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uStep; uniform float uKnee;
vec3 tap(float i) {
  vec3 c = min(texture2D(tMap, vUv + uStep * i).rgb, vec3(12.0));
  return uKnee > 0.0 ? c * smoothstep(uKnee, uKnee * 3.0, max(c.r, max(c.g, c.b))) : c;
}
void main() {
  vec3 c = tap(0.0) * 0.196;
  c += (tap(1.41) + tap(-1.41)) * 0.297;
  c += (tap(3.29) + tap(-3.29)) * 0.0945;
  c += (tap(5.18) + tap(-5.18)) * 0.0104;
  gl_FragColor = vec4(c, 1.0);
}`,
    depthTest: false,
    depthWrite: false,
  })

const develop = () =>
  new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: null },
      tDepth: { value: null },
      tGlow: { value: null },
      tHeld: { value: null },
      uHeld: { value: 0 },
      uSize: { value: new THREE.Vector2() },
      uFocus: { value: 3 },
      uAperture: { value: 0 },
      uNearFar: { value: new THREE.Vector2(0.08, 60) },
      uTime: { value: 0 },
      toneMappingExposure: { value: 1 },
    },
    vertexShader,
    fragmentShader: /* glsl */ `
varying vec2 vUv;
uniform sampler2D tScene; uniform sampler2D tDepth; uniform sampler2D tGlow; uniform sampler2D tHeld; uniform float uHeld;
uniform vec2 uSize; uniform float uFocus; uniform float uAperture; uniform vec2 uNearFar; uniform float uTime;
${THREE.ShaderChunk.tonemapping_pars_fragment}
float distanceAt(vec2 uv) {
  float d = texture2D(tDepth, uv).r;
  return uNearFar.x * uNearFar.y / (uNearFar.y - d * (uNearFar.y - uNearFar.x));
}
// circle of confusion in pixels: only what lies behind the subject goes soft
float softness(float z) { return uAperture * clamp((z - uFocus) / z, 0.0, 1.0) * uSize.y; }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 c = texture2D(tScene, vUv).rgb;
  if (uAperture > 0.0002) {
    float r = softness(distanceAt(vUv));
    if (r > 0.6) {
      float a = hash(gl_FragCoord.xy) * 6.2832, w = 1.0;
      c = min(c, vec3(8.0));
      for (int i = 1; i <= 12; i++) {
        float t = sqrt(float(i) / 12.0);
        vec2 at = vUv + vec2(cos(a), sin(a)) * t * r / uSize;
        a += 2.39996;
        // sharp neighbours keep their light to themselves
        float k = step(t * r * 0.55, softness(distanceAt(at)));
        c += min(texture2D(tScene, at).rgb, vec3(8.0)) * k;
        w += k;
      }
      c /= w;
    }
  }
  if (uHeld > 0.0) c = mix(c, texture2D(tHeld, vUv).rgb, uHeld);
  c += texture2D(tGlow, vUv).rgb * 0.16;
  vec2 q = (vUv - 0.5) * vec2(uSize.x / uSize.y, 1.0);
  c *= mix(1.0, 0.72, smoothstep(0.25, 1.15, length(q)));
  c = AgXToneMapping(c * vec3(1.14, 1.2, 1.32)); // exposure, with the white balance set for the lamps
  // a print's contrast and colour on top of the flat negative
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 1.16);
  c = pow(max(c, 0.0), vec3(1.24)) * 1.1;
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.0031308), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  float grain = hash(gl_FragCoord.xy + fract(uTime) * 61.0) + hash(gl_FragCoord.yx + fract(uTime) * 37.0) - 1.0;
  c += grain * 0.014 * (1.0 - 0.6 * l);
  gl_FragColor = vec4(c, 1.0);
}`,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  })

const subject = new THREE.Vector3()

/** Draws the shop the way a camera records it: light spills, distance softens, film has grain. */
export function Lens({
  focus,
  cut,
}: {
  /** the subject to hold sharp once the visitor stands before it, else null */
  focus: [number, number, number] | null
  /** when this changes, the last picture dissolves into the new one */
  cut: unknown
}) {
  const { gl, size, viewport } = useThree()
  const dpr = viewport.dpr
  const kit = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
    target.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
    const small = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })
    return { target, held: small(), a: small(), b: small(), blur: new FullScreenQuad(blur()), film: new FullScreenQuad(develop()) }
  }, [])
  useEffect(
    () => () => {
      for (const t of [kit.target, kit.held, kit.a, kit.b]) t.dispose()
      kit.target.depthTexture?.dispose()
      for (const q of [kit.blur, kit.film]) {
        ;(q.material as THREE.Material).dispose()
        q.dispose()
      }
    },
    [kit],
  )
  useEffect(() => {
    const w = Math.round(size.width * dpr)
    const h = Math.round(size.height * dpr)
    kit.target.setSize(w, h)
    kit.held.setSize(w, h)
    kit.a.setSize(w >> 2, h >> 2)
    kit.b.setSize(w >> 2, h >> 2)
    ;(kit.film.material as THREE.ShaderMaterial).uniforms.uSize.value.set(w, h)
  }, [kit, size, dpr])

  // copied before the new garment is ever drawn
  const seen = useRef(cut)
  const fade = useRef(0)
  useFrame(({ scene, camera, clock }, dt) => {
    const film = (kit.film.material as THREE.ShaderMaterial).uniforms
    const soft = (kit.blur.material as THREE.ShaderMaterial).uniforms
    const spill = (from: THREE.Texture, to: THREE.WebGLRenderTarget, x: number, y: number, knee = 0) => {
      soft.tMap.value = from
      soft.uStep.value.set(x / kit.a.width, y / kit.a.height)
      soft.uKnee.value = knee
      gl.setRenderTarget(to)
      kit.blur.render(gl)
    }
    if (seen.current !== cut) {
      seen.current = cut
      if (!still()) {
        spill(kit.target.texture, kit.held, 0, 0)
        fade.current = 1
      }
    }
    fade.current = Math.max(0, fade.current - dt / 0.7)
    gl.setRenderTarget(kit.target)
    gl.render(scene, camera)
    spill(kit.target.texture, kit.a, 1, 0, 1.1)
    spill(kit.a.texture, kit.b, 0, 1)
    spill(kit.b.texture, kit.a, 3, 0)
    spill(kit.a.texture, kit.b, 0, 3)
    spill(kit.b.texture, kit.a, 7, 0)
    spill(kit.a.texture, kit.b, 0, 7)
    gl.setRenderTarget(null)
    film.tScene.value = kit.target.texture
    film.tDepth.value = kit.target.depthTexture
    film.tGlow.value = kit.b.texture
    const ease = still() ? 1 : 1 - Math.exp(-3 * dt)
    const away = focus ? camera.position.distanceTo(subject.set(...focus)) : Infinity
    film.uAperture.value += ((away < 3.2 ? 0.012 : 0) - film.uAperture.value) * ease
    // everything up to just behind the subject is sharp, all the way in
    if (focus) film.uFocus.value = away + 0.12
    film.uTime.value = still() ? 0 : Math.floor(clock.elapsedTime * 24) / 24
    film.tHeld.value = kit.held.texture
    film.uHeld.value = fade.current * fade.current * (3 - 2 * fade.current)
    kit.film.render(gl)
  }, 1)
  return null
}
