import * as THREE from 'three'
import type { Fabric } from '../lib/fabrics'
import {
  getDarkTwillAlbedo,
  getDarkTwillNormal,
  getDarkTwillRoughness,
  getStoneBronzeGrain,
} from '../lib/textures'
import { getWeave } from '../lib/weave'

/* PC and mobile: 5 extra texture reads on a garment, none dependent, no extra pass. */

const VERTEX_VARYINGS = 'varying vec3 vClothPos;\nvarying vec3 vClothNormal;'

/**
 * Garment cloth: the scan supplies folds and seams, the fabric supplies the weave.
 * The scan's UVs are irregular, so the weave is projected in object space.
 */
export function createFabricMaterial(params: THREE.MeshPhysicalMaterialParameters) {
  const mat = new THREE.MeshPhysicalMaterial(params)
  const uniforms = {
    uWeaveNormal: { value: null as THREE.Texture | null },
    uWeaveShade: { value: null as THREE.Texture | null },
    uSlubMap: { value: getStoneBronzeGrain() },
    uDensity: { value: 5 },
    uSlub: { value: 0 },
    uWeaveDepth: { value: 1 },
  }
  mat.userData.weave = uniforms
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_VARYINGS}`)
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvClothPos = position;\nvClothNormal = normal;',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
${VERTEX_VARYINGS}
uniform sampler2D uWeaveNormal;
uniform sampler2D uWeaveShade;
uniform sampler2D uSlubMap;
uniform float uDensity;
uniform float uSlub;
uniform float uWeaveDepth;
uniform mat3 normalMatrix;`,
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
  // the scan's baked colour is blue-grey: keep its shading, drop its hue
  diffuseColor.rgb *= min(dot(texture2D(map, vMapUv).rgb, vec3(0.2126, 0.7152, 0.0722)) / 0.64, 1.08);
#endif
float weaveSide = smoothstep(0.5, 0.85, abs(normalize(vClothNormal).x));
vec2 weaveFront = vClothPos.xy * uDensity;
vec2 weaveEdge = vClothPos.zy * uDensity;
vec2 weaveFw = mix(fwidth(weaveFront), fwidth(weaveEdge), weaveSide) * 32.0;
// threads per pixel: crisp close up, gone to its average before it can alias
float weaveFade = 1.0 - smoothstep(0.3, 0.72, max(weaveFw.x, weaveFw.y));
vec3 weaveShade = mix(texture2D(uWeaveShade, weaveFront).rgb, texture2D(uWeaveShade, weaveEdge).rgb, weaveSide);
vec3 weaveMean = textureLod(uWeaveShade, vec2(0.5), 12.0).rgb;
diffuseColor.rgb *= mix(vec3(1.0), weaveShade / weaveMean, weaveFade);
// uneven yarn: long faint streaks along warp and weft that still read from across the room
vec2 slubPos = mix(vClothPos.xy, vClothPos.zy + 0.37, weaveSide);
float slub = texture2D(uSlubMap, slubPos * vec2(0.7, 0.09)).r + texture2D(uSlubMap, slubPos * vec2(0.11, 0.6) + 0.5).r;
diffuseColor.rgb *= 1.0 + (slub - 1.678) * uSlub;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
vec2 weaveNf = texture2D(uWeaveNormal, weaveFront).xy * 2.0 - 1.0;
vec2 weaveNe = texture2D(uWeaveNormal, weaveEdge).xy * 2.0 - 1.0;
vec3 weaveBump = mix(vec3(weaveNf, 0.0), vec3(0.0, weaveNe.y, weaveNe.x), weaveSide);
normal = normalize(normal + normalMatrix * weaveBump * (uWeaveDepth * weaveFade));`,
      )
  }
  mat.customProgramCacheKey = () => 'ever-fabric-v2'
  return mat
}

/** Points a garment material at one product's cloth, in one colour. */
export function setFabric(mat: THREE.MeshPhysicalMaterial, fabric: Fabric, colour: string, sheenColour?: string) {
  const u = mat.userData.weave
  const { normal, shade } = getWeave(fabric.weave)
  u.uWeaveNormal.value = normal
  u.uWeaveShade.value = shade
  u.uDensity.value = fabric.density
  u.uSlub.value = 0.25 + fabric.sound.grain * 0.7
  u.uWeaveDepth.value = fabric.weave === 'satin' ? 0.45 : 0.9
  mat.color.set(colour)
  // the scan's roughness map averages 0.81
  mat.roughness = THREE.MathUtils.clamp(fabric.roughness / 0.81, 0.6, 1)
  mat.sheen = fabric.sheen * 0.6
  // fibre halo carries the dye, dark cloth most of all, or black silk turns brown
  const light = Math.min(1, mat.color.g * 1.6)
  mat.sheenColor.set(sheenColour ?? fabric.sheenColor).lerp(mat.color, 0.96 - 0.5 * light)
}

/** Lifts the dark twill albedo so the scene's dye shows. */
export const DYE_GAIN = 2.6

/** The bolt of twill that hangs through weaving, fabric reveal and formation. */
export function createTwillMaterial() {
  const mat = new THREE.MeshPhysicalMaterial({
    map: getDarkTwillAlbedo(),
    normalMap: getDarkTwillNormal(),
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: getDarkTwillRoughness(),
    roughness: 0.86,
    metalness: 0,
    sheen: 0.4,
    sheenRoughness: 0.5,
    envMapIntensity: 0.8,
    side: THREE.DoubleSide,
  })
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `vec2 twillFw = fwidth(vNormalMapUv) * 32.0;
float twillFade = 1.0 - smoothstep(0.22, 0.6, max(twillFw.x, twillFw.y));
${THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * twillFade;')}`,
    )
  }
  mat.customProgramCacheKey = () => 'ever-twill-v1'
  return mat
}
