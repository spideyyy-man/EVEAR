import { useMemo, useState } from 'react'
import { GarmentViewer } from './GarmentViewer'
import { GarmentMark } from './marks'
import { PRODUCTS, money, type Product } from '../lib/products'
import { useCart } from '../lib/cart-types'
import { openProduct } from '../lib/productModal'
import { stageStore } from '../lib/scenes'
import { scrollToElementId, scrollToTarget } from '../lib/smoothScroll'

type Filter = 'All' | 'Cotton' | 'Linen' | 'Silk' | 'Twill'
type Sort = 'featured' | 'low' | 'high'

const FILTERS: Filter[] = ['All', 'Cotton', 'Linen', 'Silk', 'Twill']

const matches = (p: Product, f: Filter) => {
  if (f === 'All') return true
  return p.fabric.toLowerCase().includes(f.toLowerCase()) || p.name.toLowerCase().includes(f.toLowerCase())
}

export function Shop() {
  const [filter, setFilter] = useState<Filter>('All')
  const [sort, setSort] = useState<Sort>('featured')
  const [selected, setSelected] = useState(PRODUCTS[0].slug)
  const [colourIndex, setColourIndex] = useState(0)
  const [size, setSize] = useState('M')
  const cart = useCart()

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
    <section id="shop" className="pointer-events-auto relative bg-chalk text-ink">
      {/* ---------------------------------------------------------- */}
      <div className="mx-auto max-w-[1600px] px-5 pb-6 pt-24 sm:px-8 lg:px-12">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-ink/12 pb-4">
          <span className="label text-ink/62">Shop Evear</span>
          <span className="label text-ink/62">Spring 2027</span>
        </div>

        <div className="mt-14 grid grid-cols-1 items-end gap-9 lg:grid-cols-[1.3fr_1fr]">
          <h2 className="type-hero">
            Cut from
            <br />
            one letter.
            <br />
            <span className="text-bronze">Worn your way.</span>
          </h2>
          <div className="max-w-[40ch] lg:justify-self-end">
            <p className="lede text-ink/78">
              Six garments, cut from one letterform. Choose the cloth that moves the way you do.
              Turn any piece to see every side.
            </p>
            <div className="mt-5 flex flex-wrap gap-x-8 gap-y-2">
              {[
                ['Made', 'Portugal'],
                ['Shipping', 'Free over $250'],
                ['Returns', '30 days'],
              ].map(([k, v]) => (
                <div key={k}>
                  <p className="label text-ink/58">{k}</p>
                  <p className="mt-1 text-[0.86rem]">{v}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ---------------------------------------------------------- */}
      <div className="mx-auto grid max-w-[1600px] grid-cols-1 gap-x-12 px-5 pb-16 pt-10 sm:px-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:px-12">
        {/* sticky viewer */}
        <div>
          <div className="lg:sticky lg:top-[92px]">
            <div className="relative">
              <GarmentViewer colour={colour.hex} silhouette={product.silhouette} className="h-[min(68svh,700px)] w-full" />
              <div className="pointer-events-none absolute left-4 top-4 flex items-baseline gap-2">
                <span className="label text-ink/68">{product.symbol}</span>
                <span className="label text-ink/54">·</span>
                <span className="label text-ink/68">{product.weight}</span>
              </div>
            </div>

            <div className="mt-5 flex items-start justify-between gap-4">
              <div>
                <h3 className="type-product">{product.name}</h3>
                <p className="mt-1.5 text-[0.86rem] text-ink/72">{product.fit}</p>
              </div>
              <span className="type-price">{money(product.price)}</span>
            </div>

            <div className="mt-4 flex items-center justify-between gap-4 border-t border-ink/10 pt-4">
              <div className="flex gap-2" role="radiogroup" aria-label="Colour">
                {product.colours.map((c, i) => (
                  <button
                    key={c.name}
                    role="radio"
                    aria-checked={i === colourIndex}
                    aria-label={c.name}
                    onClick={() => {
                      setColourIndex(i)
                      stageStore.set({ color: i })
                    }}
                    className="h-7 w-7 rounded-full border transition-transform hover:scale-105"
                    style={{
                      background: c.hex,
                      borderColor: i === colourIndex ? '#9b8061' : 'rgba(41,37,31,0.24)',
                      outline: i === colourIndex ? '1px solid rgba(119,122,101,0.55)' : 'none',
                      outlineOffset: 2,
                    }}
                  />
                ))}
              </div>
              <span className="label text-ink/68">{colour.name}</span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {product.sizes.map((s) => (
                <button
                  key={s}
                  onClick={() => setSize(s)}
                  aria-pressed={size === s}
                  className="min-w-10 border px-2.5 py-1.5 text-[0.72rem] uppercase tracking-[0.08em] transition-colors"
                  style={{
                    borderColor: size === s ? '#282722' : 'rgba(41,37,31,0.18)',
                    background: size === s ? '#282722' : 'transparent',
                    color: size === s ? '#f2efe8' : '#282722',
                  }}
                >
                  {s}
                </button>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button className="btn-primary flex-1" onClick={quickAdd}>
                Add to cart · {money(product.price)}
              </button>
              <button className="btn-ghost" onClick={() => openProduct(product.slug)}>
                Details
              </button>
            </div>

            <p className="mt-3 text-[0.8rem] leading-relaxed text-ink/70">
              Drag the garment to turn it. Size {size}, {colour.name}.
            </p>
          </div>
        </div>

        {/* index */}
        <div className="mt-12 lg:mt-0">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-ink/12 pb-3">
            <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by fabric">
              {FILTERS.map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  aria-pressed={filter === f}
                  className="label border px-3 py-2 transition-colors"
                  style={{
                    borderColor: filter === f ? '#282722' : 'transparent',
                    color: filter === f ? '#282722' : 'rgba(41,37,31,0.55)',
                  }}
                >
                  {f}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2">
              <span className="label text-ink/58">Sort</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as Sort)}
                className="label border-b border-ink/20 bg-transparent py-1 pr-1 outline-none focus:border-ink"
              >
                <option value="featured">Featured</option>
                <option value="low">Price · low to high</option>
                <option value="high">Price · high to low</option>
              </select>
            </label>
          </div>

          <ul>
            {list.map((p, i) => {
              const active = p.slug === product.slug
              return (
                <li key={p.slug} className="border-b border-ink/10">
                  <div
                    className="group relative grid grid-cols-[1fr_auto] items-center gap-4 py-6 transition-colors"
                    style={{ background: active ? 'rgba(119,122,101,0.08)' : 'transparent' }}
                  >
                    <button
                      onClick={() => select(p.slug)}
                      className="absolute inset-0 z-0"
                      aria-label={`Show ${p.name} in the viewer`}
                      aria-pressed={active}
                    />
                    <div className="relative z-0 min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <p className="type-product text-[1.25rem]">{p.name}</p>
                        <span className="meta text-bronze">{p.symbol}</span>
                      </div>
                      <p className="mt-1.5 text-[0.86rem] text-ink/72">{p.fabric}</p>
                      <p className="mt-0.5 text-[0.82rem] text-ink/64">{p.fit}</p>
                    </div>

                    <div className="relative z-10 flex items-center gap-4">
                      <div className="hidden gap-1 sm:flex">
                        {p.colours.map((c) => (
                          <span
                            key={c.name}
                            className="h-2.5 w-2.5 rounded-full ring-1 ring-ink/15"
                            style={{ background: c.hex }}
                            title={c.name}
                          />
                        ))}
                      </div>
                      <span className="type-price">{money(p.price)}</span>
                      <button
                        onClick={() => openProduct(p.slug)}
                        className="label hidden border border-ink/20 px-3 py-2 transition-colors hover:border-ink sm:block"
                      >
                        View
                      </button>
                    </div>
                  </div>
                  {i === 0 && active && (
                    <div className="flex items-start gap-3 pb-5 pl-9">
                      <span className="mt-[9px] block h-px w-6 bg-bronze" aria-hidden />
                      <p className="max-w-[48ch] text-[0.88rem] leading-relaxed text-ink/76">{p.story}</p>
                    </div>
                  )}
                </li>
              )
            })}
            {list.length === 0 && (
              <li className="py-12 text-center">
                <p className="font-display text-xl">No garments under this filter.</p>
                <button className="btn-ghost mt-4" onClick={() => setFilter('All')}>
                  Show everything
                </button>
              </li>
            )}
          </ul>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
            <p className="label text-ink/58">{list.length} of {PRODUCTS.length} garments</p>
            <button
              className="label border-b border-ink/30 pb-0.5 transition-colors hover:border-ink"
              onClick={() => scrollToTarget(0)}
            >
              Back to the beginning
            </button>
          </div>
        </div>
      </div>

      {/* ---------------------------------------------------------- */}
      <footer className="border-t border-ink/12">
        <div className="mx-auto grid max-w-[1600px] grid-cols-1 gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[1.4fr_1fr_1fr] lg:px-12">
          <div>
            <GarmentMark className="h-6 w-auto text-ink/80" />
            <p className="mt-4 max-w-[28ch] text-[0.9rem] leading-relaxed text-ink/72">
              Evear. Symbolic wear from one continuous thread. Designed in London, made in Portugal.
            </p>
          </div>
          <div>
            <p className="label text-ink/58">Sections</p>
            <ul className="mt-3 space-y-2 text-[0.82rem]">
              {[
                ['The story', 'cinematic'],
                ['The collection', 'scene-11'],
                ['The showroom', 'scene-14'],
              ].map(([label, id]) => (
                <li key={id}>
                  <button
                    className="text-ink/72 transition-colors hover:text-ink"
                    onClick={() => scrollToElementId(id)}
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="label text-ink/58">Care</p>
            <p className="mt-3 text-[0.9rem] leading-relaxed text-ink/72">
              Wash cold, inside out. Dry in shade. Press on the reverse. The thread keeps its shape for
              years when you let it rest.
            </p>
            <p className="label mt-6 text-ink/54">Demo store · no payment is taken</p>
          </div>
        </div>
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 border-t border-ink/10 px-5 py-6 sm:px-8 lg:px-12">
          <span className="label text-ink/58">© 2027 Evear</span>
          <span className="label text-ink/58">Every thread has a story</span>
        </div>
      </footer>
    </section>
  )
}
