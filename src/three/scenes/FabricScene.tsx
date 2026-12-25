import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import {
  CLOTH_CENTER_Y_HANDOFF,
  CLOTH_CENTER_Y_WEAVE,
  CLOTH_HEIGHT,
  CLOTH_WIDTH,
  clothDrapeOffset,
} from '../../lib/cloth'
import { clamp01, easeCamera, view } from '../../lib/scenes'
import { dye, still } from '../air'
import { DYE_GAIN, createTwillMaterial } from '../fabricMaterial'
import { useNarrowView } from '../useNarrowView'

/**
 * Scene 03 — Dark-Lit Sculpted Heavyweight Twill/Herringbone Drapery (`view.progress = 3.00..4.00`).
 *
 * 100% opaque (`transparent: false`, `depthWrite: true`), matching `ThreadScene` 1.00
 * at `p = 0.00` (`[0, 0.04, -0.02]`, `foldAmp = 0.18`). Smoothly evolves bias-drape
 * folds `0.18 -> 1.0` while a physical studio grazing key sweeps `-5.2 -> +5.2`.
 */
export function FabricScene() {
  const narrow = useNarrowView()
  const root = useRef<THREE.Group>(null)
  const clothMesh = useRef<THREE.Mesh>(null)
  const sweepKey = useRef<THREE.DirectionalLight>(null)
  const prevFoldAmp = useRef(-1)
  const camera = useThree((s) => s.camera)

  // the hand on the cloth: where it points, where the cloth has followed to, how hard it presses
  const hand = useMemo(
    () => ({
      ndc: new THREE.Vector2(),
      movedAt: -Infinity,
      aim: new THREE.Vector3(),
      at: new THREE.Vector3(),
      press: 0,
    }),
    [],
  )
  const ray = useMemo(() => new THREE.Raycaster(), [])
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), [])

  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      hand.ndc.set((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2)
      hand.movedAt = performance.now()
    }
    window.addEventListener('pointermove', onPointer, { passive: true })
    window.addEventListener('pointerdown', onPointer, { passive: true })
    return () => {
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('pointerdown', onPointer)
    }
  }, [hand])


  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(CLOTH_WIDTH, CLOTH_HEIGHT, 112, 72)
    geo.userData.rest = Float32Array.from(geo.attributes.position.array)
    geo.userData.drape = Float32Array.from(geo.attributes.position.array)
    return geo
  }, [])

  const material = useMemo(createTwillMaterial, [])

  const tmpOffset = useMemo<[number, number, number]>(() => [0, 0, 0], [])

  useEffect(() => {
    return () => {
      geometry.dispose()
      material.dispose()
    }
  }, [geometry, material])

  useFrame((_, delta) => {
    if (root.current) {
      root.current.visible = view.progress >= 3.0 && view.progress < 4.0
      if (!root.current.visible) return
    }
    const p = clamp01(view.progress - 3.0)
    dye(material.color, DYE_GAIN)

    // Smooth bias-drape folds evolving gracefully 0.18 -> 1.0
    const foldAmp = 0.18 + 0.82 * easeCamera(clamp01(p / 0.72))
    const refold = Math.abs(foldAmp - prevFoldAmp.current) > 1e-4
    const drape = geometry.userData.drape as Float32Array
    if (refold) {
      prevFoldAmp.current = foldAmp
      const rest = geometry.userData.rest as Float32Array
      for (let i = 0; i < drape.length; i += 3) {
        clothDrapeOffset(rest[i], rest[i + 1], foldAmp, tmpOffset)
        drape[i] = rest[i] + tmpOffset[0]
        drape[i + 1] = rest[i + 1] + tmpOffset[1]
        drape[i + 2] = tmpOffset[2]
      }
    }

    // Touch: the cloth gives under the pointer, trails behind it, and eases back once it rests
    const dt = Math.min(delta, 0.05)
    const touching = !still() && performance.now() - hand.movedAt < 900
    if (touching && clothMesh.current) {
      ray.setFromCamera(hand.ndc, camera)
      if (ray.ray.intersectPlane(plane, hand.aim)) clothMesh.current.worldToLocal(hand.aim)
      if (hand.press < 0.02) hand.at.copy(hand.aim)
    }
    const pressed = hand.press > 0.002
    hand.press = THREE.MathUtils.damp(hand.press, touching ? 1 : 0, touching ? 7 : 2.6, dt)
    hand.at.lerp(hand.aim, 1 - Math.exp(-6 * dt))

    if (refold || pressed || hand.press > 0.002) {
      const pullX = THREE.MathUtils.clamp(hand.aim.x - hand.at.x, -0.3, 0.3) * 0.6 * hand.press
      const pullY = THREE.MathUtils.clamp(hand.aim.y - hand.at.y, -0.3, 0.3) * 0.6 * hand.press
      const pos = geometry.attributes.position as THREE.BufferAttribute
      const out = pos.array as Float32Array
      for (let i = 0; i < out.length; i += 3) {
        const dx = drape[i] - hand.at.x
        const dy = drape[i + 1] - hand.at.y
        const g = Math.exp(-(dx * dx + dy * dy) / 0.11)
        out[i] = drape[i] + pullX * g
        out[i + 1] = drape[i + 1] + pullY * g
        // the dent, with a soft rise around it where the cloth is pushed aside
        out[i + 2] = drape[i + 2] + hand.press * (0.09 * Math.exp(-(dx * dx + dy * dy) / 0.4) - 0.27 * g)
      }
      pos.needsUpdate = true
      geometry.computeVertexNormals()
    }

    // Center & Z ease smoothly from ThreadScene handoff (y=0.04, z=-0.02) -> ShapeScene handoff (y=0.05, z=0)
    const poseK = easeCamera(clamp01(p / 0.35))
    if (clothMesh.current) {
      const y = THREE.MathUtils.lerp(CLOTH_CENTER_Y_WEAVE, CLOTH_CENTER_Y_HANDOFF, poseK)
      const z = THREE.MathUtils.lerp(-0.02, 0, poseK)
      clothMesh.current.position.set(0, y, z)
    }

    // 0.20..0.95: sweeping left-to-right physical grazing key (lx: -5.2 -> +5.2)
    if (sweepKey.current) {
      const sweepK = easeCamera(clamp01((p - 0.2) / 0.75))
      const lx = THREE.MathUtils.lerp(-5.2, 5.2, sweepK)
      sweepKey.current.position.set(lx, 1.8, 2.2)
    }
  })

  return (
    <group ref={root} scale={narrow ? 0.78 : 1}>
      <hemisphereLight args={['#FBF8F5', '#332E2B', 0.24]} />

      {/* Sweeping left-to-right grazing studio key carving velvety valleys & satin crests */}
      <directionalLight
        ref={sweepKey}
        position={[-5.2, 1.8, 2.2]}
        color="#FFFDFB"
        intensity={2.9}
        castShadow={false}
      />

      {/* Warm champagne counter-rim */}
      <directionalLight position={[3.6, -1.4, -1.6]} color="#E6C28B" intensity={1.6} />

      <mesh
        ref={clothMesh}
        geometry={geometry}
        material={material}
        position={[0, CLOTH_CENTER_Y_WEAVE, -0.02]}
        renderOrder={1}
      />
    </group>
  )
}
