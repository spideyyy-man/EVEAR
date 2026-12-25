// How a garment sits on one person. Works in the shirt's own normalized space (hem 0, collar 1.46).
import type { Silhouette } from './products'

export const SLEEVE_START = 0.26
export const SLEEVE_BLEND = 0.09
const TOP = 1.46
const HEM_HALF = 0.256

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1)
  return t * t * (3 - 2 * t)
}

/** How much of the vertex belongs to a sleeve rather than the body. */
export const sleeveWeight = (x: number) =>
  smoothstep(SLEEVE_START, SLEEVE_START + SLEEVE_BLEND, Math.abs(x))

export type Wearer = {
  /** index of their own size in the size run */
  size: number
  /** half hip width in the shirt's space; the hem never closes inside it */
  hip: number
}

/** Moves one shirt vertex to where that garment, in that size, hangs on this person. */
export function fitPoint(
  [x, y, z]: [number, number, number],
  cut: Silhouette,
  size: number,
  wearer: Wearer,
): [number, number, number] {
  const step = size - wearer.size
  const wide = Math.min(1.24, Math.max(cut.bodyWidth * (1 + 0.045 * step), (wearer.hip + 0.018) / HEM_HALF))
  const long = cut.bodyLength * (1 + 0.024 * step)
  const reach = 1 + (cut.sleeve - 1) * 0.5 + 0.022 * step
  // the collar keeps its size, ease opens below it
  const ease = 1 + (wide - 1) * smoothstep(TOP, 1.2, y)
  const w = sleeveWeight(x)
  // the shoulder seam moves out with the body, the cuff stays on the wrist
  const seam = Math.sign(x) * SLEEVE_START * (ease - 1) * Math.min(1, y / 1.33)
  return [
    x * ease * (1 - w) + (x + seam) * w,
    TOP - (TOP - y) * (long * (1 - w) + reach * w),
    z * (cut.depth ?? 1) * (1 + 0.02 * step),
  ]
}
