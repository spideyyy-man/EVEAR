import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { useCart } from '../lib/cart-types'
import plan from '../lib/shop-plan.json' with { type: 'json' }
import { filmStore } from '../lib/film'
import { openProduct, useOpenProduct } from '../lib/productModal'
import { PRODUCTS, money, productBySlug } from '../lib/products'
import { useStore } from '../lib/store'
import { nearest, type Spot } from '../lib/walk'
import { scrollToElementId } from '../lib/smoothScroll'
import { still } from '../lib/still'
import { FIGURES } from '../three/shop/Figures'
import type { Outfit } from '../three/shop/Garments'
import { PIECES, loadRoom, type ShopRoom } from '../three/shop/room'
import { Lens } from '../three/shop/Lens'
import { ShopScene, type Target } from '../three/shop/ShopScene'
import type { Goal, Head } from '../three/shop/Walker'
import { ColourRadios } from './ColourRadios'

type At =
  | { kind: 'floor' }
  /** `index` counts the pieces on show */
  | { kind: 'piece'; index: number; close: boolean }
  | { kind: 'fitting' }
  | { kind: 'figure'; index: number }

/** The film ends exactly here, looking exactly this way. */
const DOOR: Spot = { x: plan.stops[0].at[0], z: plan.stops[0].at[1] }
const FIRST: Goal = { to: { x: plan.stops[1].at[0], z: plan.stops[1].at[1] }, look: plan.stops[1].look as [number, number, number] }
const SIZES = PRODUCTS[0].sizes
/** The people wear the long sleeves; everything else is tried in the hand. */
const WORN = PRODUCTS.filter((p) => p.kind === 'longsleeve')
const { fitting } = plan

/** Where to stand and look for each part of the shop. Phones look past the card below, wide screens past the card beside. */
function goalFor(at: At, tall: boolean): Goal | null {
  const shift: [number, number] = tall ? [0, 0.17] : [0.13, 0]
  if (at.kind === 'piece') {
    const piece = PIECES[at.index]
    const place = plan.places[piece.place]
    const [x, z] = piece.at
    const flat = place.kind === 'table'
    const middle = flat ? piece.y : piece.slug === 'quiet-crown' ? piece.y + 0.1 : piece.y - (place.kind === 'shelf' ? 0.32 : 0.46)
    if (at.close) {
      const o = flat ? 0.62 : 0.8
      const a = (place.face * Math.PI) / 180
      return { to: { x: x + o * Math.sin(a), z: z + o * Math.cos(a) }, look: [x, middle + (flat ? 0 : 0.14), z], eye: flat ? 1.5 : middle + 0.2, direct: true, shift }
    }
    // in front of the display, a step towards the piece itself
    const [sx, sz] = place.stand
    const [cx, cz] = place.at
    const side = place.kind === 'bay' || place.kind === 'shelf' ? 0.55 : 0
    return { to: nearest({ x: sx + (x - cx) * side * Number(place.face === 0), z: sz + (z - cz) * side * Number(place.face !== 0) }), look: [x, middle, z], shift }
  }
  if (at.kind === 'fitting')
    return {
      to: tall ? nearest({ x: fitting.stand[0], z: fitting.stand[1] + 1.2 }) : { x: fitting.stand[0], z: fitting.stand[1] },
      look: [fitting.stand[0], 1.08, fitting.z],
      shift: [0, tall ? 0.04 : 0],
    }
  if (at.kind === 'figure')
    return {
      to: { x: fitting.x[at.index], z: fitting.z + (tall ? 3.3 : 2.62) },
      look: [fitting.x[at.index], 1.12, fitting.z],
      eye: 1.45,
      shift: tall ? [0, 0.1] : shift,
    }
  return null
}

export default function WalkShop() {
  const cart = useCart()
  const section = useRef<HTMLElement>(null)
  const [room, setRoom] = useState<ShopRoom | null>(null)
  const [failed, setFailed] = useState<Error | null>(null)
  const [visible, setVisible] = useState(false)
  const [tall, setTall] = useState(false)
  const [at, setAt] = useState<At>({ kind: 'floor' })
  const [goal, setGoal] = useState<Goal>({ to: DOOR, look: FIRST.look })
  const [arrived, setArrived] = useState(true)
  const [looked, setLooked] = useState(false)
  const [shown, setShown] = useState<Outfit[]>(() => PIECES.map((p) => ({ slug: p.slug, colour: 0, size: productBySlug(p.slug).sizes.length > 1 ? 2 : 0 })))
  const [outfits, setOutfits] = useState<Outfit[]>(() =>
    ['second-skin', 'field-study', 'paper-thread', 'the-negative-space'].map((slug, i) => ({
      slug,
      colour: [2, 2, 1, 0][i],
      size: FIGURES[i].size,
    })),
  )
  const places = useRef<HTMLElement>(null)
  const position = useRef<Spot>({ ...DOOR })
  const head = useRef<Head>({ yaw: 0, pitch: 0, ahead: 0, turn: 0, facing: 0 })
  const turn = useRef([0, 0, 0, 0])
  const drag = useRef<{ x: number; y: number } | null>(null)
  const modalOpen = useOpenProduct() !== null
  const busy = modalOpen || cart.open || cart.checkout

  useEffect(() => {
    const el = section.current!
    const soon = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return
        soon.disconnect()
        loadRoom().then(setRoom, setFailed)
      },
      { rootMargin: '400% 0px' } // from the middle of the film, so the shop is ready by its end,
    )
    const now = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.02 })
    const shape = new ResizeObserver(() => setTall(el.clientWidth < el.clientHeight))
    soon.observe(el)
    now.observe(el)
    shape.observe(el)
    return () => {
      soon.disconnect()
      now.disconnect()
      shape.disconnect()
    }
  }, [])

  // keep the current place in sight on a narrow bar
  useEffect(() => {
    const bar = places.current
    const tab = bar?.querySelector<HTMLElement>('[aria-current]')
    if (bar && tab) bar.scrollTo({ left: tab.offsetLeft - (bar.clientWidth - tab.clientWidth) / 2, behavior: still() ? 'auto' : 'smooth' })
  }, [at])

  // through the door, once the film has cleared and the shop is really in view
  const open = useStore(filmStore, (s) => s.open)
  useEffect(() => {
    if (!room || !open) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return
        io.disconnect()
        setGoal((g) => (g.to === DOOR ? FIRST : g))
      },
      { threshold: 0.6 },
    )
    io.observe(section.current!)
    return () => io.disconnect()
  }, [room, open])

  if (failed) throw failed // the section's boundary offers a reload

  const go = (next: At) => {
    setLooked(true)
    setAt(next)
    const g = goalFor(next, tall)
    if (!g) return
    setArrived(next.kind === 'piece' && at.kind === 'piece' && PIECES[next.index].place === PIECES[at.index].place)
    setGoal(g)
  }
  const walkTo = (to: Spot, look?: Goal['look']) => {
    setLooked(true)
    setAt({ kind: 'floor' })
    setGoal({ to, look })
  }
  const stepBack = () => {
    if (at.kind === 'piece' && at.close) go({ ...at, close: false })
    else if (at.kind === 'figure') go({ kind: 'fitting' })
    else if (at.kind !== 'floor') walkTo(nearest({ x: position.current.x * 0.6, z: Math.min(FIRST.to.z, position.current.z + 1.6) }))
  }

  /** changes when any garment does */
  const look = useMemo(() => ({ shown, outfits }), [shown, outfits])

  const pick = (t: Target) => {
    if (t.kind === 'piece') go({ kind: 'piece', index: t.index, close: at.kind === 'piece' && at.index === t.index && !at.close })
    else if (t.kind === 'figure') go({ kind: 'figure', index: t.index })
    else if (t.kind === 'counter') cart.openCart()
    else walkTo(t.to)
  }

  // the piece the card is about: on the display, or on the person
  const onFigure = at.kind === 'figure'
  const piece = at.kind === 'piece' ? shown[at.index] : onFigure ? outfits[at.index] : null
  const product = piece && productBySlug(piece.slug)
  const here = at.kind === 'piece' ? PIECES[at.index].place : -1
  const change = (patch: Partial<Outfit>) => {
    if (at.kind !== 'piece' && at.kind !== 'figure') return
    const set = onFigure ? setOutfits : setShown
    set((all) => all.map((o, i) => (i === at.index ? { ...o, ...patch } : o)))
  }
  const tryOn = () => {
    if (!piece) return
    // the person whose own size is closest to the one picked
    const who = FIGURES.reduce((best, f, i) => (Math.abs(f.size - piece.size) < Math.abs(FIGURES[best].size - piece.size) ? i : best), 0)
    turn.current[who] = 0
    go({ kind: 'figure', index: who })
    setOutfits((all) => all.map((o, i) => (i === who ? piece : o))) // dressed by the time the visitor gets there
  }

  const arrive = () => setArrived(true)

  const rotate = (dx: number, dy: number) => {
    if (onFigure) turn.current[at.index] += dx * 2.6
    else {
      head.current.yaw += dx * 1.3
      head.current.pitch = Math.max(-0.7, Math.min(0.6, head.current.pitch + dy * 0.9))
    }
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && at.kind !== 'floor') {
      e.stopPropagation()
      stepBack()
      return
    }
    if (e.target !== e.currentTarget) return
    const ahead = { ArrowUp: 1, ArrowDown: -1, w: 1, s: -1 }[e.key]
    const side = { ArrowLeft: 1, ArrowRight: -1, a: 1, d: -1 }[e.key]
    if ((!ahead && !side) || e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    setLooked(true)
    if (onFigure && side) rotate(side * -0.12, 0)
    else if (still()) {
      // reduced motion: one step or one turn at a time, without travel
      if (side) rotate(side * 0.18, 0)
      else if (ahead) {
        const { x, z } = position.current
        const dx = -Math.sin(head.current.facing)
        const dz = -Math.cos(head.current.facing)
        walkTo(nearest({ x: x + dx * ahead, z: z + dz * ahead }), [x + dx * 12, 1.4, z + dz * 12])
      }
    } else {
      if (at.kind !== 'floor') setAt({ kind: 'floor' })
      if (ahead) head.current.ahead = ahead
      if (side) head.current.turn = side
    }
  }
  const onKeyUp = (e: React.KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'w', 's'].includes(e.key)) head.current.ahead = 0
    if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(e.key)) head.current.turn = 0
  }

  const tab =
    'nav-link min-h-11 shrink-0 cursor-pointer whitespace-nowrap border-b-2 px-1 transition-colors aria-[current]:border-[#F3EFE6] aria-[current]:text-[#F3EFE6] border-transparent text-[#F3EFE6]/75 hover:text-[#F3EFE6]'

  const canvas = useMemo(() => ({ position: [DOOR.x, 1.58, DOOR.z] as [number, number, number], fov: 44, near: 0.08, far: 60 }), [])

  return (
    <section
      ref={section}
      id="collection"
      aria-labelledby="collection-title"
      className="pointer-events-auto relative h-[100dvh] min-h-[600px] overflow-hidden bg-[#2a2420] text-[#F3EFE6]"
    >
      <h2 id="collection-title" className="sr-only">
        Collection
      </h2>

      <div
        role="group"
        tabIndex={0}
        aria-label="The shop floor. Arrow keys walk and turn. Escape steps back."
        className="absolute inset-0 select-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#F3EFE6]"
        style={{ touchAction: 'pan-y' }}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onBlur={() => (head.current.ahead = head.current.turn = 0)}
        onPointerDown={(e) => {
          if (e.button === 0) drag.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerMove={(e) => {
          if (!drag.current) return
          const h = e.currentTarget.clientHeight
          rotate((e.clientX - drag.current.x) / h, e.pointerType === 'mouse' ? (e.clientY - drag.current.y) / h : 0)
          drag.current = { x: e.clientX, y: e.clientY }
          setLooked(true)
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onPointerLeave={() => (drag.current = null)}
      >
        {room ? (
          <Canvas
            aria-hidden
            className="shop-in"
            dpr={[1, 1.5]}
            frameloop={visible && !busy ? 'always' : 'never'}
            camera={canvas}
            gl={{ antialias: false, powerPreference: 'high-performance' }}
            style={{ touchAction: 'pan-y' }}
          >
            <ShopScene
              room={room}
              goal={goal}
              head={head}
              position={position}
              turn={turn}
              outfits={outfits}
              shown={shown}
              onPick={pick}
              onArrive={arrive}
            />
            <Lens
              cut={look}
              focus={at.kind === 'piece' || at.kind === 'figure' ? (goal.look ?? null) : null}
            />
          </Canvas>
        ) : (
          <div className="grid h-full place-items-center" role="status">
            <span className="sr-only">Opening the shop</span>
            <span aria-hidden className="block h-px w-40 animate-pulse bg-[#C9AD82]" />
          </div>
        )}
      </div>

      {room && !looked && (
        <p className="meta pointer-events-none absolute top-[96px] left-1/2 -translate-x-1/2 bg-[#111318] px-4 py-2 whitespace-nowrap text-[#F3EFE6]">
          Drag to look · tap to walk
        </p>
      )}

      {piece && product && arrived && (
        <div
          key={at.kind === 'piece' ? piece.slug : 'figure'}
          role="region"
          aria-label={product.name}
          onKeyDown={onKeyDown}
          className="shop-card absolute inset-x-3 bottom-[64px] bg-[#111318]/95 p-4 md:inset-x-auto md:bottom-auto md:right-10 md:top-1/2 md:w-[312px] md:-translate-y-1/2 md:p-6 lg:right-16"
        >
          {onFigure ? (
            <label className="block">
              <span className="sr-only">Garment</span>
              <select
                value={piece.slug}
                onChange={(e) => change({ slug: e.target.value, colour: 0 })}
                className="font-display -ml-1 min-h-11 w-full cursor-pointer bg-[#111318] text-[1.5rem] text-[#F3EFE6]"
              >
                {WORN.map((p) => (
                  <option key={p.slug} value={p.slug} className="font-sans text-base">
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <h3 className="font-display text-[1.6rem] leading-tight">{product.name}</h3>
          )}
          <p className="mt-1 text-[0.86rem] text-[#C5C7CC]">{product.fabric}</p>
          <p className="mt-1 text-[0.98rem] text-[#C9AD82]" aria-live="polite">
            {money(product.price)} · {product.colours[piece.colour].name}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 md:mt-4">
            <ColourRadios
              name="walk-colour"
              colours={product.colours}
              value={piece.colour}
              onChange={(colour) => change({ colour })}
            />
          </div>
          {product.sizes.length > 1 && <fieldset className="mt-2 flex gap-1 md:mt-3">
            <legend className="sr-only">Size</legend>
            {product.sizes.map((s, i) => (
              <label key={s} className="relative grid h-11 min-w-0 flex-1 place-items-center">
                <input
                  type="radio"
                  name="walk-size"
                  checked={i === piece.size}
                  onChange={() => change({ size: i })}
                  className="peer absolute inset-0 cursor-pointer opacity-0"
                />
                <span className="grid h-full w-full place-items-center border border-[#747984] text-[0.8rem] peer-checked:border-[#F3EFE6] peer-checked:bg-[#F3EFE6] peer-checked:text-[#111318] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#C9AD82]">
                  {s}
                </span>
              </label>
            ))}
          </fieldset>}

          <div className="mt-3 grid grid-cols-2 gap-2 md:mt-4">
            {onFigure ? (
              <button type="button" className="btn-ghost px-2 whitespace-nowrap" onClick={stepBack}>
                Back
              </button>
            ) : product.kind === 'longsleeve' ? (
              <button type="button" className="btn-ghost px-2 whitespace-nowrap" onClick={tryOn}>
                Try on
              </button>
            ) : (
              <button type="button" className="btn-ghost px-2 whitespace-nowrap" onClick={() => at.kind === 'piece' && go({ ...at, close: !at.close })}>
                {at.kind === 'piece' && at.close ? 'Step back' : 'Closer'}
              </button>
            )}
            <button
              type="button"
              className="btn-primary px-2 whitespace-nowrap"
              onClick={() => cart.add(product, product.colours[piece.colour].name, product.sizes[piece.size])}
            >
              Add to bag
            </button>
          </div>
          {at.kind === 'piece' && (
            <div className="mt-1 flex justify-between md:mt-2">
              {product.kind === 'longsleeve' && <button
                type="button"
                className="nav-link min-h-11 cursor-pointer text-[#C5C7CC] hover:text-[#F3EFE6]"
                onClick={() => go({ ...at, close: !at.close })}
              >
                {at.close ? 'Step back' : 'Closer'}
              </button>}
              <button
                type="button"
                className="nav-link min-h-11 cursor-pointer text-[#C5C7CC] hover:text-[#F3EFE6]"
                onClick={() => openProduct(product.slug, piece.colour, product.sizes[piece.size])}
              >
                Details
              </button>
            </div>
          )}
        </div>
      )}

      {(at.kind === 'fitting' || onFigure) && arrived && (
        <div role="group" aria-label="Who wears it" className={`absolute inset-x-3 top-[84px] grid grid-cols-4 gap-1 md:top-auto md:bottom-[68px] ${
            // at the figures' feet from across the room; up close they stand elsewhere, so a plain row
            onFigure ? 'md:inset-x-16 md:flex' : 'md:inset-x-0 md:justify-items-center'
          }`}>
          {FIGURES.map((f, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={onFigure && at.index === i}
              onClick={() => go({ kind: 'figure', index: i })}
              className="meta min-h-11 cursor-pointer bg-[#111318]/90 px-1 text-center md:px-4 text-[#C5C7CC] aria-pressed:bg-[#F3EFE6] aria-pressed:text-[#111318]"
            >
              {Math.round(f.height * 100)}
              <span className="max-md:sr-only"> cm</span> · {SIZES[f.size]}
            </button>
          ))}
        </div>
      )}

      <nav
        ref={places}
        aria-label="Places in the shop"
        className="no-scrollbar absolute inset-x-0 bottom-0 flex gap-6 overflow-x-auto bg-gradient-to-t from-black/85 to-black/45 px-6 py-1.5 md:justify-center md:gap-9"
      >
        {plan.places.map((p, i) => (
          <button
            key={p.id}
            type="button"
            className={tab}
            aria-current={here === i ? 'true' : undefined}
            onClick={() => {
              // the same display again: its next piece
              const mine = PIECES.flatMap((x, k) => (x.place === i ? [k] : []))
              const now = at.kind === 'piece' ? mine.indexOf(at.index) : -1
              go({ kind: 'piece', index: mine[(now + 1) % mine.length], close: false })
            }}
          >
            {p.name}
          </button>
        ))}
        <button
          type="button"
          className={tab}
          aria-current={at.kind === 'fitting' || onFigure ? 'true' : undefined}
          onClick={() => go({ kind: 'fitting' })}
        >
          Fitting room
        </button>
        <button type="button" className={tab} onClick={() => scrollToElementId('shop')}>
          All pieces
        </button>
      </nav>
    </section>
  )
}
