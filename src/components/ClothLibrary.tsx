import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { StudioEnv } from '../three/StudioEnv'
import { CLOTH_H, CLOTH_W, COLS, ROWS, createClothSim } from '../lib/clothSim'
import { createClothTouch } from '../lib/clothTouch'
import { fabricOf } from '../lib/fabrics'
import { getWeave } from '../lib/weave'
import { PRODUCTS, money } from '../lib/products'
import { openProduct, useOpenProduct } from '../lib/productModal'

/** Each cloth gets its own room: [product, colourway index, wall, ink on that wall]. */
const ROOMS = [
  { slug: 'the-quiet-one', colour: 0, wall: '#8a4632', ink: '#fbf3e6' },
  { slug: 'paper-thread', colour: 1, wall: '#35452f', ink: '#f4efdf' },
  { slug: 'the-negative-space', colour: 2, wall: '#d8cbb4', ink: '#2b1d14' },
  { slug: 'second-skin', colour: 2, wall: '#c3cdd0', ink: '#1b2a31' },
  { slug: 'field-study', colour: 2, wall: '#1f3843', ink: '#f6ecd6' },
  { slug: 'the-symbol', colour: 1, wall: '#4a1826', ink: '#fbe9d2' },
].map((r) => ({ ...r, product: PRODUCTS.find((p) => p.slug === r.slug)!, fabric: fabricOf(r.slug) }))

type Room = (typeof ROOMS)[number]
type Controls = { drop: () => void }

const RAIL_Y = 1.24
const FOV = 36
/** world height in view per unit of camera distance */
const VIEW = 2 * Math.tan((FOV * Math.PI) / 360)
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function Cloth({
  room,
  close,
  touch,
  controls,
}: {
  room: Room
  close: boolean
  touch: ReturnType<typeof createClothTouch>
  controls: React.RefObject<Controls | null>
}) {
  const { camera, gl, size } = useThree()
  const narrow = size.width < 760
  const still = useMemo(reducedMotion, [])
  // on a phone the cloth fills the space between the header and the words
  const phone = useMemo(() => {
    const h = size.height
    const z = (CLOTH_H * h) / (VIEW * Math.max(h - 470, 230))
    return { z, rail: (0.5 - 84 / h) * VIEW * z, words: 378 / h }
  }, [size.height])
  const sim = useMemo(() => createClothSim(ROOMS[0].fabric), [])
  const shown = useRef<Room>(ROOMS[0])
  const rehang = useRef(0)
  const mesh = useRef<THREE.Mesh>(null)

  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(CLOTH_W, CLOTH_H, COLS - 1, ROWS - 1)
    g.setAttribute('position', new THREE.BufferAttribute(sim.pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.userData.uv = Float32Array.from(g.attributes.uv.array)
    return g
  }, [sim])
  const material = useMemo(
    () => new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, envMapIntensity: 0.7 }),
    [],
  )

  const dress = useMemo(
    () => (r: Room) => {
      const { fabric, product, colour } = r
      const weave = getWeave(fabric.weave)
      const needsCompile = material.map === null
      material.map = weave.shade
      material.normalMap = weave.normal
      material.normalScale.setScalar(fabric.weave === 'satin' ? 0.3 : 0.8)
      material.color.set(product.colours[colour].hex)
      material.roughness = fabric.roughness
      material.sheen = fabric.sheen * 0.5
      material.sheenRoughness = fabric.weave === 'satin' ? 0.28 : 0.6
      material.sheenColor.set(fabric.sheenColor)
      if (needsCompile) material.needsUpdate = true
      // threads are drawn a little larger than life so the weave reads at arm's length
      const uv = geometry.attributes.uv as THREE.BufferAttribute
      const base = geometry.userData.uv as Float32Array
      const k = fabric.density * (fabric.weave === 'satin' ? 1 : 0.62)
      for (let i = 0; i < uv.count; i++) uv.setXY(i, base[i * 2] * CLOTH_W * k, base[i * 2 + 1] * CLOTH_H * k)
      uv.needsUpdate = true
      sim.setFabric(fabric)
      shown.current = r
    },
    [geometry, material, sim],
  )

  // changing cloth lets the old one fall, then hangs the new one
  useEffect(() => {
    if (shown.current === room) {
      dress(room)
      sim.blow(still ? 0 : 1.1)
      return
    }
    if (still) {
      dress(room)
      sim.hang()
      return
    }
    sim.drop()
    rehang.current = 0.62
  }, [room, dress, sim, still])

  useEffect(() => {
    controls.current = {
      drop: () => {
        sim.drop()
        rehang.current = 1.1
      },
    }
    return () => {
      controls.current = null
    }
  }, [controls, sim])

  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  // the hand
  useEffect(() => {
    const el = gl.domElement
    const ray = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    const plane = new THREE.Plane()
    const facing = new THREE.Vector3()
    const point = new THREE.Vector3()
    const last = { x: 0, y: 0, t: 0, inside: false }
    const prev = new THREE.Vector3()

    const aim = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2)
      ray.setFromCamera(ndc, camera)
    }
    /** Point on the cloth under the pointer, in the cloth's own space. */
    const hit = () => {
      if (!mesh.current) return null
      geometry.computeBoundingSphere()
      const h = ray.intersectObject(mesh.current)[0]
      return h ? mesh.current.worldToLocal(h.point) : null
    }
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || !sim.hung) return
      aim(e)
      const p = hit()
      if (!p) return
      sim.grab(p)
      // the hand then moves on a plane facing the viewer, through the pinch
      mesh.current!.localToWorld(point.copy(p))
      camera.getWorldDirection(facing)
      plane.setFromNormalAndCoplanarPoint(facing, point)
      el.setPointerCapture(e.pointerId)
      el.style.cursor = 'grabbing'
      navigator.vibrate?.(shown.current.fabric.haptic.pulse * 2)
    }
    const move = (e: PointerEvent) => {
      const px = last.inside ? Math.hypot(e.clientX - last.x, e.clientY - last.y) : 0
      const ms = e.timeStamp - last.t
      last.x = e.clientX
      last.y = e.clientY
      last.t = e.timeStamp
      last.inside = true
      aim(e)
      if (sim.holding) {
        if (ray.ray.intersectPlane(plane, point)) {
          mesh.current!.worldToLocal(point)
          point.z += 0.22 // lift it towards the visitor
          sim.moveHand(point)
        }
      } else {
        const p = hit()
        el.style.cursor = p ? 'grab' : ''
        if (!p) {
          prev.set(0, 0, 0)
          return
        }
        if (prev.lengthSq() > 0)
          sim.stroke(
            p,
            THREE.MathUtils.clamp(p.x - prev.x, -0.08, 0.08),
            THREE.MathUtils.clamp(p.y - prev.y, -0.08, 0.08),
          )
        prev.copy(p)
      }
      touch.move(shown.current.fabric, px, ms, e.pointerType === 'touch')
    }
    const up = () => {
      sim.release()
      el.style.cursor = ''
      last.inside = false
      prev.set(0, 0, 0)
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    const ends = ['pointerup', 'pointercancel', 'pointerleave'] as const
    ends.forEach((n) => el.addEventListener(n, up))
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      ends.forEach((n) => el.removeEventListener(n, up))
    }
  }, [camera, geometry, gl, sim, touch])

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05)
    if (rehang.current > 0) {
      rehang.current -= dt
      if (rehang.current <= 0) {
        dress(room)
        sim.hang()
        if (!still) sim.blow(1.4)
      }
    }
    // a slow breath of air, so it never looks like a picture
    if (!still && Math.sin(clock.elapsedTime * 0.45) > 0.995) sim.blow(0.5)
    sim.advance(dt)
    geometry.attributes.position.needsUpdate = true
    geometry.computeVertexNormals()

    // stepping closer keeps the cloth clear of the words: to their right, or above them on a phone
    const goal = narrow
      ? close
        ? [0, phone.rail - CLOTH_H - (phone.words - 0.5) * VIEW * 3.4, 3.4]
        : [0, 0, phone.z]
      : close
        ? [-0.2, 0, 1.9]
        : [0, 0, 4.7]
    const { damp } = THREE.MathUtils
    const cam = camera.position
    if (still) cam.set(goal[0], goal[1], goal[2])
    else cam.set(damp(cam.x, goal[0], 3.5, dt), damp(cam.y, goal[1], 3.5, dt), damp(cam.z, goal[2], 3.5, dt))
  })

  return (
    <group position={[narrow ? 0 : 0.92, narrow ? phone.rail : RAIL_Y, 0]}>
      <mesh ref={mesh} geometry={geometry} material={material} castShadow receiveShadow frustumCulled={false} />
      <mesh position={[0, 0.012, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.011, 0.011, 14, 12]} />
        <meshStandardMaterial color="#c9ad82" metalness={0.8} roughness={0.35} />
      </mesh>
    </group>
  )
}

export default function ClothLibrary() {
  const [index, setIndex] = useState(0)
  const [close, setClose] = useState(false)
  const [sound, setSound] = useState(false)
  const [near, setNear] = useState(false)
  const [visible, setVisible] = useState(false)
  const section = useRef<HTMLElement>(null)
  const word = useRef<HTMLSpanElement>(null)
  const controls = useRef<Controls | null>(null)
  const touch = useMemo(createClothTouch, [])
  const modalOpen = useOpenProduct() !== null
  const room = ROOMS[index]
  const { product, fabric } = room

  useEffect(() => () => touch.dispose(), [touch])

  useEffect(() => {
    const el = section.current!
    const soon = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), {
      rootMargin: '100% 0px',
    })
    const now = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.02 })
    soon.observe(el)
    now.observe(el)
    return () => {
      soon.disconnect()
      now.disconnect()
    }
  }, [])

  // the word behind the cloth drifts slower than the page
  useEffect(() => {
    if (!visible || reducedMotion()) return
    const drift = () => {
      const r = section.current!.getBoundingClientRect()
      word.current!.style.translate = `${(r.top * -0.06).toFixed(1)}px ${(r.top * -0.22).toFixed(1)}px`
    }
    drift()
    window.addEventListener('scroll', drift, { passive: true })
    return () => window.removeEventListener('scroll', drift)
  }, [visible])

  const chip =
    'min-h-11 cursor-pointer border border-current px-4 text-[13px] font-medium transition-opacity hover:opacity-70'

  return (
    <section
      ref={section}
      id="cloth"
      aria-labelledby="cloth-title"
      className="cloth-room pointer-events-auto relative h-[100svh] min-h-[640px] overflow-hidden"
      style={{ backgroundColor: room.wall, color: room.ink }}
    >
      <span ref={word} aria-hidden className="cloth-word">
        <span key={room.slug}>{fabric.words[0]}</span>
      </span>

      <div className="absolute inset-0" style={{ touchAction: 'pan-y' }}>
        {near && (
          <Canvas
            aria-hidden
            shadows
            dpr={[1, 1.75]}
            // still behind a product page, but redrawn when the lost scrollbar resizes it: a resize wipes the canvas
            frameloop={!visible ? 'never' : modalOpen ? 'demand' : 'always'}
            camera={{ position: [0, 0, 4.7], fov: FOV }}
            gl={{ alpha: true, antialias: true }}
            style={{ touchAction: 'pan-y' }}
          >
            <StudioEnv intensity={0.8} />
            <hemisphereLight args={['#fff7ea', room.wall, 0.75]} />
            <directionalLight
              position={[-3.4, 2.6, 3]}
              intensity={2.7}
              color="#fff3e0"
              castShadow
              shadow-mapSize={[2048, 2048]}
              shadow-normalBias={0.05}
              shadow-camera-left={-2.6}
              shadow-camera-right={2.6}
              shadow-camera-top={2.6}
              shadow-camera-bottom={-2.6}
            />
            <directionalLight position={[3.5, 0.5, -2]} intensity={1} color="#ffd9a8" />
            <Cloth room={room} close={close} touch={touch} controls={controls} />
            {/* the wall is the page itself; this only catches the cloth's shadow */}
            <mesh position={[0, 0, -0.75]} receiveShadow>
              <planeGeometry args={[16, 10]} />
              <shadowMaterial opacity={0.2} />
            </mesh>
          </Canvas>
        )}
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto flex max-w-[1920px] flex-col px-6 md:px-10 lg:px-16">
        <div className="max-w-[350px]">
          <h2 id="cloth-title" className="type-scene">
            Put your hand on it.
          </h2>
          <p className="type-body mt-3" aria-live="polite">
            <strong className="font-semibold">{product.fabric}.</strong> {fabric.hand}
          </p>
        </div>
        <div className="pointer-events-auto my-5 flex flex-wrap gap-2 self-start">
          <button type="button" className={chip} onClick={() => controls.current?.drop()}>
            Let it fall
          </button>
          <button type="button" className={chip} onClick={() => setClose(!close)}>
            {close ? 'Step back' : 'Look closer'}
          </button>
          <button
            type="button"
            className={chip}
            onClick={() => {
              setSound(!sound)
              void touch.setSound(!sound)
            }}
          >
            {sound ? 'Turn sound off' : 'Turn sound on'}
          </button>
          <button
            type="button"
            className={chip}
            style={{ backgroundColor: room.ink, color: room.wall, borderColor: room.ink }}
            onClick={() => openProduct(product.slug, room.colour)}
          >
            Wear it, {money(product.price)}
          </button>
        </div>
        <fieldset
          className="cloth-picks no-scrollbar pointer-events-auto flex gap-6 overflow-x-auto pb-5 md:justify-between"
          style={{ backgroundColor: room.wall }}
        >
          <legend className="sr-only">Choose a cloth</legend>
          {ROOMS.map((r, i) => (
            <label key={r.slug} className="cloth-pick">
              <input
                type="radio"
                name="cloth"
                className="sr-only"
                checked={i === index}
                onChange={() => setIndex(i)}
              />
              <span className="font-display text-[19px] font-medium leading-tight">{r.product.name}</span>
              <span className="text-[12px]">{r.fabric.words.join(', ')}</span>
            </label>
          ))}
        </fieldset>
      </div>
    </section>
  )
}
