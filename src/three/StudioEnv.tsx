import { useEffect } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'

/**
 * A studio light probe, painted in a canvas so the site needs no HDR file.
 * Three soft sources: a cool key high on the left, a warm fill on the right,
 * and a dim floor. Physical cloth needs this; without it the sheen and the
 * roughness maps have nothing to reflect and the garment looks like plastic.
 */
function paintStudio(): HTMLCanvasElement {
  const w = 1024
  const h = 512
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!

  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#f2efe8')
  sky.addColorStop(0.45, '#b9ae9c')
  sky.addColorStop(0.5, '#777a65')
  sky.addColorStop(1, '#454139')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)

  const glow = (x: number, y: number, rx: number, ry: number, colour: string, alpha: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry))
    g.addColorStop(0, colour)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.globalCompositeOperation = 'lighter'
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  // key softbox, high left
  glow(w * 0.24, h * 0.22, w * 0.2, h * 0.16, '#f2efe8', 0.9)
  // broad top light
  glow(w * 0.5, h * 0.08, w * 0.42, h * 0.1, '#f2efe8', 0.5)
  // warm rim, right
  glow(w * 0.78, h * 0.34, w * 0.16, h * 0.18, '#d5cabb', 0.6)
  // faint cool bounce, low left
  glow(w * 0.08, h * 0.62, w * 0.14, h * 0.14, '#777a65', 0.28)

  return canvas
}

// One probe per renderer: the stage and each product viewer have their own canvas.
const probes = new WeakMap<THREE.WebGLRenderer, THREE.Texture>()

export function StudioEnv({ intensity = 0.9 }: { intensity?: number }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)

  useEffect(() => {
    let probe = probes.get(gl)
    if (!probe) {
      const source = new THREE.CanvasTexture(paintStudio())
      source.mapping = THREE.EquirectangularReflectionMapping
      source.colorSpace = THREE.SRGBColorSpace
      const pmrem = new THREE.PMREMGenerator(gl)
      pmrem.compileEquirectangularShader()
      probe = pmrem.fromEquirectangular(source).texture
      probes.set(gl, probe)
      source.dispose()
      pmrem.dispose()
    }

    scene.environment = probe
    scene.environmentIntensity = intensity

    return () => {
      scene.environment = null
    }
  }, [gl, scene, intensity])

  return null
}
