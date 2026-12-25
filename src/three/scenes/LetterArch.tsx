import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { buildEverLogo } from '../../lib/glyphs'
import { clamp01, easeCamera, view } from '../../lib/scenes'
import { getStoneBronzeGrain } from '../../lib/textures'
import { air, tint } from '../air'
import { useNarrowView } from '../useNarrowView'
import { buildBraidedYarnGeometry, createBraidedYarnMaterial } from '../yarn'

const LOGO_Y = 0.22

/**
 * Scene 01 — Monumental EVER Inside the Dark Obsidian Chamber (`progress 1.00..2.00`).
 *
 * Machined satin brushed warm-platinum / champagne-titanium (`#C2B9A8`) wordmark
 * (`buildEverLogo(0.18)`), 100% opaque, emerging smoothly out of tunnel depth fog
 * (`z: -9.5 -> 0`) in front of a dark architectural cyclorama vignette disc.
 * From 0.55..1.00, a couture 6-ply braided silk thread sweeps in a graceful 3D S-arc
 * from behind E, around the front of R, and forward-right toward the banking camera.
 */
export function LetterArch() {
  const narrow = useNarrowView()
  const root = useRef<THREE.Group>(null)
  const logoGroup = useRef<THREE.Group>(null)
  const hairlineMesh = useRef<THREE.Mesh>(null)
  const floorMesh = useRef<THREE.Mesh>(null)
  const yarnMesh = useRef<THREE.Mesh>(null)

  const grainMap = useMemo(getStoneBronzeGrain, [])

  const { parts, height } = useMemo(() => buildEverLogo(0.18), [])

  const logoMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#C2B9A8',
        roughness: 0.28,
        metalness: 0.72,
        roughnessMap: grainMap,
        bumpMap: grainMap,
        bumpScale: 0.005,
        clearcoat: 0.14,
        clearcoatRoughness: 0.34,
        envMapIntensity: 1.35,
        transparent: false,
        depthWrite: true,
      }),
    [grainMap],
  )

  const backdropUniforms = useMemo(
    () => ({
      uOpacity: { value: 0 },
      uCenterColor: { value: new THREE.Color('#191C24') },
      uEdgeColor: { value: air },
    }),
    [],
  )

  const backdropMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: backdropUniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec2 vUv;
          uniform float uOpacity;
          uniform vec3 uCenterColor;
          uniform vec3 uEdgeColor;
          void main() {
            float dist = clamp(length(vUv - 0.5) * 2.0, 0.0, 1.0);
            float falloff = pow(1.0 - smoothstep(0.0, 1.0, dist), 1.85);
            vec3 col = mix(uEdgeColor, uCenterColor, falloff);
            gl_FragColor = vec4(col, falloff * 0.92 * uOpacity);
            #include <colorspace_fragment>
          }
        `,
      }),
    [backdropUniforms],
  )

  const hairlineMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#C9AD82',
        roughness: 0.48,
        metalness: 0.45,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    [],
  )

  const shadowMat = useMemo(
    () =>
      new THREE.ShadowMaterial({
        color: '#040507',
        opacity: 0.32,
        transparent: true,
        depthWrite: false,
      }),
    [],
  )

  const yarnGeo = useMemo(() => {
    // Sweeping 3D S-arc weaving from behind E, arcing cleanly in front of R,
    // and sweeping diagonally forward-right toward [3.4, -0.28, 3.8]
    const pts = [
      new THREE.Vector3(-1.55, -0.06, -0.9),
      new THREE.Vector3(-0.1, -0.34, -0.45),
      new THREE.Vector3(1.42, -0.2, 0.28),
      new THREE.Vector3(2.38, -0.3, 1.85),
      new THREE.Vector3(3.4, -0.28 - LOGO_Y, 3.8),
    ]
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5)
    return buildBraidedYarnGeometry({
      curve,
      tubularSegments: 220,
      radialSegments: 8,
      baseRadius: 0.016,
      twists: 24,
      primaryPlies: 6,
      whisperPlies: 2,
      taperStart: 0.04,
      taperEnd: 0.06,
    })
  }, [])

  const {
    material: yarnMaterial,
    depthMaterial: yarnDepthMaterial,
    uniforms: yarnUniforms,
  } = useMemo(
    () =>
      createBraidedYarnMaterial({
        initialDraw: 0,
        initialTail: 0,
        normalScale: 0.9,
        rimWarmHex: '#F5E6C8',
        rimCoolHex: '#DCE8F6',
        rimIntensity: 0.68,
        cacheKeySuffix: 'letterarch',
      }),
    [],
  )

  useEffect(() => {
    return () => {
      parts.forEach((g) => g.dispose())
      yarnGeo.dispose()
      logoMaterial.dispose()
      backdropMaterial.dispose()
      hairlineMaterial.dispose()
      yarnMaterial.dispose()
      yarnDepthMaterial.dispose()
      shadowMat.dispose()
    }
  }, [
    parts,
    yarnGeo,
    logoMaterial,
    backdropMaterial,
    hairlineMaterial,
    yarnMaterial,
    yarnDepthMaterial,
    shadowMat,
  ])

  useFrame(() => {
    const raw = view.progress - 1.0
    const p = clamp01(raw)
    const baseScale = narrow ? 0.64 : 0.96

    // 100% opaque Z-depth emergence out of tunnel fog (0.00..0.55) -> monumental hold (0.55..0.76)
    // -> smooth recede into deep chamber fog as camera banks right (0.76..1.00)
    let scale = 0.72
    let slideX = 0
    let slideZ = -9.5
    let chamberPresence = 0

    if (p <= 0.55) {
      const k = easeCamera(p / 0.55)
      scale = 0.72 + (1.0 - 0.72) * k
      slideZ = -9.5 * (1 - k)
      chamberPresence = easeCamera(clamp01((p + 0.02) / 0.38))
    } else if (p < 0.76) {
      scale = 1.0
      slideZ = 0
      chamberPresence = 1
    } else {
      const k = easeCamera(clamp01((p - 0.76) / 0.24))
      scale = 1.0 - 0.32 * k
      slideX = -1.4 * k
      slideZ = -16.0 * k
      chamberPresence = 1 - k
    }

    const totalScale = scale * baseScale
    const active = raw > -0.025 && raw < 1.02

    backdropUniforms.uOpacity.value = chamberPresence
    tint(backdropUniforms.uCenterColor.value, 2.2)
    hairlineMaterial.opacity = 0.42 * chamberPresence
    shadowMat.opacity = 0.32 * chamberPresence

    if (logoGroup.current) {
      logoGroup.current.visible = active && p < 0.995
      logoGroup.current.scale.setScalar(totalScale)
      logoGroup.current.position.set(slideX, LOGO_Y, slideZ)
    }

    const baseY = LOGO_Y - height * 0.5 * totalScale
    if (hairlineMesh.current) {
      hairlineMesh.current.position.y = baseY
      hairlineMesh.current.visible = chamberPresence > 0.01
    }

    if (floorMesh.current) {
      floorMesh.current.position.y = baseY - 0.002
      floorMesh.current.visible = chamberPresence > 0.01
    }

    // 0.55..1.00: sweeping S-arc silk thread grows around EVER toward banking camera
    // 1.00..1.14: uTail glides smoothly forward with zero alpha ghosting
    const yarnDraw = p > 0.55 ? easeCamera(clamp01((p - 0.55) / 0.45)) : 0
    const yarnTail = raw > 1.0 ? easeCamera(clamp01((raw - 1.0) / 0.14)) : 0
    yarnUniforms.uDraw.value = yarnDraw
    yarnUniforms.uTail.value = yarnTail

    if (yarnMesh.current) {
      yarnMesh.current.visible = yarnDraw > 0.002 && yarnTail < 0.996
      yarnMesh.current.scale.setScalar(baseScale)
      yarnMesh.current.position.set(0, LOGO_Y, 0)
    }

    if (root.current) {
      root.current.visible = view.progress >= 0.98 && view.progress < 2.16
    }
  })

  return (
    <group ref={root}>
      {/* Subtle cool-slate chamber ambient fill */}
      <hemisphereLight args={['#D8E0EB', '#1A1D24', 0.48]} />

      {/* 1. Primary Front-Upper-Left Sculpting Key */}
      <directionalLight
        position={[-2.8, 3.4, 5.8]}
        color="#F6F2EA"
        intensity={2.8}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0002}
        shadow-normalBias={0.012}
        shadow-radius={8}
        shadow-camera-left={-4}
        shadow-camera-right={4}
        shadow-camera-top={3}
        shadow-camera-bottom={-3}
        shadow-camera-near={1}
        shadow-camera-far={16}
      />

      {/* 2. Warm Champagne Right Bevel Rim */}
      <directionalLight position={[4.8, 1.5, 2.6]} color="#E9C68D" intensity={3.1} />

      {/* 3. Cool Architectural Left Fill / Rim */}
      <directionalLight position={[-4.8, -0.6, 2.8]} color="#B8CCE0" intensity={1.35} />

      {/* Dark architectural cyclorama ambient vignette disc behind EVER */}
      <mesh position={[0, LOGO_Y, -3.8]} material={backdropMaterial} renderOrder={0}>
        <circleGeometry args={[6.4, 64]} />
      </mesh>

      {/* Monumental EVER satin pewter-champagne titanium wordmark */}
      <group ref={logoGroup} position={[0, LOGO_Y, -9.5]}>
        {parts.map((geo, idx) => (
          <mesh key={idx} geometry={geo} material={logoMaterial} castShadow />
        ))}
      </group>

      {/* Outgoing sweeping S-arc multi-ply braided silk yarn (0.55 -> 1.00) */}
      <mesh
        ref={yarnMesh}
        geometry={yarnGeo}
        material={yarnMaterial}
        customDepthMaterial={yarnDepthMaterial}
        position={[0, LOGO_Y, 0]}
        renderOrder={2}
        frustumCulled={false}
      />

      {/* Dark chamber shadow floor */}
      <mesh
        ref={floorMesh}
        position={[0, LOGO_Y - 0.5, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        renderOrder={1}
        material={shadowMat}
      >
        <planeGeometry args={[28, 28]} />
      </mesh>

      {/* Whisper-subtle champagne architectural baseline hairline */}
      <mesh
        ref={hairlineMesh}
        position={[0, LOGO_Y - 0.5, -1.2]}
        renderOrder={0}
        material={hairlineMaterial}
      >
        <planeGeometry args={[18, 0.006]} />
      </mesh>
    </group>
  )
}
