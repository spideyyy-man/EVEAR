import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'

/**
 * Dark Luxury Dual-Temperature Studio PMREM Environment (1024×512 equirectangular).
 *
 * Deep obsidian-slate cyclorama base provides rich negative fill so curved threads,
 * brushed obsidian-bronze titanium, and woven garments carve deep sculpted shadows
 * framed by crisp cool-platinum and warm champagne-gold grazing highlights.
 */
function paintDarkStudio(): HTMLCanvasElement {
  const w = 1024
  const h = 512
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!

  // Deep dark cyclorama base gradient: #08090D zenith -> #13151C horizon -> #090A0E nadir
  const room = ctx.createLinearGradient(0, 0, 0, h)
  room.addColorStop(0.0, '#0B0B0B')
  room.addColorStop(0.32, '#101010')
  room.addColorStop(0.5, '#1A1A1A')
  room.addColorStop(0.7, '#121212')
  room.addColorStop(1.0, '#0C0C0C')
  ctx.fillStyle = room
  ctx.fillRect(0, 0, w, h)

  // Feathered studio strip / softbox helper with crisp core and soft outer falloff
  const strip = (
    cx: number,
    cy: number,
    width: number,
    height: number,
    colorHex: string,
    alpha: number,
    feather = 0.28,
  ) => {
    const x = cx - width * 0.5
    const y = cy - height * 0.5
    ctx.save()

    // Vertical falloff envelope
    const vGrad = ctx.createLinearGradient(0, y, 0, y + height)
    vGrad.addColorStop(0, 'rgba(0,0,0,0)')
    vGrad.addColorStop(feather, colorHex)
    vGrad.addColorStop(1 - feather, colorHex)
    vGrad.addColorStop(1, 'rgba(0,0,0,0)')

    // Horizontal radial-like strip mask via offscreen or clipped gradient passes
    const hGrad = ctx.createLinearGradient(x, 0, x + width, 0)
    hGrad.addColorStop(0, 'rgba(0,0,0,0)')
    hGrad.addColorStop(feather, 'rgba(255,255,255,1)')
    hGrad.addColorStop(1 - feather, 'rgba(255,255,255,1)')
    hGrad.addColorStop(1, 'rgba(0,0,0,0)')

    // Draw into an offscreen region? Simpler: radial-scaled ellipse or layered horizontal rects
    const steps = 16
    for (let s = 0; s < steps; s++) {
      const t = s / (steps - 1)
      const inset = t * width * feather
      const sliceAlpha = (alpha / steps) * 2.2
      ctx.globalAlpha = Math.min(1, sliceAlpha)
      ctx.fillStyle = vGrad
      ctx.fillRect(x + inset, y, Math.max(1, width - inset * 2), height)
    }
    void hGrad
    ctx.restore()
  }

  // 1. Crisp warm-white vertical softbox key at upper-left azimuth
  strip(w * 0.24, h * 0.28, w * 0.14, h * 0.38, '#FBF9F7', 0.85, 0.32)
  strip(w * 0.24, h * 0.28, w * 0.05, h * 0.3, '#FFFFFF', 0.62, 0.22)

  // 2. Warm champagne-gold vertical rim strip (#F2D8B2) at upper-right azimuth
  strip(w * 0.77, h * 0.3, w * 0.11, h * 0.4, '#F2D8B2', 0.82, 0.3)
  strip(w * 0.77, h * 0.3, w * 0.036, h * 0.32, '#FAE7C8', 0.58, 0.2)

  // 3. Subtle overhead ceiling diffuser for top-crest sheen
  strip(w * 0.5, h * 0.09, w * 0.42, h * 0.11, '#EDEBEA', 0.42, 0.35)

  // 4. Restrained soft rear kicker (#9FB2C8) at low intensity
  strip(w * 0.92, h * 0.44, w * 0.12, h * 0.26, '#C0BFC0', 0.26, 0.36)
  strip(w * 0.06, h * 0.44, w * 0.1, h * 0.22, '#C0BFC0', 0.2, 0.36)

  // 5. Very subtle warm floor bounce strip so lower bevels never crush to pure #000000
  strip(w * 0.5, h * 0.82, w * 0.65, h * 0.14, '#2A2520', 0.35, 0.4)

  return canvas
}

const probes = new WeakMap<THREE.WebGLRenderer, THREE.Texture>()

export function StudioEnv({ intensity = 0.95 }: { intensity?: number }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)

  const [restores, setRestores] = useState(0)

  // three re-uploads textures after a lost context, but the baked probe lives only on the GPU
  useEffect(() => {
    const canvas = gl.domElement
    const onRestored = () => {
      probes.delete(gl)
      setRestores((n) => n + 1)
    }
    canvas.addEventListener('webglcontextrestored', onRestored)
    return () => canvas.removeEventListener('webglcontextrestored', onRestored)
  }, [gl])

  useEffect(() => {
    let probe = probes.get(gl)
    if (!probe) {
      const source = new THREE.CanvasTexture(paintDarkStudio())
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
  }, [gl, scene, intensity, restores])

  return null
}
