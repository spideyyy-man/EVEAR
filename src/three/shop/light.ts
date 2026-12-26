import * as THREE from 'three'

/** Path-traced light is stored as sqrt(light / range). Must match tools/render/pack.py. */
export const LIGHT_RANGE = 6

/** Where the room was photographed from for its reflections. */
export const EYE_OF_ROOM = new THREE.Vector3(-0.6, 1.5, 1.6)

const box = /* glsl */ `
uniform vec3 uProbeAt;
varying vec3 vRoomPos;
// the probe is a picture of the room from one point; meet its walls before looking it up
vec3 insideRoom(vec3 dir) {
  vec3 a = (vec3(6.1, 3.6, 6.2) - vRoomPos) / dir;
  vec3 b = (vec3(-6.1, 0.0, -6.0) - vRoomPos) / dir;
  vec3 far = max(a, b);
  return vRoomPos + dir * max(min(min(far.x, far.y), far.z), 0.0) - uProbeAt;
}`

const LUM = 'vec3(0.2126, 0.7152, 0.0722)'

const lit = (fromVertices: boolean) => /* glsl */ `
#if defined( RE_IndirectDiffuse ) && defined( USE_ENVMAP )
  vec3 traced = ${fromVertices ? `vRoomLight * vRoomLight * ${(LIGHT_RANGE * Math.PI).toFixed(4)} * (gl_FrontFacing ? 1.0 : 0.35)` : 'irradiance'};
  // threads and grain catch the light by how far they lean from the surface it was traced on
  float bent = dot(iblIrradiance, ${LUM});
  float even = max(dot(getIBLIrradiance(nonPerturbedNormal), ${LUM}), 1e-3);
  float lean = bent / even;
  iblIrradiance = traced * clamp(lean * lean * lean, 0.4, 1.9);
  irradiance = vec3(0.0);
  // no reflections where no light arrives
  radiance *= mix(clamp(dot(traced, ${LUM}) / even, 0.0, 1.0), 1.0, metalnessFactor); // metal has no traced light of its own
#endif`

/**
 * Lights a material with what the path tracer found: from the light map, or from the
 * `light` attribute when `vertices` is set. The probe then only adds reflections.
 */
export function tracedLight<T extends THREE.MeshStandardMaterial>(mat: T, vertices = false): T {
  const before = mat.onBeforeCompile
  const key = mat.customProgramCacheKey()
  const probeAt = { value: EYE_OF_ROOM }
  mat.userData.probeAt = probeAt
  mat.onBeforeCompile = (shader, renderer) => {
    before.call(mat, shader, renderer)
    shader.uniforms.uProbeAt = probeAt
    const pass = vertices ? 'attribute vec3 light;\nvarying vec3 vRoomLight;' : ''
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRoomPos;\n${pass}`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>\nvRoomPos = (modelMatrix * vec4(transformed, 1.0)).xyz;${vertices ? '\nvRoomLight = light;' : ''}`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${box}\n${vertices ? 'varying vec3 vRoomLight;' : ''}`)
      .replace(
        '#include <envmap_physical_pars_fragment>',
        THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
          'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );',
          'reflectVec = insideRoom( inverseTransformDirection( reflectVec, viewMatrix ) );',
        ),
      )
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${lit(vertices)}`)
  }
  mat.customProgramCacheKey = () => `${key}|traced${vertices ? '-v' : ''}`
  return mat
}

/** Points a material at a probe and remembers where it was taken. */
export function setProbe(mat: THREE.MeshStandardMaterial, probe: Probe, strength = 1) {
  mat.envMap = probe.map
  mat.envMapIntensity = strength
  if (mat.userData.probeAt) mat.userData.probeAt.value = probe.at
  mat.needsUpdate = true
}

export type Probe = { map: THREE.Texture; at: THREE.Vector3 }
