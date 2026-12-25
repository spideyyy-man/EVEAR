import * as THREE from 'three'
import { SCENE_BG } from '../lib/scenes'

/**
 * The colour of the scene right now. Atmosphere writes it every frame; walls, floors
 * and undyed cloth read it, so each room belongs to its place in the colour journey.
 */
export const air = new THREE.Color(SCENE_BG[0])

const grey = new THREE.Color()

/** Sets a material colour to the scene colour, `k` times as reflective and a little greyer, so lit walls stay stone. */
export const tint = (target: THREE.Color, k: number) =>
  target
    .copy(air)
    .lerp(grey.setScalar(0.2126 * air.r + 0.7152 * air.g + 0.0722 * air.b), 0.25)
    .multiplyScalar(k)

const WHITE = new THREE.Color(1, 1, 1)

/** The scene hue as a dye: full strength whatever the brightness of the background. */
export const dye = (target: THREE.Color, k: number) =>
  target
    .copy(air)
    .multiplyScalar(1 / Math.max(air.r, air.g, air.b, 1e-4))
    .lerp(WHITE, 0.08)
    .multiplyScalar(k)

const motion = typeof window === 'undefined' ? null : window.matchMedia('(prefers-reduced-motion: reduce)')

/** True while the visitor asks for reduced motion. */
export const still = () => motion?.matches ?? false
