import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  SCENES,
  cancelShowroomHoverClear,
  resetShowroom,
  scheduleShowroomHoverClear,
  selectShowroomGarment,
  stageStore,
  useSceneIndex,
  useStage,
} from '../lib/scenes'
import { ColourRadios } from './ColourRadios'
import { PRODUCTS, money } from '../lib/products'
import { useCart } from '../lib/cart-types'
import { openProduct } from '../lib/productModal'
import { scrollToElementId, scrollToTarget } from '../lib/smoothScroll'

/* ------------------------------------------------------------------ */
/*  Viewport-locked HUD copy overlays + scroll-height tracks          */
/*  The 10 <section> tracks provide pure scroll geometry. All copy     */
/*  stays locked inside ONE fixed viewport HUD layer so headlines      */
/*  never unstick, climb into the navbar, or overlap 3D geometry.      */
/* ------------------------------------------------------------------ */

const BOTTOM_SCRIM_GRADIENT =
  'linear-gradient(180deg, rgba(7,8,11,0) 0%, rgba(7,8,11,0.52) 46%, rgba(7,8,11,0.90) 100%)'

const BOTTOM_LEFT_RADIAL_SCRIM =
  'radial-gradient(ellipse 68% 62% at 14% 92%, rgba(7,8,11,0.94) 0%, rgba(7,8,11,0.78) 45%, rgba(7,8,11,0) 88%)'

/** What a screen reader meets in the scroll track; the matching overlay is visual only. */
const TOLD: Record<number, [title: string, text: string]> = {
  1: ['One thread becomes fabric.', 'Follow the making of a garment, from its first fibre to its final form.'],
  2: ['Crafted to endure.', 'Architectural proportion in undyed fibre. Every silhouette begins with a single deliberate line.'],
  3: ['One thread, then a weave.', 'Long-staple cotton warp and weft lock under tension, forming cloth fibre by fibre.'],
  4: ['Woven, not printed.', 'Compact-spun cotton poplin shaped on the loom. Depth, drape, and natural grain live inside the cloth itself.'],
  5: ['Form from fibre.', 'Body, sleeves, collar, and cuffs resolve from a single cloth into a balanced long-sleeve silhouette.'],
  8: ['Step inside the gallery.', 'Architectural stone, quiet light, and every garment hung for direct inspection.'],
}

function CopyOverlay({ scene, children }: { scene: number; children: ReactNode }) {
  return (
    <div
      data-scene-copy={scene}
      aria-hidden={scene in TOLD || undefined}
      className="pointer-events-none absolute inset-0"
      style={{
        opacity: scene === 1 ? 1 : 0,
        visibility: scene === 1 ? 'visible' : 'hidden',
        transform: 'translate3d(0, 0, 0)',
      }}
    >
      {children}
    </div>
  )
}

function Frame({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`relative mx-auto flex h-full w-full max-w-[1920px] flex-col px-6 md:px-10 lg:px-16 ${className}`}
    >
      {children}
    </div>
  )
}

const VIGNETTE_GRADIENT =
  'linear-gradient(90deg, rgba(7,8,11,0.72) 0%, rgba(7,8,11,0.34) 55%, rgba(7,8,11,0) 100%)'

function Scene01Copy() {
  return (
    <CopyOverlay scene={1}>
      {/* Subtle left-side dark-vignette text-protection gradient (no box edge) */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 w-[min(780px,78vw)]"
        style={{ background: VIGNETTE_GRADIENT }}
      />

      <Frame className="relative">
        <p className="meta absolute left-6 top-[96px] text-[#C9AD82] md:left-10 lg:left-16">
          EVER · Collection 01
        </p>

        <div
          className="absolute left-6 right-6 max-w-[600px] md:left-10 lg:left-16"
          style={{ top: 'clamp(196px, 36vh, 360px)' }}
        >
          <p className="type-hero text-[#F3EFE6]">One thread becomes fabric.</p>
          <div className="mt-6 flex items-center gap-0" aria-hidden>
            <span className="block h-px w-8 bg-[#C9AD82]" />
            <span className="block h-px w-24 bg-[#2B303B]" />
          </div>
          <p className="type-body mt-5 max-w-[390px] text-[#A5A8B0]">
            Follow the making of a garment, from its first fibre to its final form.
          </p>
        </div>

        <p className="meta absolute bottom-[68px] left-6 text-[#A5A8B0] sm:bottom-10 md:left-10 lg:left-16">
          01 / ORIGIN · 240GSM LONG-STAPLE COTTON
        </p>

        <div className="absolute bottom-10 right-6 flex items-center gap-3 md:right-10 lg:right-16">
          <span className="meta text-[#A5A8B0]">SCROLL TO BEGIN</span>
          <span aria-hidden className="block h-px w-8 bg-[#C9AD82]" />
        </div>
      </Frame>
    </CopyOverlay>
  )
}

function Scene02Copy() {
  return (
    <CopyOverlay scene={2}>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 48% at 18% 88%, rgba(7,8,11,0.88) 0%, rgba(7,8,11,0.52) 48%, rgba(7,8,11,0) 82%)',
        }}
      />

      <Frame className="relative">
        <div className="absolute bottom-[52px] left-6 right-6 max-w-[560px] md:left-10 lg:left-16">
          <p className="meta text-[#C9AD82]">01 / IDENTITY</p>
          <p className="type-scene mt-3 text-[#F3EFE6]">Crafted to endure.</p>
          <p className="type-body mt-4 max-w-[390px] text-[#A5A8B0]">
            Architectural proportion in undyed fibre. Every silhouette begins with a single
            deliberate line.
          </p>
        </div>
      </Frame>
    </CopyOverlay>
  )
}

function Scene03Copy() {
  return (
    <CopyOverlay scene={3}>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: BOTTOM_LEFT_RADIAL_SCRIM }}
      />
      <Frame className="relative">
        <div className="absolute bottom-[40px] left-6 right-6 max-w-[520px] md:left-10 lg:left-16">
          <p className="meta text-[#C9AD82]">02 / WEAVING</p>
          <p className="type-scene mt-3 text-[#F3EFE6]">One thread, then a weave.</p>
          <p className="type-body mt-4 max-w-[390px] text-[#A5A8B0]">
            Long-staple cotton warp and weft lock under tension, forming cloth fibre by fibre.
          </p>
        </div>
      </Frame>
    </CopyOverlay>
  )
}

function Scene04Copy() {
  return (
    <CopyOverlay scene={4}>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[280px]"
        style={{ background: BOTTOM_SCRIM_GRADIENT }}
      />
      <Frame className="justify-end pb-[40px]">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="max-w-[520px]">
            <p className="meta text-[#C9AD82]">03 / TEXTILE</p>
            <p className="type-scene mt-3 text-[#F3EFE6]">Woven, not printed.</p>
          </div>
          <p className="type-body max-w-[390px] text-[#A5A8B0]">
            Compact-spun cotton poplin shaped on the loom. Depth, drape, and natural grain live
            inside the cloth itself.
          </p>
        </div>
      </Frame>
    </CopyOverlay>
  )
}

function Scene05Copy() {
  return (
    <CopyOverlay scene={5}>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: BOTTOM_LEFT_RADIAL_SCRIM }}
      />
      <Frame className="relative">
        <div className="absolute bottom-[52px] left-6 right-6 max-w-[440px] md:left-10 lg:left-16">
          <p className="meta text-[#C9AD82]">04 / FORMATION</p>
          <p className="type-scene mt-3 text-[#F3EFE6]">Form from fibre.</p>
          <p className="type-body mt-4 max-w-[390px] text-[#A5A8B0]">
            Body, sleeves, collar, and cuffs resolve from a single cloth into a balanced long-sleeve
            silhouette.
          </p>
        </div>
      </Frame>
    </CopyOverlay>
  )
}

function Scene06Copy() {
  const activeIndex = useSceneIndex()
  const color = useStage((s) => s.color)
  const isSceneActive = activeIndex === 5
  const prevIndex = useRef(activeIndex)

  useEffect(() => {
    if (prevIndex.current === 5 && activeIndex !== 5) {
      if (stageStore.get().color !== 0) {
        stageStore.set({ color: 0 })
      }
    }
    prevIndex.current = activeIndex
  }, [activeIndex])

  const quietOne = PRODUCTS[0]
  const activeColorIdx = isSceneActive ? color % quietOne.colours.length : 0

  const specs = [
    ['FABRIC', '240gsm Cotton Poplin'],
    ['ORIGIN', 'Portugal'],
    ['SILHOUETTE', 'Relaxed Long-Sleeve'],
  ] as const

  return (
    <CopyOverlay scene={6}>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[300px]"
        style={{ background: BOTTOM_SCRIM_GRADIENT }}
      />
      <Frame className="justify-end pb-[52px]">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-[430px]">
            <p className="meta text-[#C9AD82]">05 / THE QUIET ONE</p>
            <h2 className="type-scene mt-3 text-[#F3EFE6]">Tailored restraint.</h2>
            <p className="type-body mt-4 max-w-[380px] text-[#A5A8B0]">
              Enzyme-washed long-staple cotton. Single-needle cuffs, ribbed crew neck, and a tonal
              graphite E.
            </p>
          </div>

          <dl className="hidden w-[340px] shrink-0 grid-cols-2 gap-x-6 gap-y-4 md:grid">
            {specs.map(([label, value]) => (
              <div key={label} className="border-t border-[#2B303B] pt-2.5">
                <dt className="meta text-[#A5A8B0]">{label}</dt>
                <dd className="mt-1.5 whitespace-nowrap text-[14px] leading-snug text-[#F3EFE6]">
                  {value}
                </dd>
              </div>
            ))}
            <div className="border-t border-[#2B303B] pt-2.5">
              <dt className="meta text-[#A5A8B0]">EDITION</dt>
              <dd className="mt-1.5 flex items-center gap-2.5 whitespace-nowrap text-[14px] leading-snug text-[#F3EFE6]">
                <span className="font-medium tabular">{money(quietOne.price)}</span>
                <div className={isSceneActive ? 'pointer-events-auto' : 'pointer-events-none'}>
                  <ColourRadios
                    small
                    name="story-colour"
                    colours={quietOne.colours}
                    value={activeColorIdx}
                    onChange={(i) => stageStore.set({ color: i })}
                  />
                </div>
              </dd>
            </div>
          </dl>
        </div>
      </Frame>
    </CopyOverlay>
  )
}

const COLLECTION_ORDER = [
  PRODUCTS[3],
  PRODUCTS[1],
  PRODUCTS[0],
  PRODUCTS[2],
  PRODUCTS[4],
  PRODUCTS[5],
] as const

function Scene07Copy() {
  const hover = useStage((s) => s.hover)
  const selected = useStage((s) => s.selected)
  const activeIndex = useSceneIndex()
  const isSceneActive = activeIndex === 6

  return (
    <CopyOverlay scene={7}>
      <Frame className="relative">
        <div className="absolute left-6 top-[96px] max-w-[380px] md:left-10 lg:left-16">
          <p className="meta text-[#C9AD82]">06 / COLLECTION</p>
          <h2 className="type-scene mt-3 text-[#F3EFE6]">Six silhouettes.</h2>
        </div>
      </Frame>

      {/* Solid dark obsidian architectural bottom strip (zero glass blur) */}
      <div
        className={`absolute inset-x-0 bottom-0 border-t border-[#2B303B] ${
          isSceneActive ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        style={{ background: 'rgba(13, 15, 20, 0.94)' }}
      >
        <div className="mx-auto max-w-[1920px] px-6 py-4 md:px-10 md:py-5 lg:px-16">
          <div
            className="no-scrollbar flex snap-x gap-5 overflow-x-auto sm:grid sm:grid-cols-6 sm:gap-4 sm:overflow-visible"
            data-lenis-prevent
          >
            {COLLECTION_ORDER.map((p, idx) => {
              const isHovered = hover === p.slug
              const isSelected = selected === p.slug
              return (
                <button
                  key={p.slug}
                  type="button"
                  onMouseEnter={() => {
                    if (isSceneActive) stageStore.set({ hover: p.slug })
                  }}
                  onMouseLeave={() => {
                    if (stageStore.get().hover === p.slug) stageStore.set({ hover: null })
                  }}
                  onFocus={() => {
                    if (isSceneActive) stageStore.set({ hover: p.slug })
                  }}
                  onBlur={() => {
                    if (stageStore.get().hover === p.slug) stageStore.set({ hover: null })
                  }}
                  onClick={() => {
                    stageStore.set({ selected: p.slug })
                    openProduct(p.slug)
                  }}
                  className="group relative min-w-[152px] flex-1 cursor-pointer snap-start pt-2.5 text-left transition-colors duration-200 focus-visible:outline-none sm:min-w-0 sm:flex-none"
                >
                  <span
                    aria-hidden
                    className="absolute inset-x-0 top-0 h-[2px] transition-opacity duration-200"
                    style={{
                      background: '#C9AD82',
                      opacity: isHovered ? 1 : isSelected ? 0.55 : 0,
                    }}
                  />
                  <p className="meta text-[#A5A8B0]">
                    {String(idx + 1).padStart(2, '0')}
                  </p>
                  <p className="mt-1 truncate font-display text-[18px] font-medium leading-tight text-[#F3EFE6] transition-colors group-hover:text-[#C9AD82]">
                    {p.name}
                  </p>
                  <p className="mt-0.5 font-sans text-[13px] font-semibold leading-snug text-[#A5A8B0] tabular">
                    {money(p.price)}
                  </p>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </CopyOverlay>
  )
}

function Scene08Copy() {
  return (
    <CopyOverlay scene={8}>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: BOTTOM_LEFT_RADIAL_SCRIM }}
      />
      <Frame className="relative">
        <div className="absolute bottom-[34px] left-6 right-6 max-w-[440px] md:left-10 lg:left-16">
          <p className="meta text-[#C9AD82]">07 / FLAGSHIP</p>
          <p className="type-scene mt-3 text-[#F3EFE6]">Step inside the gallery.</p>
          <p className="type-body mt-4 max-w-[390px] text-[#A5A8B0]">
            Architectural stone, quiet light, and every garment hung for direct inspection.
          </p>
        </div>
      </Frame>
    </CopyOverlay>
  )
}

function HoverLabel({ active }: { active: boolean }) {
  const hover = useStage((s) => s.hover)
  const hoverScreen = useStage((s) => s.hoverScreen)
  const showroomState = useStage((s) => s.showroomState)
  const [shown, setShown] = useState<string | null>(null)
  const [coords, setCoords] = useState<{ x: number; y: number } | null>(null)
  const labelTimer = useRef<number | null>(null)

  const shouldShow =
    active && showroomState === 'GARMENT_HOVER' && Boolean(hover) && Boolean(hoverScreen)

  useEffect(() => {
    if (hoverScreen) setCoords(hoverScreen)
  }, [hoverScreen])

  useEffect(() => {
    if (labelTimer.current !== null) {
      window.clearTimeout(labelTimer.current)
      labelTimer.current = null
    }

    if (!active || showroomState !== 'GARMENT_HOVER') {
      setShown(null)
      return
    }

    if (hover) {
      labelTimer.current = window.setTimeout(() => {
        labelTimer.current = null
        setShown(hover)
      }, 120)
    } else {
      labelTimer.current = window.setTimeout(() => {
        labelTimer.current = null
        setShown(null)
      }, 100)
    }

    return () => {
      if (labelTimer.current !== null) {
        window.clearTimeout(labelTimer.current)
        labelTimer.current = null
      }
    }
  }, [active, hover, showroomState])

  const product = PRODUCTS.find((p) => p.slug === shown)
  const visible = Boolean(product && coords && shouldShow)

  return (
    <div
      data-ui
      onMouseEnter={() => {
        if (labelTimer.current !== null) {
          window.clearTimeout(labelTimer.current)
          labelTimer.current = null
        }
        cancelShowroomHoverClear()
      }}
      onMouseLeave={() => {
        if (shown) scheduleShowroomHoverClear(shown, 50)
      }}
      className="absolute z-30 w-[220px] max-w-[220px]"
      style={{
        left: `${coords?.x ?? 24}px`,
        top: `${coords?.y ?? 108}px`,
        background: '#111318',
        color: '#F3EFE6',
        border: '1px solid #2B303B',
        boxShadow: '0 10px 28px rgba(0,0,0,0.45)',
        padding: '12px 14px',
        opacity: visible ? 1 : 0,
        transform: visible ? 'translate3d(0, 0, 0)' : 'translate3d(0, 6px, 0)',
        transition:
          'opacity 180ms cubic-bezier(0.4, 0, 0.2, 1), transform 180ms cubic-bezier(0.4, 0, 0.2, 1)',
        pointerEvents: visible ? 'auto' : 'none',
      }}
      aria-live="polite"
    >
      {product && (
        <>
          <p className="font-display text-[20px] font-medium leading-tight text-[#F3EFE6]">
            {product.name}
          </p>
          <p className="mt-1 font-sans text-[14px] font-semibold leading-snug text-[#A5A8B0] tabular">
            {money(product.price)}
          </p>
          <button
            type="button"
            className="mt-2.5 block cursor-pointer font-sans text-[12px] font-medium text-[#C9AD82] underline-offset-4 hover:underline"
            onClick={() => selectShowroomGarment(product.slug)}
          >
            View garment
          </button>
        </>
      )}
    </div>
  )
}

function Scene09Copy() {
  const activeIndex = useSceneIndex()
  const showroomState = useStage((s) => s.showroomState)
  const hover = useStage((s) => s.hover)
  const selected = useStage((s) => s.selected)
  const color = useStage((s) => s.color)
  const size = useStage((s) => s.size)
  const cart = useCart()

  const isSceneActive = activeIndex === 8
  const isOverviewOrHover =
    showroomState === 'SHOWROOM_OVERVIEW' || showroomState === 'GARMENT_HOVER'
  const isPanelOpen =
    isSceneActive &&
    (showroomState === 'GARMENT_INSPECTION' ||
      showroomState === 'PRODUCT_OPTIONS' ||
      showroomState === 'CART_FEEDBACK')

  // focus follows the panel: into it when it opens, back to the garment's button when it closes
  const strip = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const opened = useRef<string | null>(null)
  useEffect(() => {
    if (isPanelOpen) {
      opened.current = stageStore.get().selected
      back.current?.focus({ preventScroll: true })
    } else if (opened.current) {
      if (isSceneActive)
        strip.current
          ?.querySelector<HTMLElement>(`[data-slug="${opened.current}"]`)
          ?.focus({ preventScroll: true })
      opened.current = null
    }
  }, [isPanelOpen, isSceneActive])

  const product = PRODUCTS.find((p) => p.slug === selected) ?? PRODUCTS[0]
  const activeColour = product.colours[color % product.colours.length]

  return (
    <CopyOverlay scene={9}>
      <HoverLabel active={isSceneActive} />

      <Frame className="relative">
        {/* Top-left restrained header */}
        <div
          className="absolute left-6 top-[96px] max-w-[480px] md:left-10 lg:left-16"
          style={{
            opacity: isOverviewOrHover ? 1 : 0,
            transform: isOverviewOrHover ? 'translate3d(0, 0, 0)' : 'translate3d(0, -8px, 0)',
            transition:
              'opacity 380ms cubic-bezier(0.4, 0, 0.2, 1), transform 380ms cubic-bezier(0.4, 0, 0.2, 1)',
            pointerEvents: 'none',
          }}
        >
          <p className="meta text-[#C9AD82]">08 / SHOWROOM</p>
          <h2 className="type-scene mt-3 text-[#F3EFE6]">Direct inspection.</h2>
        </div>

        {/* Bottom quiet guidance strip + keyboard/non-3D quick-select index */}
        <div
          data-ui
          ref={strip}
          inert={!isOverviewOrHover}
          className="absolute bottom-8 left-6 right-6 flex flex-col gap-4 md:left-10 md:right-10 lg:left-16 lg:right-16 lg:flex-row lg:items-end lg:justify-between"
          style={{
            opacity: isOverviewOrHover ? 1 : 0,
            transform: isOverviewOrHover ? 'translate3d(0, 0, 0)' : 'translate3d(0, 8px, 0)',
            transition:
              'opacity 380ms cubic-bezier(0.4, 0, 0.2, 1), transform 380ms cubic-bezier(0.4, 0, 0.2, 1)',
            pointerEvents: isSceneActive && isOverviewOrHover ? 'auto' : 'none',
          }}
        >
          <p className="meta text-[#A5A8B0]">
            <span className="pointer-coarse:hidden">Hover to inspect · click to open · drag to explore</span>
            <span className="hidden pointer-coarse:inline">Tap a garment to open it</span>
          </p>

          <div
            className="no-scrollbar flex items-end gap-6 overflow-x-auto border-t border-[#2B303B]"
            data-lenis-prevent
            role="group"
            aria-label="Quick select garment"
          >
            {COLLECTION_ORDER.map((p, idx) => {
              const isHovered = hover === p.slug
              const isSelected = selected === p.slug
              return (
                <button
                  key={p.slug}
                  type="button"
                  onMouseEnter={() => {
                    if (isSceneActive && isOverviewOrHover) stageStore.set({ hover: p.slug })
                  }}
                  onMouseLeave={() => {
                    const s = stageStore.get()
                    if (s.hover === p.slug && s.showroomState === 'SHOWROOM_OVERVIEW') {
                      stageStore.set({ hover: null })
                    }
                  }}
                  onFocus={() => {
                    if (isSceneActive && isOverviewOrHover) stageStore.set({ hover: p.slug })
                  }}
                  onBlur={() => {
                    const s = stageStore.get()
                    if (s.hover === p.slug && s.showroomState === 'SHOWROOM_OVERVIEW') {
                      stageStore.set({ hover: null })
                    }
                  }}
                  data-slug={p.slug}
                  onClick={() => selectShowroomGarment(p.slug)}
                  className="group relative shrink-0 cursor-pointer bg-transparent pt-3 text-left transition-colors duration-200 focus-visible:outline-none"
                >
                  <span
                    aria-hidden
                    className="absolute inset-x-0 top-0 h-[2px] bg-[#C9AD82] transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100"
                    style={{
                      opacity: isHovered ? 1 : isSelected ? 0.65 : 0,
                    }}
                  />
                  <span className="meta block text-[#A5A8B0]">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="mt-0.5 block whitespace-nowrap font-display text-[15px] font-medium leading-tight text-[#F3EFE6]">
                    {p.name}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Synchronized Right-Side Product Detail & Options Panel (#111318 Charcoal) */}
        <aside
          data-ui
          data-lenis-prevent
          aria-label="Product details"
          inert={!isPanelOpen}
          className="absolute right-6 top-[108px] z-20 max-h-[calc(100vh-148px)] w-[min(390px,calc(100vw-48px))] overflow-y-auto md:right-10 lg:right-16"
          style={{
            background: '#111318',
            color: '#F3EFE6',
            border: '1px solid #2B303B',
            padding: '28px',
            boxShadow: '0 16px 40px rgba(0,0,0,0.48)',
            opacity: isPanelOpen ? 1 : 0,
            transform: isPanelOpen ? 'translate3d(0, 0, 0)' : 'translate3d(18px, 0, 0)',
            transition:
              'opacity 400ms cubic-bezier(0.4, 0, 0.2, 1), transform 400ms cubic-bezier(0.4, 0, 0.2, 1)',
            pointerEvents: isPanelOpen ? 'auto' : 'none',
          }}
        >
          <div className="flex items-center justify-between gap-4 border-b border-[#2B303B] pb-3.5">
            <span className="meta text-[#C9AD82]">
              {product.symbol} · {product.weight}
            </span>
            <button
              ref={back}
              type="button"
              onClick={resetShowroom}
              className="meta min-h-11 cursor-pointer text-[#A5A8B0] transition-colors hover:text-[#F3EFE6]"
            >
              ← Back to showroom
            </button>
          </div>

          <h3 className="type-product mt-5 text-[#F3EFE6]">{product.name}</h3>
          <p className="type-price mt-1.5 text-[#C9AD82]">{money(product.price)}</p>

          <p className="mt-4 font-sans text-[15px] leading-[1.65] text-[#A5A8B0]">{product.story}</p>
          <p className="meta mt-3 text-[#A5A8B0]">
            {product.fabric} · {product.fit}
          </p>

          {/* Colourway Picker */}
          <div className="mt-6 border-t border-[#2B303B] pt-5">
            <p className="meta text-[#A5A8B0]">Colour / {activeColour.name}</p>
            <div className="mt-2">
              <ColourRadios
                name="showroom-colour"
                colours={product.colours}
                value={color % product.colours.length}
                onChange={(i) => stageStore.set({ color: i, showroomState: 'PRODUCT_OPTIONS' })}
              />
            </div>
          </div>

          {/* Size Picker */}
          <div className="mt-5">
            <p className="meta text-[#A5A8B0]">Size / {size}</p>
            <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-label="Size">
              {product.sizes.map((s) => {
                const active = size === s
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      stageStore.set({
                        size: s,
                        showroomState: 'PRODUCT_OPTIONS',
                      })
                    }
                    className="min-w-[44px] cursor-pointer border px-3 py-2 font-sans text-[12px] font-medium uppercase tracking-[0.08em] transition-colors"
                    style={{
                      borderColor: active ? '#C9AD82' : '#2B303B',
                      background: active ? '#1A1D24' : '#111318',
                      color: active ? '#F3EFE6' : '#A5A8B0',
                    }}
                  >
                    {s}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Primary Action / CART_FEEDBACK */}
          <div className="mt-6 border-t border-[#2B303B] pt-5">
            {showroomState === 'CART_FEEDBACK' ? (
              <div className="border border-[#C9AD82] bg-[#1A1D24] p-4" aria-live="polite">
                <p className="meta text-[#C9AD82]">Added to bag</p>
                <p className="mt-1.5 font-sans text-[13px] font-medium text-[#F3EFE6]">
                  {product.name} · {activeColour.name} · {size}
                </p>
                <div className="mt-3.5 flex gap-2.5">
                  <button
                    type="button"
                    className="btn-primary flex-1"
                    onClick={() => cart.openCart()}
                  >
                    View bag
                  </button>
                  <button
                    type="button"
                    className="btn-ghost flex-1"
                    onClick={resetShowroom}
                  >
                    Continue
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="btn-primary w-full"
                onClick={() => {
                  cart.add(product, activeColour.name, size, 1, false)
                  stageStore.set({ showroomState: 'CART_FEEDBACK' })
                }}
              >
                Add to bag · {money(product.price)}
              </button>
            )}

            <button
              type="button"
              onClick={() => openProduct(product.slug, color % product.colours.length, size)}
              className="mt-3 w-full cursor-pointer border border-[#2B303B] px-4 py-2.5 meta text-[#A5A8B0] transition-colors hover:border-[#C9AD82] hover:text-[#F3EFE6]"
            >
              Open 360° studio viewer
            </button>
          </div>
        </aside>
      </Frame>
    </CopyOverlay>
  )
}

function Scene10Copy({ inShop = false }: { inShop?: boolean }) {
  const activeIndex = useSceneIndex()
  const isSceneActive = activeIndex === 9 && !inShop

  return (
    <CopyOverlay scene={10}>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 w-[min(740px,76vw)]"
        style={{ background: VIGNETTE_GRADIENT }}
      />
      <Frame className="relative">
        <div
          className="absolute left-6 right-6 max-w-[560px] md:left-10 lg:left-16"
          style={{ top: 'clamp(160px, 28vh, 300px)' }}
        >
          <p className="meta text-[#C9AD82]">10 / EVER · COLLECTION 01</p>
          <h2 className="type-hero mt-3 text-[#F3EFE6]">Made to stay.</h2>
          <div className="mt-6 flex items-center gap-0" aria-hidden>
            <span className="block h-px w-8 bg-[#C9AD82]" />
            <span className="block h-px w-24 bg-[#2B303B]" />
          </div>
          <p className="type-body mt-5 max-w-[420px] text-[#A5A8B0]">
            From one spun fibre to six enduring silhouettes. Built in natural long-staple cotton for
            years of quiet wear.
          </p>

          <div
            className={`mt-8 flex flex-wrap items-center gap-3.5 ${
              isSceneActive ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
          >
            <button
              type="button"
              className="btn-primary"
              onClick={() => scrollToElementId('collection')}
            >
              Enter the store
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => scrollToTarget(0)}
            >
              Replay story
            </button>
          </div>
        </div>
      </Frame>
    </CopyOverlay>
  )
}

export function Cinematic({ inShop = false }: { inShop?: boolean }) {
  return (
    <>
      {/* Scroll-height tracks */}
      <div id="cinematic" className="pointer-events-none relative">
        {SCENES.map((s) => (
          <section
            key={s.id}
            id={`scene-${s.num}`}
            data-scene={s.num}
            data-scene-id={s.id}
            className="pointer-events-none relative"
            style={{ height: `${s.height * 100}svh` }}
          >
            {TOLD[s.num] && (
              <div className="sr-only">
                {s.num === 1 ? <h1>{TOLD[1][0]}</h1> : <h2>{TOLD[s.num][0]}</h2>}
                <p>{TOLD[s.num][1]}</p>
              </div>
            )}
          </section>
        ))}
      </div>

      {/* Viewport-locked HUD layer for all 10 scenes */}
      <div
        className="pointer-events-none fixed inset-0 z-20"
        style={{
          opacity: inShop ? 0 : 1,
          visibility: inShop ? 'hidden' : 'visible',
        }}
        aria-hidden={inShop}
      >
        <div
          id="cinematic-hud"
          className="pointer-events-none absolute inset-0 overflow-hidden text-[#F3EFE6]"
        >
          <Scene01Copy />
          <Scene02Copy />
          <Scene03Copy />
          <Scene04Copy />
          <Scene05Copy />
          <Scene06Copy />
          <Scene07Copy />
          <Scene08Copy />
          <Scene09Copy />
          <Scene10Copy inShop={inShop} />
        </div>
      </div>
    </>
  )
}
