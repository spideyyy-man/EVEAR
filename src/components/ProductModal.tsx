import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { GarmentViewer } from './GarmentViewer'
import { money, productBySlug } from '../lib/products'
import { closeProduct, useOpenProduct } from '../lib/productModal'
import { stageStore } from '../lib/scenes'
import { useCart } from '../lib/cart-types'
import { startScroll, stopScroll } from '../lib/smoothScroll'

export function ProductModal() {
  const slug = useOpenProduct()
  const cart = useCart()
  const [colourIndex, setColourIndex] = useState(0)
  const [size, setSize] = useState('M')
  const [sizeError, setSizeError] = useState(false)

  const product = slug ? productBySlug(slug) : null

  useEffect(() => {
    if (!slug) return
    setColourIndex(0)
    setSize('M')
    setSizeError(false)
    stageStore.set({ selected: slug, color: 0 })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeProduct()
    }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    stopScroll('product')
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      startScroll('product')
    }
  }, [slug])

  const colour = product ? product.colours[colourIndex % product.colours.length] : null

  return (
    <AnimatePresence>
      {product && colour && (
        <div className="fixed inset-0 z-[55] flex items-stretch justify-center bg-ink/70 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={`${product.name} details`}>
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="relative m-0 w-full max-w-[1180px] overflow-y-auto bg-ivory text-ink sm:m-6"
          >
            <button
              onClick={closeProduct}
              className="absolute right-4 top-4 z-10 label border border-ink/20 bg-ivory/90 px-3 py-2 hover:border-ink"
            >
              Close
            </button>

            <div className="grid grid-cols-1 md:grid-cols-[1.05fr_1fr]">
              <div className="relative border-b border-ink/10 md:border-b-0 md:border-r">
                <GarmentViewer colour={colour.hex} silhouette={product.silhouette} className="aspect-[4/5] w-full md:h-full" />
                <div className="absolute left-5 top-5">
                  <p className="label text-ink/64">{product.symbol} · {product.weight}</p>
                </div>
              </div>

              <div className="px-6 py-8 sm:px-9">
                <p className="label text-champagne-deep">{product.fit}</p>
                <h2 className="display mt-3 text-[clamp(1.9rem,3vw,2.6rem)]">{product.name}</h2>
                <p className="mt-2 tabular text-[0.95rem]">{money(product.price)}</p>

                <p className="mt-5 max-w-[44ch] text-[0.94rem] leading-relaxed text-ink/80">{product.story}</p>

                <div className="mt-7">
                  <p className="label text-ink/68">Colour — {colour.name}</p>
                  <div className="mt-2 flex gap-2" role="radiogroup" aria-label="Colour">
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
                        className="h-9 w-9 rounded-full border shadow-[inset_0_0_0_1px_rgba(245,240,231,0.55)] transition-transform hover:scale-105"
                        style={{
                          background: c.hex,
                          borderColor: i === colourIndex ? '#9b8061' : 'rgba(41,37,31,0.24)',
                          outline: i === colourIndex ? '1px solid rgba(133,136,115,0.55)' : 'none',
                          outlineOffset: 2,
                        }}
                      />
                    ))}
                  </div>
                </div>

                <div className="mt-6">
                  <div className="flex items-baseline justify-between">
                    <p className="label text-ink/68">Size</p>
                    <button
                      className="text-[0.78rem] uppercase tracking-[0.1em] text-ink/64 underline-offset-4 hover:text-ink hover:underline"
                      onClick={() => setSize('M')}
                    >
                      Size guide
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {product.sizes.map((s) => (
                      <button
                        key={s}
                        onClick={() => {
                          setSize(s)
                          setSizeError(false)
                        }}
                        aria-pressed={size === s}
                        className="min-w-11 border px-3 py-2.5 text-[0.8rem] uppercase tracking-[0.08em] transition-colors"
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
                  {sizeError && <p className="mt-2 text-[0.72rem]" style={{ color: '#9b8061' }}>Choose a size first.</p>}
                </div>

                <button
                  className="btn-primary mt-7 w-full"
                  onClick={() => {
                    if (!size) {
                      setSizeError(true)
                      return
                    }
                    cart.add(product, colour.name, size)
                    closeProduct()
                  }}
                >
                  Add to cart · {money(product.price)}
                </button>
                <p className="mt-3 text-[0.84rem] text-ink/66">
                  Free shipping over $250 · Made to order in Portugal · 30‑day returns
                </p>

                <dl className="mt-7 grid grid-cols-2 gap-x-5 gap-y-3 border-t border-ink/10 pt-5">
                  {[
                    ['Fabric', product.fabric],
                    ['Weight', product.weight],
                    ['Fit', product.fit],
                    ['Finish', product.details[1] ?? 'Garment washed'],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt className="label text-ink/64">{k}</dt>
                      <dd className="mt-1 text-[0.86rem] leading-snug">{v}</dd>
                    </div>
                  ))}
                </dl>

                <ul className="mt-5 space-y-1.5">
                  {product.details.map((d) => (
                    <li key={d} className="flex items-start gap-2 text-[0.86rem] text-ink/76">
                      <span className="mt-[7px] block h-px w-3 bg-champagne" aria-hidden />
                      {d}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
