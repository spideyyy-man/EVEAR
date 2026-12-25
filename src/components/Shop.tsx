import { useMemo, useState } from 'react'
import { ColourRadios } from './ColourRadios'
import { Viewer3D } from './Viewer3D'
import { fabricOf } from '../lib/fabrics'
import { weaveSwatch } from '../lib/weave'
import { PRODUCTS, money, type Product } from '../lib/products'
import { CHECKOUT_ENABLED, useCart } from '../lib/cart-types'
import { openProduct, useOpenProduct } from '../lib/productModal'
import { stageStore } from '../lib/scenes'
import { scrollToElementId, scrollToTarget } from '../lib/smoothScroll'

type Filter = 'All' | 'Cotton' | 'Linen' | 'Silk' | 'Twill'
type Sort = 'featured' | 'low' | 'high'

const FILTERS: Filter[] = ['All', 'Cotton', 'Linen', 'Silk', 'Twill']

const matches = (p: Product, f: Filter) => {
  if (f === 'All') return true
  return (
    p.fabric.toLowerCase().includes(f.toLowerCase()) ||
    p.name.toLowerCase().includes(f.toLowerCase())
  )
}

export function Shop() {
  const [filter, setFilter] = useState<Filter>('All')
  const [sort, setSort] = useState<Sort>('featured')
  const [selected, setSelected] = useState(PRODUCTS[0].slug)
  const [colourIndex, setColourIndex] = useState(0)
  const [size, setSize] = useState('M')
  const cart = useCart()
  const openSlug = useOpenProduct()

  const list = useMemo(() => {
    const base = PRODUCTS.filter((p) => matches(p, filter))
    if (sort === 'low') return [...base].sort((a, b) => a.price - b.price)
    if (sort === 'high') return [...base].sort((a, b) => b.price - a.price)
    return base
  }, [filter, sort])

  const product = PRODUCTS.find((p) => p.slug === selected) ?? PRODUCTS[0]
  const colour = product.colours[colourIndex % product.colours.length]

  const select = (slug: string) => {
    setSelected(slug)
    setColourIndex(0)
    stageStore.set({ selected: slug, color: 0 })
  }

  const quickAdd = () => {
    cart.add(product, colour.name, size)
  }

  return (
    <section
      id="shop"
      className="pointer-events-auto relative text-[#F3EFE6] transition-colors duration-700"
      // the room takes a little of the chosen colour; 14% keeps small grey text above 4.5:1
      style={{ backgroundColor: `color-mix(in oklab, ${colour.hex} 14%, #090A0D)` }}
    >
      {/* Header band */}
      <div className="mx-auto max-w-[1600px] px-5 pb-6 pt-24 sm:px-8 lg:px-12">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#2B303B] pb-3.5">
          <span className="meta text-[#C9AD82]">The store</span>
          <span className="meta text-[#A5A8B0]">Spring 2027 · Collection 01</span>
        </div>

        <div className="mt-14 grid grid-cols-1 items-end gap-9 lg:grid-cols-[1.3fr_1fr]">
          <h2 className="type-hero leading-[1.04] text-[#F3EFE6]">
            Cut from
            <br />
            one letter.
            <br />
            <span className="mt-2 inline-block text-[#C9AD82]">Worn your way.</span>
          </h2>
          <div className="max-w-[40ch] lg:justify-self-end">
            <p className="lede text-[#A5A8B0]">
              Six garments, cut from one letterform. Choose the cloth that moves the way you do.
              Turn any piece to see every side.
            </p>
            <div className="mt-6 flex flex-wrap gap-x-8 gap-y-3 border-t border-[#2B303B] pt-4">
              {[
                ['Made', 'Portugal'],
                ['Shipping', 'Free over $250'],
                ['Returns', '30 days'],
              ].map(([k, v]) => (
                <div key={k}>
                  <p className="meta text-[#A5A8B0]">{k}</p>
                  <p className="mt-1 text-[0.86rem] text-[#F3EFE6]">{v}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main split: sticky 3D studio + architectural garment cards */}
      <div className="mx-auto grid max-w-[1600px] grid-cols-1 gap-x-10 px-5 pb-20 pt-10 sm:px-8 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:px-12">
        {/* Sticky 3D studio inspector */}
        <div>
          <div className="border border-[#2B303B] bg-[#111318] p-5 lg:sticky lg:top-[92px]">
            <div className="relative border border-[#2B303B]">
              <Viewer3D
                colour={colour.hex}
                fabric={fabricOf(product.slug)}
                silhouette={product.silhouette}
                background="#0E1015"
                active={!openSlug}
                className="h-[min(62svh,620px)] w-full"
              />
              <div className="pointer-events-none absolute left-4 top-4 flex items-baseline gap-2 border border-[#2B303B] bg-[#111318] px-2.5 py-1.5">
                <span className="meta text-[#C9AD82]">{product.symbol}</span>
                <span className="meta text-[#A5A8B0]">/</span>
                <span className="meta text-[#A5A8B0]">{product.weight}</span>
              </div>
            </div>

            <div className="mt-5 flex items-start justify-between gap-4">
              <div>
                <h3 className="type-product text-[#F3EFE6]">{product.name}</h3>
                <p className="mt-1.5 text-[0.86rem] text-[#A5A8B0]">
                  {product.fabric} · {product.fit}
                </p>
              </div>
              <span className="type-price shrink-0 pt-1 text-[#C9AD82]">{money(product.price)}</span>
            </div>

            <div className="mt-4 flex items-center justify-between gap-4 border-t border-[#2B303B] pt-4">
              <ColourRadios
                name="shop-colour"
                colours={product.colours}
                value={colourIndex}
                onChange={(i) => {
                  setColourIndex(i)
                  stageStore.set({ color: i })
                }}
              />
              <span className="meta text-[#A5A8B0]">{colour.name}</span>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Size">
              {product.sizes.map((s) => {
                const active = size === s
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSize(s)}
                    aria-pressed={active}
                    className="min-w-10 cursor-pointer border px-3 py-2 text-[0.72rem] font-medium uppercase tracking-[0.1em] transition-colors"
                    style={{
                      borderColor: active ? '#C9AD82' : '#2B303B',
                      background: active ? '#1A1D24' : '#090A0D',
                      color: active ? '#F3EFE6' : '#A5A8B0',
                    }}
                  >
                    {s}
                  </button>
                )
              })}
            </div>

            <div className="mt-5 flex flex-wrap gap-2.5">
              <button type="button" className="btn-primary flex-1" onClick={quickAdd}>
                Add to bag · {money(product.price)}
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => openProduct(product.slug, colourIndex, size)}
              >
                Full details
              </button>
            </div>

            <p className="mt-3 text-[0.78rem] leading-relaxed text-[#A5A8B0]">
              Drag garment to rotate. Size {size} · {colour.name}.
            </p>
          </div>
        </div>

        {/* Catalogue filter bar & elevated architectural garment cards */}
        <div className="mt-12 lg:mt-0">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2B303B] pb-3.5">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by fabric">
              {FILTERS.map((f) => {
                const active = filter === f
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFilter(f)}
                    aria-pressed={active}
                    className="relative cursor-pointer px-3 py-2 meta transition-colors"
                    style={{
                      color: active ? '#F3EFE6' : '#A5A8B0',
                      background: active ? '#111318' : 'transparent',
                      border: active ? '1px solid #C9AD82' : '1px solid transparent',
                    }}
                  >
                    {f}
                    <span
                      aria-hidden
                      className="absolute inset-x-0 -bottom-px h-[2px] bg-[#C9AD82] transition-opacity"
                      style={{ opacity: active ? 1 : 0 }}
                    />
                  </button>
                )
              })}
            </div>

            <label className="flex items-center gap-2.5">
              <span className="meta text-[#A5A8B0]">Sort</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as Sort)}
                className="meta cursor-pointer border border-[#2B303B] bg-[#111318] px-3 py-2 text-[#F3EFE6] outline-none transition-colors focus:border-[#C9AD82]"
              >
                <option value="featured" className="bg-[#111318] text-[#F3EFE6]">
                  Featured
                </option>
                <option value="low" className="bg-[#111318] text-[#F3EFE6]">
                  Price · low to high
                </option>
                <option value="high" className="bg-[#111318] text-[#F3EFE6]">
                  Price · high to low
                </option>
              </select>
            </label>
          </div>

          <ul className="mt-5 space-y-4">
            {list.map((p) => {
              const active = p.slug === product.slug
              const heroColour = p.colours[0]
              return (
                <li key={p.slug}>
                  <div
                    className="group relative grid grid-cols-1 gap-5 border bg-[#111318] p-5 transition-colors duration-200 sm:grid-cols-[124px_1fr_auto] sm:items-center"
                    style={{
                      borderColor: active ? '#C9AD82' : '#2B303B',
                    }}
                  >
                    {/* Click target overlay for card selection */}
                    <button
                      type="button"
                      onClick={() => select(p.slug)}
                      className="absolute inset-0 z-0 cursor-pointer"
                      aria-label={`Show ${p.name} in the viewer`}
                      aria-pressed={active}
                    />

                    {/* the real weave of this product, in its first colour */}
                    <div
                      className="relative z-0 h-[124px] w-full overflow-hidden sm:w-[124px]"
                      aria-hidden
                    >
                      <div
                        className="h-full w-full bg-blend-multiply transition-transform duration-700 ease-[var(--ease-camera)] group-hover:scale-150"
                        style={{
                          backgroundColor: heroColour.hex,
                          backgroundImage: `url(${weaveSwatch(fabricOf(p.slug).weave)})`,
                          backgroundSize: '132px',
                        }}
                      />
                    </div>

                    {/* Product details */}
                    <div className="relative z-0 min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <h3 className="type-product text-[1.45rem] text-[#F3EFE6] transition-colors group-hover:text-[#C9AD82]">
                          {p.name}
                        </h3>
                        {active && <span className="meta text-[#C9AD82]">In studio</span>}
                      </div>
                      <p className="mt-1.5 text-[0.88rem] text-[#A5A8B0]">{p.fabric}</p>
                      <p className="mt-0.5 text-[0.82rem] text-[#A5A8B0]">{p.fit}</p>
                      {active && (
                        <p className="mt-3 max-w-[46ch] border-l border-[#C9AD82] pl-3 text-[0.84rem] leading-relaxed text-[#A5A8B0]">
                          {p.story}
                        </p>
                      )}
                    </div>

                    {/* Swatches, price & modal action */}
                    <div className="relative z-10 flex items-center justify-between gap-4 sm:flex-col sm:items-end sm:justify-center">
                      <span className="type-price text-[#F3EFE6]">{money(p.price)}</span>
                      <div className="flex items-center gap-1.5">
                        {p.colours.map((c) => (
                          <span
                            key={c.name}
                            className="h-3 w-3 border border-[#2B303B]"
                            style={{ background: c.hex }}
                            title={c.name}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => openProduct(p.slug)}
                        className="meta cursor-pointer border border-[#2B303B] bg-[#090A0D] px-3.5 py-2 text-[#F3EFE6] transition-colors hover:border-[#C9AD82] hover:text-[#C9AD82]"
                      >
                        View 3D
                      </button>
                    </div>
                  </div>
                </li>
              )
            })}
            {list.length === 0 && (
              <li className="border border-[#2B303B] bg-[#111318] py-12 text-center">
                <p className="font-display text-xl text-[#F3EFE6]">
                  No garments under this filter.
                </p>
                <button type="button" className="btn-ghost mt-4" onClick={() => setFilter('All')}>
                  Show everything
                </button>
              </li>
            )}
          </ul>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#2B303B] pt-5">
            <p className="meta text-[#A5A8B0]" role="status">
              {list.length} of {PRODUCTS.length} garments
            </p>
            <button
              type="button"
              className="meta cursor-pointer border-b border-[#C9AD82]/40 pb-0.5 text-[#F3EFE6] transition-colors hover:border-[#C9AD82] hover:text-[#C9AD82]"
              onClick={() => scrollToTarget(0)}
            >
              Back to the beginning
            </button>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-[#2B303B]">
        <div className="mx-auto grid max-w-[1600px] grid-cols-1 gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[1.4fr_1fr_1fr] lg:px-12">
          <div>
            <p className="wordmark text-[15px] tracking-[0.28em] text-[#F3EFE6]">EVER</p>
            <p className="mt-4 max-w-[28ch] text-[0.9rem] leading-relaxed text-[#A5A8B0]">
              EVER. Symbolic wear from one continuous thread. Designed in London, made in Portugal.
            </p>
          </div>
          <div>
            <p className="meta text-[#C9AD82]">Sections</p>
            <ul className="mt-3 space-y-2 text-[0.84rem]">
              {[
                ['The story', 'cinematic'],
                ['The collection', 'collection'],
                ['The showroom', 'scene-9'],
              ].map(([label, id]) => (
                <li key={id}>
                  <button
                    type="button"
                    className="cursor-pointer text-[#A5A8B0] transition-colors hover:text-[#F3EFE6]"
                    onClick={() => {
                      if (id === 'scene-9') {
                        const el = document.getElementById('scene-9')
                        if (el) scrollToTarget(el, Math.round(el.offsetHeight * 0.22))
                      } else {
                        scrollToElementId(id)
                      }
                    }}
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="meta text-[#C9AD82]">Care</p>
            <p className="mt-3 text-[0.9rem] leading-relaxed text-[#A5A8B0]">
              Wash cold, inside out. Dry in shade. Press on the reverse. The thread keeps its shape
              for years when you let it rest.
            </p>
            {!CHECKOUT_ENABLED && (
              <p className="meta mt-6 text-[#A5A8B0]">Demo store · no payment is taken</p>
            )}
          </div>
        </div>
        <div className="mx-auto max-w-[1600px] px-5 sm:px-8 lg:px-12">
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#2B303B] pb-12 pt-8">
            <span className="meta text-[#A5A8B0]">EVER · EDITION 01</span>
            <span className="meta text-[#C9AD82]">
              CRAFTED IN PORTUGAL · 240GSM LONG-STAPLE COTTON
            </span>
            <button
              type="button"
              onClick={() => scrollToTarget(0)}
              className="meta cursor-pointer border-b border-[#2B303B] pb-0.5 text-[#F3EFE6] transition-colors hover:border-[#C9AD82] hover:text-[#C9AD82]"
            >
              Back to top ↑
            </button>
          </div>
        </div>
      </footer>
    </section>
  )
}
