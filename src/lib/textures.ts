import * as THREE from 'three'

let stoneBronzeGrain: THREE.CanvasTexture | null = null

function createRng(seedInit: number) {
  let seed = seedInit >>> 0
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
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
