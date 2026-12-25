export const CLOTH_WIDTH = 3.4
export const CLOTH_HEIGHT = 2.15
export const CLOTH_CENTER_Y_WEAVE = 0.04
export const CLOTH_CENTER_Y_HANDOFF = 0.05

/**
 * Deterministic, C-infinity smooth sculptural 3D drapery displacement [dx, dy, dz]
 * shared between Scene 04 (Fabric Reveal) and Scene 05 (Shirt Formation start).
 * Produces diagonal bias-drape pleats (up to +/-0.26 depth), vertical hanging
 * weight, and a gentle organic curved hem ripple with zero v=0.5 mid-seam.
 */
export function clothDrapeOffset(
  x: number,
  yLocal: number,
  foldAmp: number,
  out: [number, number, number] = [0, 0, 0],
): [number, number, number] {
  const u = x / (CLOTH_WIDTH * 0.5) // -1..1
  const v = yLocal / (CLOTH_HEIGHT * 0.5) // -1..1

  // C-infinity smooth edge envelope (zero Math.abs/Math.min kinks across u=0 or v=0)
  const edgeWeight = 0.56 + 0.44 * Math.tanh(u * u * 0.95 + v * v * 0.45)

  // Sculpted diagonal bias-drape pleats + vertical hanging weight
  const biasPhase = u * Math.PI * 2.15 + v * 1.35
  const primary = Math.sin(biasPhase) * 0.165
  const secondary = Math.cos(u * Math.PI * 1.35 - v * 1.25) * 0.075
  const tertiary = Math.sin(u * Math.PI * 3.4 + v * 1.65) * 0.022

  // Gentle organic curved hem ripple concentrated smoothly toward lower edge (v < 0)
  const lowerWeight = 0.5 * (1 - Math.tanh(v * 1.45))
  const hemRipple = Math.sin(u * Math.PI * 4.2 + 0.4) * 0.018 * lowerWeight

  const dz = ((primary + secondary + tertiary) * edgeWeight + hemRipple) * foldAmp

  // Smooth edge billow & hanging gravity pull along troughs (zero piecewise clamps)
  const troughPull = 0.5 + 0.5 * Math.tanh((-dz - 0.04) / 0.12)
  const dx = -u * 0.056 * foldAmp * (0.35 + 0.65 * troughPull)
  const waveY = Math.sin(biasPhase)
  const dy =
    (-v * 0.026 * (0.38 + 0.62 * waveY * waveY) -
      0.024 * (1 - u * u * 0.65) * lowerWeight) *
    foldAmp

  out[0] = dx
  out[1] = dy
  out[2] = dz
  return out
}

export function clothDrapeZ(x: number, yLocal: number, foldAmp: number): number {
  return clothDrapeOffset(x, yLocal, foldAmp)[2]
}
