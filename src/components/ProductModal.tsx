import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ColourRadios } from './ColourRadios'
import { Viewer3D } from './Viewer3D'
import { money, productBySlug } from '../lib/products'
import { closeProduct, productModal, useOpenProduct } from '../lib/productModal'
import { stageStore } from '../lib/scenes'
import { FREE_SHIPPING_AT, useCart } from '../lib/cart-types'
import { fabricOf } from '../lib/fabrics'
import { useDialog } from '../lib/useDialog'

/**
 * PLACEHOLDER numbers, not measured garments: confirm with the pattern maker before launch.
 * Centimetres for a neutral body, scaled below by each product's silhouette.
 */
const PLACEHOLDER_GARMENT_CM: Record<string, { chest: number; length: number; sleeve: number }> = {
  XS: { chest: 96, length: 67, sleeve: 20 },
  S: { chest: 102, length: 69, sleeve: 21 },
  M: { chest: 108, length: 71, sleeve: 22 },
  L: { chest: 114, length: 73, sleeve: 23 },
  XL: { chest: 120, length: 75, sleeve: 24 },
  XXL: { chest: 126, length: 77, sleeve: 25 },
}

export function ProductModal() {
  const slug = useOpenProduct()
  const cart = useCart()
  const [colourIndex, setColourIndex] = useState(0)
  const [size, setSize] = useState('M')
  const [guideOpen, setGuideOpen] = useState(false)
  const dialog = useDialog(slug !== null, closeProduct)

  const product = slug ? productBySlug(slug) : null

  useEffect(() => {
    if (!slug) return
    const chosen = productModal.get()
    setColourIndex(chosen.colour)
    setSize(chosen.size)
    setGuideOpen(false)
    stageStore.set({ selected: slug, color: chosen.colour })
  }, [slug])

  const colour = product ? product.colours[colourIndex % product.colours.length] : null

  return (
    <AnimatePresence>
      {product && colour && (
        <div
          ref={dialog}
          tabIndex={-1}
          data-lenis-prevent
          className="fixed inset-0 z-[55] flex items-stretch justify-center outline-none"
          style={{ background: 'rgba(7, 8, 11, 0.88)' }}
          role="dialog"
          aria-modal="true"
          aria-label={`${product.name} details`}
        >
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="relative m-0 w-full max-w-[1180px] overflow-y-auto border border-[#2B303B] bg-[#111318] text-[#F3EFE6] shadow-[0_24px_64px_rgba(0,0,0,0.65)] sm:m-6"
          >
            <button
              type="button"
              onClick={closeProduct}
              className="meta absolute right-4 top-4 z-10 min-h-11 cursor-pointer border border-[#2B303B] bg-[#090A0D] px-3.5 py-2.5 text-[#A5A8B0] transition-colors hover:border-[#C9AD82] hover:text-[#F3EFE6]"
            >
              Close
            </button>

            <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
              <div className="relative border-b border-[#2B303B] md:border-b-0 md:border-r">
                <Viewer3D
                  colour={colour.hex}
                  fabric={fabricOf(product.slug)}
                  silhouette={product.silhouette}
                  background="#0E1015"
                  className="aspect-[4/5] w-full md:h-full"
                />
                <div className="pointer-events-none absolute left-5 top-5 border border-[#2B303B] bg-[#111318] px-3 py-1.5">
                  <p className="meta text-[#C9AD82]">
                    {product.symbol} <span className="text-[#747984]" aria-hidden>/</span>{' '}
                    <span className="text-[#A5A8B0]">{product.weight}</span>
                  </p>
                </div>
              </div>

              <div className="px-6 py-8 sm:px-9">
                <p className="meta text-[#C9AD82]">{product.fit}</p>
                <h2 className="display mt-3 text-[clamp(1.9rem,3vw,2.6rem)] text-[#F3EFE6]">
                  {product.name}
                </h2>
                <p className="mt-2 tabular text-[1rem] font-semibold text-[#C9AD82]">
                  {money(product.price)}
                </p>

                <p className="mt-5 max-w-[44ch] text-[0.94rem] leading-relaxed text-[#A5A8B0]">
                  {product.story}
                </p>
                <p className="mt-3 max-w-[44ch] text-[0.94rem] leading-relaxed text-[#F3EFE6]">
                  <span className="meta mr-2 text-[#C9AD82]">In the hand</span>
                  {fabricOf(product.slug).hand}
                </p>

                <div className="mt-7 border-t border-[#2B303B] pt-5">
                  <p className="meta mb-2 text-[#A5A8B0]" aria-hidden>
                    Colour / {colour.name}
                  </p>
                  <ColourRadios
                    name="product-colour"
                    colours={product.colours}
                    value={colourIndex}
                    onChange={(i) => {
                      setColourIndex(i)
                      stageStore.set({ color: i })
                    }}
                  />
                </div>

                <div className="mt-6">
                  <div className="flex items-center justify-between">
                    <p className="meta text-[#A5A8B0]">Size / {size}</p>
                    <button
                      type="button"
                      aria-expanded={guideOpen}
                      aria-controls="size-guide"
                      className="meta min-h-11 cursor-pointer text-[#A5A8B0] underline-offset-4 transition-colors hover:text-[#C9AD82] hover:underline"
                      onClick={() => setGuideOpen((v) => !v)}
                    >
                      {guideOpen ? 'Hide size guide' : 'Size guide'}
                    </button>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {product.sizes.map((s) => {
                      const active = size === s
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSize(s)}
                          aria-pressed={active}
                          className="min-h-11 min-w-11 cursor-pointer border px-3 py-2.5 text-[0.78rem] font-medium uppercase tracking-[0.1em] transition-colors"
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
                  <div id="size-guide" hidden={!guideOpen} className="mt-4">
                    <table className="w-full border-collapse text-left text-[0.82rem] tabular">
                      <caption className="mb-2 text-left text-[0.78rem] leading-relaxed text-[#A5A8B0]">
                        Garment measurements in cm. These are provisional and may change before
                        release.
                      </caption>
                      <thead>
                        <tr className="meta border-b border-[#2B303B] text-[#A5A8B0]">
                          {['Size', 'Chest, around', 'Length', 'Sleeve'].map((h) => (
                            <th key={h} scope="col" className="py-2 pr-2 font-normal">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {product.sizes.map((s) => {
                          const cm = PLACEHOLDER_GARMENT_CM[s]
                          const cut = product.silhouette
                          return (
                            <tr
                              key={s}
                              className={`border-b border-[#2B303B] ${s === size ? 'text-[#C9AD82]' : 'text-[#F3EFE6]'}`}
                            >
                              <th scope="row" className="py-2 pr-2 font-medium">
                                {s}
                              </th>
                              <td>{Math.round(cm.chest * cut.bodyWidth)}</td>
                              <td>{Math.round(cm.length * cut.bodyLength)}</td>
                              <td>{Math.round(cm.sleeve * cut.sleeve)}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn-primary mt-7 w-full"
                  onClick={() => {
                    // the closing dialog stays clickable while it animates out
                    if (!productModal.get().slug) return
                    cart.add(product, colour.name, size)
                    closeProduct()
                  }}
                >
                  Add to bag · {money(product.price)}
                </button>
                <p className="mt-3 text-[0.82rem] text-[#A5A8B0]">
                  Free shipping from {money(FREE_SHIPPING_AT)} · Made to order in Portugal · 30‑day returns
                </p>

                <dl className="mt-7 grid grid-cols-2 gap-x-5 gap-y-4 border-t border-[#2B303B] pt-5">
                  {[
                    ['Fabric', product.fabric],
                    ['Weight', product.weight],
                    ['Fit', product.fit],
                    ['Finish', product.details[1] ?? 'Garment washed'],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt className="meta text-[#A5A8B0]">{k}</dt>
                      <dd className="mt-1 text-[0.86rem] leading-snug text-[#F3EFE6]">{v}</dd>
                    </div>
                  ))}
                </dl>

                <ul className="mt-5 space-y-2 border-t border-[#2B303B] pt-5">
                  {product.details.map((d) => (
                    <li key={d} className="flex items-start gap-2.5 text-[0.86rem] text-[#A5A8B0]">
                      <span className="mt-[9px] block h-px w-3 shrink-0 bg-[#C9AD82]" aria-hidden />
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
