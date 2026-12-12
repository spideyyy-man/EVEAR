import { useEffect, useState, type ReactNode } from 'react'
import { SCENES, stageStore, useStage } from '../lib/scenes'
import { PRODUCTS, money } from '../lib/products'
import { openProduct } from '../lib/productModal'
import { scrollToElementId } from '../lib/smoothScroll'

/* ------------------------------------------------------------------ */
/*  Scene shell                                                        */
/*  A sticky frame inside a tall section: the world holds still while   */
/*  the visitor moves through it. Text enters only when the shot is     */
/*  stable, and leaves before the next one arrives (see .scene-copy).   */
/* ------------------------------------------------------------------ */

function Section({
  scene,
  children,
  tone = 'light',
}: {
  scene: number
  children: ReactNode
  tone?: 'light' | 'dark'
}) {
  const data = SCENES[scene - 1]
  return (
    <section
      id={`scene-${scene}`}
      data-scene={scene}
      aria-label={data.name}
      className="pointer-events-none relative"
      style={{ height: `${data.height * 100}svh` }}
    >
      <div
        className="pointer-events-none sticky top-0 h-[100svh] w-full overflow-hidden"
        style={{ color: tone === 'dark' ? '#f2efe8' : '#282722' }}
      >
        <div className="scene-copy h-full w-full">{children}</div>
      </div>
    </section>
  )
}

/** Shared measure and rhythm for every camera shot. 64px gutters at 1440. */
function Frame({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`relative mx-auto flex h-full w-full max-w-[1920px] flex-col px-5 sm:px-10 lg:px-16 ${className}`}
    >
      {children}
    </div>
  )
}

/** A soft wash behind text: chalk on light rooms, ink on the dark one. */
function Scrim({ side = 'bottom', dark = false }: { side?: 'bottom' | 'left'; dark?: boolean }) {
  const c = dark ? '40,39,34' : '242,239,232'
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0"
      style={{
        background:
          side === 'bottom'
            ? `linear-gradient(to top, rgba(${c},0.94) 0%, rgba(${c},0.55) 30%, rgba(${c},0) 66%)`
            : `linear-gradient(to right, rgba(${c},0.95) 0%, rgba(${c},0.6) 38%, rgba(${c},0) 70%)`,
      }}
    />
  )
}

/* ------------------------------------------------------------------ */
/*  The letter                                                         */
/* ------------------------------------------------------------------ */

function Scene01() {
  return (
    <Section scene={1}>
      <Scrim side="bottom" />
      <Frame className="justify-start pt-[37.8svh]">
        <div className="flex items-end justify-between gap-10">
          <div className="max-w-[600px]">
            <h1 className="type-hero">
              One thread
              <br />
              becomes fabric.
            </h1>
            <p className="lede mt-10 max-w-[390px] text-walnut">
              Follow the making of a garment, from its first fibre to its final form.
            </p>
          </div>
          <div className="hidden flex-col items-end gap-4 pb-1 sm:flex">
            <span className="meta text-ink/70">Scroll</span>
            <span className="scroll-cue" aria-hidden />
          </div>
        </div>
      </Frame>
    </Section>
  )
}

function Scene02() {
  return (
    <Section scene={2}>
      <Scrim side="bottom" />
      <Frame className="justify-end pb-12">
        <div className="flex flex-col gap-10 sm:flex-row sm:items-end sm:justify-between">
          <p className="type-scene max-w-[18ch]">The same line, up close.</p>
          <p className="lede max-w-[390px] border-l border-ink/15 pl-6 text-walnut sm:text-right">
            Every EVEAR shirt begins with one line. You walk beside it here, then wear it.
          </p>
        </div>
      </Frame>
    </Section>
  )
}

function Scene03() {
  return (
    <Section scene={3}>
      <Scrim side="bottom" />
      <Frame className="justify-end pb-10">
        <div className="grid max-w-[1180px] grid-cols-2 items-end gap-x-6 gap-y-10 sm:grid-cols-[auto_1fr_auto] sm:gap-10">
          <div>
            <p className="display-tight text-[clamp(3.2rem,8.4vw,6.4rem)] leading-[0.8]">E</p>
            <span className="meta mt-4 block text-bronze">Expression</span>
          </div>

          <div className="order-3 col-span-2 max-w-[390px] border-l border-ink/15 pl-6 sm:order-none sm:col-span-1 sm:justify-self-center sm:border-0 sm:pl-0 sm:text-center">
            <p className="lede text-walnut">You buy clothes.</p>
            <p className="lede text-walnut">You wear what you believe.</p>
            <p className="lede mt-4 text-ink">EVEAR joins the two: a mark, and a body.</p>
          </div>

          <div className="text-right">
            <p className="display-tight text-[clamp(3.2rem,8.4vw,6.4rem)] leading-[0.8] text-bronze">
              VER
            </p>
            <span className="meta mt-4 block text-ink/72">Expression and the wearer</span>
          </div>
        </div>
      </Frame>
    </Section>
  )
}

/* ------------------------------------------------------------------ */
/*  The material                                                       */
/* ------------------------------------------------------------------ */

function Scene04() {
  return (
    <Section scene={4}>
      <Scrim side="bottom" />
      <Frame className="justify-end pb-10">
        <div className="flex flex-col gap-10 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="type-scene max-w-[14ch]">
            One thread.
            <br />
            Everything starts here.
          </h2>
          <dl className="grid w-full max-w-sm grid-cols-2 gap-x-8 gap-y-5">
            {[
              ['Fibre', 'Long-staple cotton'],
              ['Spin', 'Compact, 60s count'],
              ['Finish', 'Enzyme washed'],
              ['Origin', 'Kayseri, Turkey'],
            ].map(([k, v]) => (
              <div key={k} className="border-t border-ink/15 pt-3">
                <dt className="meta text-ink/72">{k}</dt>
                <dd className="mt-2 text-[0.9375rem] leading-snug text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Frame>
    </Section>
  )
}

function Scene05() {
  return (
    <Section scene={5}>
      <Scrim side="bottom" />
      <Frame className="justify-end pb-10">
        <div>
          <h2 className="type-scene max-w-[16ch]">Woven, not printed.</h2>
          <div className="mt-8 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <p className="lede max-w-[390px] text-walnut">
              The surface is the design. Light moves, and the cloth answers.
            </p>
            <p className="meta text-ink/72">Cotton poplin · 240 gsm</p>
          </div>
        </div>
      </Frame>
    </Section>
  )
}

function Scene06() {
  return (
    <Section scene={6}>
      <Scrim side="bottom" />
      <Frame className="justify-end pb-10">
        <div className="flex flex-col gap-7 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="type-scene max-w-[15ch]">The shirt takes shape.</h2>
          <div className="max-w-[390px]">
            <p className="meta text-bronze">The Quiet One</p>
            <p className="copy mt-3 text-walnut">
              Relaxed body. Ribbed crew neck. One small graphite E at the chest, placed where
              only light finds it.
            </p>
            <p className="type-price mt-4 text-ink">
              {money(PRODUCTS[0].price)} <span className="meta ml-2 text-ink/72">Three colourways</span>
            </p>
          </div>
        </div>
      </Frame>
    </Section>
  )
}

function Scene07() {
  const labels = [
    { title: 'Ribbed crew neck', note: 'Double-stitched, 4 mm', pos: 'left-[4%] top-[30%]' },
    { title: 'Set-in sleeve', note: 'Dropped shoulder line', pos: 'right-[5%] bottom-[26%]' },
    { title: 'Flatlock seam', note: 'Closed, no raw edge', pos: 'left-[4%] top-[64%]' },
  ]
  return (
    <Section scene={7}>
      <div className="relative h-full w-full">
        <Frame className="justify-end pb-10">
          <p className="type-scene max-w-[13ch]">Every seam is finished.</p>
        </Frame>

        {labels.map((l) => (
          <div key={l.title} className={`absolute hidden items-center gap-3 sm:flex ${l.pos}`}>
            <span className="h-px w-10 bg-ink/35" aria-hidden />
            <div className="border border-oat bg-chalk px-3 py-2">
              <p className="label text-ink">{l.title}</p>
              <p className="meta mt-1 text-ink/72">{l.note}</p>
            </div>
          </div>
        ))}
      </div>
    </Section>
  )
}

function Scene08() {
  return (
    <Section scene={8}>
      <Scrim side="bottom" />
      <Frame className="justify-end pb-10">
        <div className="flex flex-col gap-8 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="type-scene max-w-[13ch]">Cut for a body in motion.</h2>
          <div className="max-w-[390px]">
            <p className="lede text-walnut">
              The shoulder drops. The hem lifts. The cloth keeps its own weight.
            </p>
            <p className="meta mt-4 text-ink/72">Six sizes, XS to XXL</p>
          </div>
        </div>
      </Frame>
    </Section>
  )
}

/* ------------------------------------------------------------------ */
/*  The expression                                                     */
/* ------------------------------------------------------------------ */

function Scene09() {
  return (
    <Section scene={9} tone="dark">
      <div className="pointer-events-none absolute inset-0 bg-ink" aria-hidden />
      <Frame className="items-center justify-center text-center">
        <div className="flex flex-col items-center">
          <p className="meta text-oat/70">The idea</p>
          <h2 className="type-hero mt-6">
            Not just what you wear.
          </h2>
          <h2 className="type-hero mt-2 italic text-oat">
            What you represent.
          </h2>
          <span aria-hidden className="mt-10 block h-px w-28 bg-oat/40" />
          <p className="lede mt-6 max-w-[390px] text-chalk/80">
            A shirt is the surface. What you stand for is the point.
          </p>
        </div>
      </Frame>
    </Section>
  )
}

function Scene10() {
  const people = [
    { name: 'Mara', role: 'Architect', piece: 'The Negative Space' },
    { name: 'Ilyas', role: 'Sound designer', piece: 'Second Skin' },
    { name: 'Noor', role: 'Writer', piece: 'The Symbol' },
  ]
  return (
    <Section scene={10}>
      <Scrim side="bottom" />
      <Frame className="justify-end pb-10">
        <div>
          <p className="type-scene max-w-[16ch]">Different people. The same thread.</p>
          <div className="mt-9 grid grid-cols-1 gap-6 border-t border-ink/15 pt-6 sm:grid-cols-3">
            {people.map((p) => (
              <div key={p.name} className="flex items-baseline justify-between gap-4 sm:block">
                <p className="label text-ink">{p.name}</p>
                <p className="text-[0.9375rem] text-walnut">{p.role}</p>
                <p className="meta mt-1 text-bronze sm:mt-3">{p.piece}</p>
              </div>
            ))}
          </div>
        </div>
      </Frame>
    </Section>
  )
}

function Scene11() {
  const hover = useStage((s) => s.hover)
  return (
    <Section scene={11}>
      <Scrim side="bottom" />
      <Frame className="justify-between pb-8 pt-28">
        <div className="flex items-baseline justify-between gap-6">
          <div>
            <p className="meta text-bronze">The collection</p>
            <h2 className="type-scene mt-3 max-w-[16ch]">Six pieces, one thread.</h2>
          </div>
          <span className="meta hidden text-ink/72 sm:block">Spring 2027</span>
        </div>

        <div>
          <div
            className="no-scrollbar pointer-events-auto -mx-5 flex snap-x gap-px overflow-x-auto sm:mx-0 sm:grid sm:grid-cols-6 sm:gap-x-3 sm:overflow-visible"
            data-lenis-prevent
          >
            {PRODUCTS.map((p) => {
              const active = hover === p.slug
              return (
                <button
                  key={p.slug}
                  onMouseEnter={() => stageStore.set({ hover: p.slug })}
                  onMouseLeave={() => stageStore.set({ hover: null })}
                  onFocus={() => stageStore.set({ hover: p.slug })}
                  onBlur={() => stageStore.set({ hover: null })}
                  onClick={() => openProduct(p.slug)}
                  className="group min-w-[200px] flex-1 snap-start border-t px-4 pb-3 pt-4 text-left transition-colors duration-300 focus-visible:border-moss sm:min-w-0 sm:flex-none"
                  style={{
                    borderColor: active ? '#777a65' : 'rgba(40,39,34,0.16)',
                    background: active ? 'rgba(232,227,217,0.9)' : 'transparent',
                  }}
                >
                  <div className="flex items-baseline justify-between">
                    <span className="meta text-bronze">{p.symbol}</span>
                    <span className="type-price text-ink/75">{money(p.price)}</span>
                  </div>
                  <p className="type-product mt-2 text-[1.25rem]">{p.name}</p>
                  <div className="mt-4 flex gap-1.5">
                    {p.colours.map((c) => (
                      <span
                        key={c.name}
                        className="h-2 w-2 rounded-full ring-1 ring-ink/15"
                        style={{ background: c.hex }}
                      />
                    ))}
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </Frame>
    </Section>
  )
}

function Scene12() {
  const selected = useStage((s) => s.selected)
  const colour = useStage((s) => s.color)
  const product = PRODUCTS.find((p) => p.slug === selected) ?? PRODUCTS[0]
  const active = product.colours[colour % product.colours.length]

  return (
    <Section scene={12}>
      <Scrim side="bottom" />
      <Frame className="justify-end pb-10">
        <div className="flex flex-col gap-8 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="type-scene max-w-[10ch]">Made to be yours.</h2>

          <div className="pointer-events-auto w-full max-w-[340px]">
            <div className="flex items-center justify-between border-b border-ink/18 pb-2.5">
              <span className="type-product text-[1.15rem]">{product.name}</span>
              <span className="type-price text-ink">{money(product.price)}</span>
            </div>
            <p className="meta mt-4 text-ink/72">Colour · {active.name}</p>
            <div className="mt-3 flex gap-2.5" role="radiogroup" aria-label="Garment colour">
              {product.colours.map((c, i) => (
                <button
                  key={c.name}
                  role="radio"
                  aria-checked={i === colour % product.colours.length}
                  aria-label={c.name}
                  onClick={() => stageStore.set({ color: i })}
                  className="h-8 w-8 rounded-full border transition-transform duration-300 hover:scale-105"
                  style={{
                    background: c.hex,
                    borderColor:
                      i === colour % product.colours.length ? '#777a65' : 'rgba(40,39,34,0.22)',
                    outline:
                      i === colour % product.colours.length
                        ? '1px solid rgba(119,122,101,0.5)'
                        : 'none',
                    outlineOffset: 2,
                  }}
                />
              ))}
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              <button onClick={() => openProduct(product.slug)} className="btn-primary">
                View this shirt
              </button>
              <button
                onClick={() => {
                  stageStore.set({
                    selected:
                      PRODUCTS[(PRODUCTS.findIndex((p) => p.slug === product.slug) + 1) % PRODUCTS.length]
                        .slug,
                  })
                  stageStore.set({ color: 0 })
                }}
                className="btn-ghost text-ink"
              >
                Next garment
              </button>
            </div>
          </div>
        </div>
      </Frame>
    </Section>
  )
}

/* ------------------------------------------------------------------ */
/*  The threshold                                                      */
/* ------------------------------------------------------------------ */

function Scene13() {
  return (
    <Section scene={13}>
      <Frame className="items-center justify-end pb-[9vh] text-center">
        <div className="flex flex-col items-center">
          <h2 className="type-hero">Enter EVEAR.</h2>
          <p className="lede mt-5 max-w-[390px] text-walnut">
            The story ends where the store begins. Same thread, now in your hands.
          </p>
          <button
            onClick={() => scrollToElementId('shop')}
            className="btn-primary pointer-events-auto mt-8"
          >
            Enter the store
          </button>
        </div>
      </Frame>
    </Section>
  )
}

/* ------------------------------------------------------------------ */
/*  The showroom                                                       */
/* ------------------------------------------------------------------ */

/** The garment label: appears 120ms after the pointer lands, leaves in 100ms. */
function HoverLabel() {
  const hover = useStage((s) => s.hover)
  const [shown, setShown] = useState<string | null>(null)

  useEffect(() => {
    if (hover) {
      const t = window.setTimeout(() => setShown(hover), 120)
      return () => window.clearTimeout(t)
    }
    const t = window.setTimeout(() => setShown(null), 100)
    return () => window.clearTimeout(t)
  }, [hover])

  const product = PRODUCTS.find((p) => p.slug === shown)

  return (
    <div
      className="pointer-events-auto absolute right-5 top-[116px] z-20 w-[220px] sm:right-10 lg:right-16"
      style={{
        background: '#f2efe8',
        color: '#282722',
        border: '1px solid #d5cabb',
        boxShadow: '0 8px 24px rgba(40,39,34,0.08)',
        padding: '12px 14px',
        opacity: product ? 1 : 0,
        transform: product ? 'translateY(0)' : 'translateY(6px)',
        transition: 'opacity 180ms cubic-bezier(0.4,0,0.2,1), transform 180ms cubic-bezier(0.4,0,0.2,1)',
        pointerEvents: product ? 'auto' : 'none',
      }}
      aria-live="polite"
    >
      {product && (
        <>
          <p className="type-product text-[1.0625rem] leading-tight">{product.name}</p>
          <p className="type-price mt-1.5">{money(product.price)}</p>
          <button
            className="meta mt-3 block text-bronze underline-offset-4 hover:underline"
            onClick={() => openProduct(product.slug)}
          >
            View garment
          </button>
        </>
      )}
    </div>
  )
}

function Scene14() {
  const selected = useStage((s) => s.selected)
  const reset = useStage((s) => s.reset)
  const product = PRODUCTS.find((p) => p.slug === selected) ?? PRODUCTS[4]

  return (
    <Section scene={14}>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-44"
        style={{ background: 'linear-gradient(to bottom, rgba(232,227,217,0.97), rgba(232,227,217,0))' }}
      />
      <Frame className="justify-between pb-8 pt-28">
        <div />

        <HoverLabel />

        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div
            data-ui
            className="pointer-events-auto max-w-[318px] border border-oat bg-chalk p-5"
            aria-live="polite"
          >
            <div className="flex items-baseline justify-between gap-4">
              <p className="meta text-ink/72">Selected</p>
              <span className="meta text-ink/72">{product.symbol}</span>
            </div>
            <p className="type-product mt-2">{product.name}</p>
            <p className="mt-1.5 text-[0.875rem] leading-snug text-walnut">
              {product.fabric} · {product.fit}
            </p>

            <div className="mt-3 flex items-center gap-2">
              <span className="meta text-ink/72">Colours</span>
              <span className="flex gap-1">
                {product.colours.map((c) => (
                  <span
                    key={c.name}
                    className="h-2.5 w-2.5 rounded-full ring-1 ring-ink/15"
                    style={{ background: c.hex }}
                    title={c.name}
                  />
                ))}
              </span>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-ink/10 pt-3">
              <span className="type-price text-ink">{money(product.price)}</span>
              <button className="meta link-line text-ink" onClick={() => openProduct(product.slug)}>
                View garment
              </button>
            </div>
            <p className="meta mt-3 text-ink/45">Click a shirt to look closer</p>
          </div>

          <div data-ui className="pointer-events-auto flex flex-wrap items-center justify-end gap-3">
            <p className="meta mr-2 hidden text-ink/72 sm:block">
              Drag to look · arrow keys to move
            </p>
            <button className="btn-ghost text-ink" onClick={() => stageStore.set({ reset: reset + 1 })}>
              Reset view
            </button>
            <button className="btn-primary" onClick={() => scrollToElementId('shop')}>
              Open the store
            </button>
          </div>
        </div>
      </Frame>
    </Section>
  )
}

function Scene15() {
  return (
    <Section scene={15}>
      <Frame className="justify-between pb-10 pt-28">
        <div className="mx-auto max-w-[640px] text-center">
          <p className="meta text-bronze">The memory</p>
          <h2 className="type-hero mt-4">One thread, worn for years.</h2>
          <p className="lede mx-auto mt-5 max-w-[390px] text-walnut">
            It began as a single line. It ends as the shirt you reach for. The thread does not
            disappear. It stays in the cloth.
          </p>
        </div>

        <div className="flex flex-col items-center gap-8">
          <div className="pointer-events-auto flex flex-wrap justify-center gap-3">
            <button className="btn-primary" onClick={() => scrollToElementId('scene-11')}>
              Explore the collection
            </button>
            <button className="btn-ghost text-ink" onClick={() => scrollToElementId('shop')}>
              Continue shopping
            </button>
          </div>
          <p className="meta text-ink/72">EVEAR — symbolic wear · Spring 2027</p>
        </div>
      </Frame>
    </Section>
  )
}

export function Cinematic() {
  return (
    <div id="cinematic" className="relative">
      <Scene01 />
      <Scene02 />
      <Scene03 />
      <Scene04 />
      <Scene05 />
      <Scene06 />
      <Scene07 />
      <Scene08 />
      <Scene09 />
      <Scene10 />
      <Scene11 />
      <Scene12 />
      <Scene13 />
      <Scene14 />
      <Scene15 />
    </div>
  )
}
