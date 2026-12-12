import * as THREE from 'three'

let weaveNormal: THREE.CanvasTexture | null = null
let weaveGrain: THREE.CanvasTexture | null = null

/** Procedural weave normal map. Overlapping warp and weft threads, no external asset. */
export function getWeaveNormal(): THREE.CanvasTexture {
  if (weaveNormal) return weaveNormal
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(size, size)
  const freq = 32
  const height = (x: number, y: number) => {
    const warp = Math.sin((x / size) * Math.PI * 2 * freq)
    const weft = Math.sin((y / size) * Math.PI * 2 * freq)
    const over = Math.sin((x / size) * Math.PI * 2 * 2) > 0 ? 1 : 0.7
    return (warp * 0.45 + weft * 0.45 * over) * 0.5 + Math.random() * 0.04
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = height(x + 1, y) - height(x - 1, y)
      const dy = height(x, y + 1) - height(x, y - 1)
      const nx = -dx * 2.2
      const ny = -dy * 2.2
      const len = Math.hypot(nx, ny, 1)
      const i = (y * size + x) * 4
      img.data[i] = ((nx / len) * 0.5 + 0.5) * 255
      img.data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255
      img.data[i + 2] = (1 / len / 1.4 + 0.28) * 255
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(12, 12)
  tex.anisotropy = 4
  tex.needsUpdate = true
  weaveNormal = tex
  return tex
}

/** Very subtle grain, used to break flat colour on cloth. */
export function getWeaveGrain(): THREE.CanvasTexture {
  if (weaveGrain) return weaveGrain
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, size, size)
  for (let i = 0; i < 9000; i++) {
    const a = 0.02 + Math.random() * 0.06
    ctx.fillStyle = `rgba(0,0,0,${a})`
    ctx.fillRect(Math.random() * size, Math.random() * size, 1, 1 + Math.random() * 2)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(3, 3)
  tex.anisotropy = 4
  weaveGrain = tex
  return tex
}

/** Radial vignette used by the light store floor. */
export function getVignetteTexture(): THREE.CanvasTexture {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.55, 'rgba(255,255,255,0.55)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function disposeWeaveTextures() {
  weaveNormal?.dispose()
  weaveGrain?.dispose()
  weaveNormal = null
  weaveGrain = null
}
