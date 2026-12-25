import * as THREE from 'three'

let weaveAlbedo: THREE.CanvasTexture | null = null
let weaveNormal: THREE.CanvasTexture | null = null
let weaveGrain: THREE.CanvasTexture | null = null
let weaveBump: THREE.CanvasTexture | null = null
let stoneBronzeGrain: THREE.CanvasTexture | null = null
let spunThreadNormal: THREE.CanvasTexture | null = null
let spunThreadBump: THREE.CanvasTexture | null = null
let darkTwillAlbedo: THREE.CanvasTexture | null = null
let darkTwillNormal: THREE.CanvasTexture | null = null
let darkTwillRoughness: THREE.CanvasTexture | null = null

function createRng(seedInit: number) {
  let seed = seedInit >>> 0
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
}

/** Periodic 2D integer hash returning [-0.5, +0.5] with exact wrap mod `period`. */
function periodicNoise(x: number, y: number, period: number, seed: number): number {
  const wx = ((x % period) + period) % period
  const wy = ((y % period) + period) % period
  let h = (wx * 374761393 + wy * 668265263 + seed * 1442695041) | 0
  h = ((h ^ (h >>> 13)) * 1274126177) | 0
  h = h ^ (h >>> 16)
  return (h >>> 0) / 4294967296 - 0.5
}

/**
 * Deterministic 512x512 plain-weave cotton poplin heightfield (0..1).
 * Uses exact integer cell span (freq = 32 -> 16px/thread, even parity) and C-infinity
 * trigonometric interlacing so wrap boundaries and tile seams are strictly invisible.
 */
function buildPoplinHeightfield(size: number, freq: number): Float32Array {
  const data = new Float32Array(size * size)

  for (let y = 0; y < size; y++) {
    const phiV = (y / size) * Math.PI * 2 * freq
    const halfV = phiV * 0.5
    const weftCross = 0.5 + 0.5 * Math.cos(phiV)
    const cosHalfV = Math.cos(halfV)

    for (let x = 0; x < size; x++) {
      const phiU = (x / size) * Math.PI * 2 * freq
      const halfU = phiU * 0.5
      const warpCross = 0.5 + 0.5 * Math.cos(phiU)
      const undulate = Math.cos(halfU) * cosHalfV

      const warpWeight = 0.58 + 0.34 * undulate
      const weftWeight = 0.58 - 0.34 * undulate
      const hWarp = warpCross * warpWeight
      const hWeft = weftCross * weftWeight

      // Smooth C-infinity blend (zero piecewise seam)
      const diff = hWarp - hWeft
      const smoothMax = 0.5 * (hWarp + hWeft + Math.sqrt(diff * diff + 0.015))
      const fiberMicro = periodicNoise(x, y, size, 4207) * 0.032

      data[y * size + x] = smoothMax * 0.88 + (hWarp + hWeft) * 0.06 + fiberMicro
    }
  }
  return data
}

/**
 * Deterministic 512x512 cotton poplin albedo/diffuse weave map.
 * Warm undyed #EFEAE1 base with delicate #DFD7C9 alternating warp/weft threads,
 * periodic organic slub variation, mipmaps, and anisotropy 16.
 */
export function getWeaveAlbedo(): THREE.CanvasTexture {
  if (weaveAlbedo) return weaveAlbedo
  const size = 512
  const freq = 32
  const rand = createRng(7719)
  const cellSpan = size / freq // 16 exact

  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(size, size)

  // Base #EFEAE1 (239, 234, 225) -> Thread valley #DFD7C9 (223, 215, 201)
  const baseR = 239
  const baseG = 234
  const baseB = 225
  const threadR = 223
  const threadG = 215
  const threadB = 201

  // Precompute subtle per-thread slub offsets for authentic spun yarn
  const warpSlub = new Float32Array(freq)
  const weftSlub = new Float32Array(freq)
  for (let i = 0; i < freq; i++) {
    warpSlub[i] = (rand() - 0.5) * 0.13
    weftSlub[i] = (rand() - 0.5) * 0.13
  }

  for (let y = 0; y < size; y++) {
    const phiV = (y / size) * Math.PI * 2 * freq
    const weftCross = 0.5 + 0.5 * Math.cos(phiV)
    const cosHalfV = Math.cos(phiV * 0.5)
    const row = Math.floor(((y + cellSpan * 0.5) % size) / cellSpan)

    for (let x = 0; x < size; x++) {
      const phiU = (x / size) * Math.PI * 2 * freq
      const warpCross = 0.5 + 0.5 * Math.cos(phiU)
      const undulate = Math.cos(phiU * 0.5) * cosHalfV
      const col = Math.floor(((x + cellSpan * 0.5) % size) / cellSpan)

      const warpBias = 0.5 + 0.36 * undulate
      const crown = warpCross * warpBias + weftCross * (1 - warpBias)
      // Slub is weighted by thread profile so transitions happen smoothly in troughs
      const slub =
        warpSlub[col] * warpCross * (0.5 + 0.5 * undulate) +
        weftSlub[row] * weftCross * (0.5 - 0.5 * undulate) +
        periodicNoise(x, y, size, 7719) * 0.036
      const t = Math.min(1, Math.max(0, crown + slub))

      const i = (y * size + x) * 4
      img.data[i] = Math.round(threadR + (baseR - threadR) * t)
      img.data[i + 1] = Math.round(threadG + (baseG - threadG) * t)
      img.data[i + 2] = Math.round(threadB + (baseB - threadB) * t)
      img.data[i + 3] = 255
    }
  }

  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(18, 12)
  tex.anisotropy = 16
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  weaveAlbedo = tex
  return tex
}

/** Procedural weave normal map. Periodic plain-weave poplin with mipmaps & anisotropy 16. */
export function getWeaveNormal(): THREE.CanvasTexture {
  if (weaveNormal) return weaveNormal
  const size = 512
  const freq = 32
  const heights = buildPoplinHeightfield(size, freq)

  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(size, size)

  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size
    const wy = ((y % size) + size) % size
    return heights[wy * size + wx]
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = sample(x + 1, y) - sample(x - 1, y)
      const dy = sample(x, y + 1) - sample(x, y - 1)
      const nx = -dx * 2.35
      const ny = -dy * 2.35
      const nz = 1.0
      const len = Math.hypot(nx, ny, nz)
      const i = (y * size + x) * 4
      img.data[i] = Math.round(((nx / len) * 0.5 + 0.5) * 255)
      img.data[i + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255)
      img.data[i + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255)
      img.data[i + 3] = 255
    }
  }

  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(18, 12)
  tex.anisotropy = 16
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  weaveNormal = tex
  return tex
}

/** Deterministic periodic cotton poplin roughness map (matte, zero specular sparkle). */
export function getWeaveGrain(): THREE.CanvasTexture {
  if (weaveGrain) return weaveGrain
  const size = 512
  const freq = 32
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(size, size)

  for (let y = 0; y < size; y++) {
    const weftBand = Math.cos((y / size) * Math.PI * 2 * freq) * 7
    for (let x = 0; x < size; x++) {
      const warpBand = Math.cos((x / size) * Math.PI * 2 * freq) * 7
      const slub = periodicNoise(x, y, size, 9012) * 16
      const val = Math.min(255, Math.max(198, Math.round(232 + weftBand + warpBand + slub)))
      const i = (y * size + x) * 4
      img.data[i] = val
      img.data[i + 1] = val
      img.data[i + 2] = val
      img.data[i + 3] = 255
    }
  }

  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(18, 12)
  tex.anisotropy = 16
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  weaveGrain = tex
  return tex
}

/** Deterministic fine poplin bump map paired with getWeaveNormal. */
export function getWeaveBump(): THREE.CanvasTexture {
  if (weaveBump) return weaveBump
  const size = 512
  const heights = buildPoplinHeightfield(size, 32)
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(size, size)

  for (let i = 0; i < size * size; i++) {
    const val = Math.min(255, Math.max(0, Math.round(heights[i] * 255)))
    const p = i * 4
    img.data[p] = val
    img.data[p + 1] = val
    img.data[p + 2] = val
    img.data[p + 3] = 255
  }

  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(18, 12)
  tex.anisotropy = 16
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  weaveBump = tex
  return tex
}

/** Periodic helical spun-cotton normal map for close-up single thread (Scene 01). */
export function getSpunThreadNormal(): THREE.CanvasTexture {
  if (spunThreadNormal) return spunThreadNormal
  const size = 256
  const heights = new Float32Array(size * size)

  for (let y = 0; y < size; y++) {
    const v = (y / size) * Math.PI * 2
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2
      // 3-ply twisted spun cotton yarn helix (periodic integer harmonics)
      const ply = 0.5 + 0.5 * Math.cos(u * 4 + v * 3)
      const fineTwist = 0.5 + 0.5 * Math.cos(u * 12 + v * 6)
      const fuzz = periodicNoise(x, y, size, 3109) * 0.08
      heights[y * size + x] = ply * 0.72 + fineTwist * 0.2 + fuzz
    }
  }

  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(size, size)

  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size
    const wy = ((y % size) + size) % size
    return heights[wy * size + wx]
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = sample(x + 1, y) - sample(x - 1, y)
      const dy = sample(x, y + 1) - sample(x, y - 1)
      const nx = -dx * 2.0
      const ny = -dy * 2.0
      const nz = 1.0
      const len = Math.hypot(nx, ny, nz)
      const i = (y * size + x) * 4
      img.data[i] = Math.round(((nx / len) * 0.5 + 0.5) * 255)
      img.data[i + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255)
      img.data[i + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255)
      img.data[i + 3] = 255
    }
  }

  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(96, 2)
  tex.anisotropy = 16
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  spunThreadNormal = tex
  return tex
}

/** Periodic helical spun-cotton bump map paired with getSpunThreadNormal. */
export function getSpunThreadBump(): THREE.CanvasTexture {
  if (spunThreadBump) return spunThreadBump
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(size, size)

  for (let y = 0; y < size; y++) {
    const v = (y / size) * Math.PI * 2
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2
      const ply = 0.5 + 0.5 * Math.cos(u * 4 + v * 3)
      const fineTwist = 0.5 + 0.5 * Math.cos(u * 12 + v * 6)
      const fuzz = periodicNoise(x, y, size, 3109) * 0.08
      const val = Math.min(255, Math.max(0, Math.round((ply * 0.72 + fineTwist * 0.2 + fuzz) * 255)))
      const i = (y * size + x) * 4
      img.data[i] = val
      img.data[i + 1] = val
      img.data[i + 2] = val
      img.data[i + 3] = 255
    }
  }

  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(96, 2)
  tex.anisotropy = 16
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  spunThreadBump = tex
  return tex
}

/** Deterministic fine brushed-stone / matte-bronze surface grain for architectural lettering. */
export function getStoneBronzeGrain(): THREE.CanvasTexture {
  if (stoneBronzeGrain) return stoneBronzeGrain
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(size, size)

  const rand = createRng(1337)

  for (let y = 0; y < size; y++) {
    const rowStreak = (rand() - 0.5) * 14
    for (let x = 0; x < size; x++) {
      const fine = (rand() - 0.5) * 24
      const val = Math.min(255, Math.max(0, Math.round(214 + rowStreak + fine)))
      const i = (y * size + x) * 4
      img.data[i] = val
      img.data[i + 1] = val
      img.data[i + 2] = val
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(2, 2)
  tex.anisotropy = 16
  tex.needsUpdate = true
  stoneBronzeGrain = tex
  return tex
}

export function disposeWeaveTextures() {
  weaveAlbedo?.dispose()
  weaveNormal?.dispose()
  weaveGrain?.dispose()
  weaveBump?.dispose()
  stoneBronzeGrain?.dispose()
  spunThreadNormal?.dispose()
  spunThreadBump?.dispose()
  darkTwillAlbedo?.dispose()
  darkTwillNormal?.dispose()
  darkTwillRoughness?.dispose()
  weaveAlbedo = null
  weaveNormal = null
  weaveGrain = null
  weaveBump = null
  stoneBronzeGrain = null
  spunThreadNormal = null
  spunThreadBump = null
  darkTwillAlbedo = null
  darkTwillNormal = null
  darkTwillRoughness = null
}

/**
 * Deterministic 512x512 2/2 diagonal luxury twill heightfield (0..1).
 * `freq = 32` (divisible by 4 -> exact 8 twill repeats per tile, zero seam).
 * Diagonal rib runs bottom-left to top-right (`+45deg` in canvas/UV space).
 */
function buildDarkTwillHeightfield(size: number, freq = 32): Float32Array {
  const data = new Float32Array(size * size)
  const twillShift = 0.25 // 4-thread 2/2 twill repeat

  for (let y = 0; y < size; y++) {
    const phiV = (y / size) * Math.PI * 2 * freq
    const weftCross = Math.pow(0.5 + 0.5 * Math.cos(phiV), 0.72)

    for (let x = 0; x < size; x++) {
      const phiU = (x / size) * Math.PI * 2 * freq
      const warpCross = Math.pow(0.5 + 0.5 * Math.cos(phiU), 0.72)

      // 2/2 diagonal twill dominance (+45deg rib)
      const diagPhase = (phiU + phiV) * twillShift
      const twillDom = Math.cos(diagPhase)
      const warpWeight = 0.54 + 0.42 * twillDom
      const weftWeight = 0.54 - 0.42 * twillDom

      // Subtle S-twist micro-filament ridge along each yarn
      const warpTwist = Math.cos(phiU * 3 + phiV) * 0.045 * warpCross
      const weftTwist = Math.cos(phiV * 3 + phiU) * 0.045 * weftCross

      const hWarp = warpCross * warpWeight + warpTwist
      const hWeft = weftCross * weftWeight + weftTwist

      const diff = hWarp - hWeft
      const smoothMax = 0.5 * (hWarp + hWeft + Math.sqrt(diff * diff + 0.012))
      const microSlub = periodicNoise(x, y, size, 6841) * 0.036

      data[y * size + x] = Math.min(1, Math.max(0, smoothMax * 0.9 + microSlub))
    }
  }
  return data
}

/**
 * 512x512 procedural dark luxury herringbone/twill weave albedo map.
 * Deep obsidian-charcoal (#20232A) valleys interwoven with fine slate (#363C47)
 * warp threads and warm champagne-sand (#7E725E) diagonal weft accents.
 */
export function getDarkTwillAlbedo(): THREE.CanvasTexture {
  if (darkTwillAlbedo) return darkTwillAlbedo
  const size = 512
  const freq = 32
  const rand = createRng(8842)
  const cellSpan = size / freq

  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(size, size)

  // Deep obsidian-charcoal #20232A, fine slate #363C47, warm champagne-sand #7E725E
  const valley = [0x20, 0x23, 0x2a]
  const slate = [0x36, 0x3c, 0x47]
  const champ = [0x7e, 0x72, 0x5e]

  const warpVar = new Float32Array(freq)
  const weftVar = new Float32Array(freq)
  for (let i = 0; i < freq; i++) {
    warpVar[i] = (rand() - 0.5) * 0.14
    weftVar[i] = (rand() - 0.5) * 0.14
  }

  for (let y = 0; y < size; y++) {
    const phiV = (y / size) * Math.PI * 2 * freq
    const weftCross = Math.pow(0.5 + 0.5 * Math.cos(phiV), 0.72)
    const row = Math.floor(((y + cellSpan * 0.5) % size) / cellSpan)

    for (let x = 0; x < size; x++) {
      const phiU = (x / size) * Math.PI * 2 * freq
      const warpCross = Math.pow(0.5 + 0.5 * Math.cos(phiU), 0.72)
      const col = Math.floor(((x + cellSpan * 0.5) % size) / cellSpan)

      const diagPhase = (phiU + phiV) * 0.25
      const twillDom = Math.cos(diagPhase)
      const warpWeight = 0.54 + 0.42 * twillDom
      const weftWeight = 0.54 - 0.42 * twillDom

      const hWarp = warpCross * warpWeight
      const hWeft = weftCross * weftWeight
      const total = Math.max(hWarp + hWeft, 1e-4)
      const isWeftShare = hWeft / total

      // Crest height above valley shadow
      const diff = hWarp - hWeft
      const crown = Math.min(
        1,
        Math.max(
          0,
          0.5 * (hWarp + hWeft + Math.sqrt(diff * diff + 0.012)) +
            warpVar[col] * warpCross * (1 - isWeftShare) +
            weftVar[row] * weftCross * isWeftShare +
            periodicNoise(x, y, size, 8842) * 0.04,
        ),
      )

      // Subtle champagne-sand diagonal thread sheen on weft crests & every 4th rib
      const champAccent = isWeftShare * (0.48 + 0.52 * Math.max(0, -twillDom)) * 0.72
      const threadR = slate[0] + (champ[0] - slate[0]) * champAccent
      const threadG = slate[1] + (champ[1] - slate[1]) * champAccent
      const threadB = slate[2] + (champ[2] - slate[2]) * champAccent

      const p = (y * size + x) * 4
      img.data[p] = Math.round(valley[0] + (threadR - valley[0]) * crown)
      img.data[p + 1] = Math.round(valley[1] + (threadG - valley[1]) * crown)
      img.data[p + 2] = Math.round(valley[2] + (threadB - valley[2]) * crown)
      img.data[p + 3] = 255
    }
  }

  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(8, 5)
  tex.anisotropy = 16
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  darkTwillAlbedo = tex
  return tex
}

/**
 * 512x512 deep tangent-space normal map for dark luxury twill/herringbone fabric.
 */
export function getDarkTwillNormal(): THREE.CanvasTexture {
  if (darkTwillNormal) return darkTwillNormal
  const size = 512
  const heights = buildDarkTwillHeightfield(size, 32)

  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(size, size)

  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size
    const wy = ((y % size) + size) % size
    return heights[wy * size + wx]
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = sample(x + 1, y) - sample(x - 1, y)
      const dy = sample(x, y + 1) - sample(x, y - 1)
      const nx = -dx * 3.15
      const ny = -dy * 3.15
      const nz = 1.0
      const len = Math.hypot(nx, ny, nz)
      const i = (y * size + x) * 4
      img.data[i] = Math.round(((nx / len) * 0.5 + 0.5) * 255)
      img.data[i + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255)
      img.data[i + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255)
      img.data[i + 3] = 255
    }
  }

  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(8, 5)
  tex.anisotropy = 16
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  darkTwillNormal = tex
  return tex
}

/**
 * 512x512 satin-weave roughness map for dark luxury twill/herringbone fabric:
 * velvety dark valleys (~0.95) and luminous diagonal weave crests (~0.52).
 */
export function getDarkTwillRoughness(): THREE.CanvasTexture {
  if (darkTwillRoughness) return darkTwillRoughness
  const size = 512
  const heights = buildDarkTwillHeightfield(size, 32)

  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(size, size)

  for (let i = 0; i < size * size; i++) {
    const h = heights[i]
    const r = 0.96 - h * (0.96 - 0.52)
    const byte = Math.min(255, Math.max(0, Math.round(r * 255)))
    const p = i * 4
    img.data[p] = byte
    img.data[p + 1] = byte
    img.data[p + 2] = byte
    img.data[p + 3] = 255
  }

  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(8, 5)
  tex.anisotropy = 16
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  darkTwillRoughness = tex
  return tex
}
