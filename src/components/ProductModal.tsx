import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, LayoutGroup, animate, motion, useMotionValue, usePresence } from 'framer-motion'
import { ColourRadios } from './ColourRadios'
import { Loupe } from './store/Loupe'
import { PiecePhoto, type View } from './store/PiecePhoto'
import { sizeGuide } from './store/sizeGuide'
import { FREE_SHIPPING_AT, useCart } from '../lib/cart-types'
import { fabricOf } from '../lib/fabrics'
import { foldedPhoto } from '../lib/photos'
import { closeProduct, productModal, useOpenProduct } from '../lib/productModal'
import { money, productBySlug } from '../lib/products'
import { stageStore } from '../lib/scenes'
import { useDialog } from '../lib/useDialog'
import { still } from '../lib/still'

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

export function ProductModal() {
  const slug = useOpenProduct()
  return <AnimatePresence>{slug && <ProductPage key={slug} slug={slug} />}</AnimatePresence>
}

function ProductPage({ slug }: { slug: string }) {
  const product = productBySlug(slug)
  const cart = useCart()
  const open = useOpenProduct() === slug
  const [present, leave] = usePresence()
  const dialog = useDialog(open, closeProduct)

  const [colourIndex, setColourIndex] = useState(() => productModal.get().colour % product.colours.length)
  const [size, setSize] = useState('')
  const [view, setView] = useState<View>('hung')
  const [closer, setCloser] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)
  const [landed, setLanded] = useState(false)
  const colour = product.colours[colourIndex]
  const guide = sizeGuide(product)

  const sheet = useRef<HTMLDivElement>(null)
  const photo = useRef<HTMLDivElement>(null)
  const print = useRef<HTMLDivElement>(null)
  const shadow = useRef<HTMLDivElement>(null)
  const origin = useRef<HTMLElement | null>(null)
  const settled = useRef(false)
  /** 0 on the wall, 1 on the page. Everything below is drawn from it, so it can turn back at any point. */
  const p = useMotionValue(0)

  const paint = () => {
    const t = p.get()
    const back = 1 - t
    const el = photo.current
    if (!el) return
    const calm = still()
    sheet.current!.style.opacity = String(clamp01(t * (calm ? 1 : 1.7)))

    // both places are read again each frame, so a scroll, a resize or a lost scrollbar cannot misplace it
    const wall = origin.current?.isConnected ? origin.current.getBoundingClientRect() : null
    if (calm) {
      el.style.opacity = String(t)
    } else if (t === 1) {
      el.style.transform = print.current!.style.clipPath = ''
      shadow.current!.style.opacity = '0'
    } else if (wall?.width) {
      const page = el.parentElement!.getBoundingClientRect()
      const lift = 4 * clamp01(t) * back
      const scale = 1 + (wall.width / page.width - 1) * back
      el.style.transform = `translate(${(wall.left - page.left) * back}px, ${(wall.top - page.top) * back}px) scale(${scale}) rotate(${-0.8 * lift}deg)`
      shadow.current!.style.opacity = String(lift)
      // the part that was under the page header stays under it
      const header = document.querySelector('[data-store-bar]')?.getBoundingClientRect().bottom ?? 0
      const hidden = clamp01((header - wall.top) / wall.height) * back
      print.current!.style.clipPath = hidden > 0 ? `inset(${hidden * 100}% 0 0 0)` : ''
    } else {
      // opened from somewhere without a photograph: the print unrolls from its top edge
      el.style.transform = `translateY(${-24 * back}px)`
      print.current!.style.clipPath = `inset(0 0 ${back * 100}% 0)`
    }

    dialog.current?.querySelectorAll<HTMLElement>('[data-late]').forEach((node, i) => {
      const own = calm ? t : clamp01((t - 0.62 - i * 0.025) / 0.2)
      node.style.opacity = own === 1 ? '' : String(own)
      node.style.transform = own === 1 || calm ? '' : `translateY(${(1 - own) * 16}px)`
    })
  }

  useEffect(() => p.on('change', paint))

  useLayoutEffect(() => {
    if (open) {
      const chosen = productModal.get()
      if (origin.current && origin.current !== chosen.from) origin.current.style.opacity = ''
      origin.current = chosen.from
      setColourIndex(chosen.colour % product.colours.length)
      setSize(product.sizes.includes(chosen.size) ? chosen.size : product.sizes[0])
      stageStore.set({ selected: slug, color: chosen.colour })
      // it leaves the wall; opacity, so the button can still take focus back
      if (origin.current) origin.current.style.opacity = '0'
    } else {
      setCloser(false)
      setView('hung')
    }
    settled.current = false
    setLanded(false)
    paint()
    const run = animate(p, open ? 1 : 0, {
      ...(still()
        ? { duration: 0.14 }
        : { type: 'spring', visualDuration: open ? 0.62 : 0.5, bounce: 0 }),
      onComplete: () => {
        settled.current = open
        if (!open) setLanded(true)
      },
    })
    return () => run.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (present || !landed) return
    if (origin.current) origin.current.style.opacity = ''
    leave()
  }, [present, landed, leave])

  useEffect(
    () => () => {
      if (origin.current) origin.current.style.opacity = ''
    },
    [],
  )

  const pickColour = (i: number) => {
    setColourIndex(i)
    stageStore.set({ color: i })
    // the card on the wall changes too, so the photograph that returns is the one that left
    productModal.set({ colour: i })
  }

  const views = foldedPhoto(slug, colourIndex) ? (['hung', 'folded'] as const) : []

  return (
    <div
      ref={dialog}
      tabIndex={-1}
      data-lenis-prevent
      className={`on-paper fixed inset-0 z-[55] text-[#111318] outline-none ${open ? '' : 'pointer-events-none'}`}
      role="dialog"
      aria-modal="true"
      aria-label={`${product.name} details`}
    >
      <div ref={sheet} className="absolute inset-0 bg-[#F3EFE6]" />

      <div className={`absolute inset-0 overflow-x-hidden overscroll-contain ${open ? 'overflow-y-auto' : 'overflow-y-hidden'}`}>
        <div className="mx-auto grid min-h-full max-w-[1500px] grid-cols-1 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-x-[clamp(40px,6vw,104px)] lg:px-12">
          <div className="lg:py-6">
            <div className="relative lg:sticky lg:top-6 lg:flex lg:gap-3">
              {views.length > 0 && (
                <div
                  data-late
                  className="absolute right-3 bottom-3 z-10 flex gap-2 lg:static lg:flex-col"
                  role="group"
                  aria-label="Photograph"
                >
                  {views.map((v) => (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={view === v}
                      onClick={() => {
                        setCloser(false)
                        setView(v)
                      }}
                      className={`relative h-[60px] w-12 cursor-pointer border lg:h-20 lg:w-16 ${view === v ? 'border-[#111318]' : 'border-[#111318]/15 hover:border-[#111318]/50'}`}
                    >
                      <span className="sr-only">{v === 'hung' ? 'Hung' : 'Folded'}</span>
                      <span aria-hidden>
                        <PiecePhoto product={product} colour={colourIndex} view={v} eager />
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* the frame keeps its place in the page while the photograph travels */}
              <div className="relative aspect-[4/5] w-full lg:w-[min(calc((100svh-48px)*0.8),800px,50vw)]">
                <div ref={photo} className="absolute inset-0 origin-top-left will-change-transform">
                  <div
                    ref={shadow}
                    aria-hidden
                    className="absolute inset-0 opacity-0 shadow-[0_40px_70px_-10px_rgba(40,30,18,0.5)]"
                  />
                  <div ref={print} className="absolute inset-0">
                    <Loupe on={closer} setOn={setCloser} ready={settled}>
                      <PiecePhoto product={product} colour={colourIndex} view={view} eager />
                    </Loupe>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <LayoutGroup>
            <div className="px-5 pt-7 sm:px-8 lg:max-w-[440px] lg:px-0 lg:pt-24 lg:pb-14">
              <div data-late>
                <h2 className="display pr-16 text-[clamp(2.4rem,4vw,3.6rem)] lg:pr-0">{product.name}</h2>
                <p className="mt-3 flex items-baseline gap-4 text-[#5C564A]">
                  <span className="tabular text-[1.05rem] font-semibold text-[#111318]">
                    {money(product.price)}
                  </span>
                  {product.fit}
                </p>
              </div>

              <p data-late className="mt-6 max-w-[42ch] leading-relaxed text-[#3A372F]">
                {product.story}
              </p>

              <div data-late className="mt-8">
                <p className="meta mb-1.5 text-[#5C564A]" aria-hidden>
                  {colour.name}
                </p>
                <ColourRadios
                  name="product-colour"
                  colours={product.colours}
                  value={colourIndex}
                  onChange={pickColour}
                />
              </div>

              <div data-late className="mt-6">
                <div className="flex items-center justify-between">
                  <p className="meta text-[#5C564A]" id="product-size">
                    Size
                  </p>
                  <button
                    type="button"
                    aria-expanded={guideOpen}
                    aria-controls="size-guide"
                    className="min-h-11 cursor-pointer text-[0.86rem] underline decoration-[#111318]/30 underline-offset-4 transition-colors hover:decoration-[#111318]"
                    onClick={() => setGuideOpen((v) => !v)}
                  >
                    {guideOpen ? 'Hide size guide' : 'Size guide'}
                  </button>
                </div>
                <div className="flex" role="group" aria-labelledby="product-size">
                  {product.sizes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSize(s)}
                      aria-pressed={size === s}
                      className={`-ml-px min-h-12 min-w-11 flex-1 cursor-pointer border text-[0.86rem] font-medium transition-colors first:ml-0 ${
                        size === s
                          ? 'border-[#111318] bg-[#111318] text-[#F3EFE6]'
                          : 'border-[#111318]/25 hover:bg-[#111318]/8'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <div id="size-guide">
                  <AnimatePresence initial={false}>
                    {guideOpen && (
                      <motion.div
                        initial={{ clipPath: 'inset(0 0 100% 0)', y: still() ? 0 : -10 }}
                        animate={{ clipPath: 'inset(0 0 0% 0)', y: 0 }}
                        exit={{ opacity: 0, transition: { duration: 0.12 } }}
                        transition={{ duration: still() ? 0 : 0.5, ease: [0.22, 1, 0.36, 1] }}
                        className="pt-5"
                      >
                        <table className="tabular w-full border-collapse text-left text-[0.86rem]">
                          <caption className="caption-bottom pt-3 text-left text-[0.8rem] text-[#5C564A]">
                            Finished garment, in cm. Provisional until release.
                          </caption>
                          <thead>
                            <tr className="border-b border-[#111318]/40 align-bottom text-[0.8rem] text-[#5C564A]">
                              {['Size', ...guide.columns].map((h) => (
                                <th key={h} scope="col" className="py-2 pr-2 font-normal first:pl-2">
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {guide.rows.map((r) => (
                              <tr
                                key={r.size}
                                className={`border-b border-[#111318]/12 ${r.size === size ? 'bg-[#111318]/7 font-semibold' : ''}`}
                              >
                                <th scope="row" className="py-2 pr-2 pl-2 font-semibold">
                                  {r.size}
                                </th>
                                {r.cm.map((n, i) => (
                                  <td key={guide.columns[i]}>{n}</td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* what follows slides down for the size guide instead of jumping */}
              <motion.div
                layout={still() ? false : 'position'}
                layoutDependency={guideOpen}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="sticky bottom-0 z-10 -mx-5 mt-6 sm:-mx-8 lg:static lg:mx-0"
              >
                <div data-late className="bg-[#F3EFE6] px-5 py-3 sm:px-8 lg:p-0">
                  <button
                    type="button"
                    className="btn-primary min-h-13 w-full"
                    onClick={() => {
                      if (!open) return
                      cart.add(product, colour.name, size)
                      closeProduct()
                    }}
                  >
                    {product.sizes.length > 1 ? `Add to bag, size ${size}` : 'Add to bag'}
                  </button>
                </div>
              </motion.div>

              <motion.div
                layout={still() ? false : 'position'}
                layoutDependency={guideOpen}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="pb-10 lg:pb-0"
              >
                <div data-late>
                  <p className="mt-3 text-[0.86rem] text-[#5C564A]">
                    Free shipping from {money(FREE_SHIPPING_AT)}. 30 days to return.
                  </p>
                  <p className="font-display mt-9 max-w-[30ch] text-[1.4rem] leading-snug">
                    {fabricOf(slug).hand}
                  </p>
                  <ul className="mt-6 border-t border-[#111318]/15 text-[0.9rem] text-[#3A372F]">
                    {[product.fabric, ...product.details].map((d) => (
                      <li key={d} className="border-b border-[#111318]/15 py-2.5">
                        {d}
                      </li>
                    ))}
                  </ul>
                </div>
              </motion.div>
            </div>
          </LayoutGroup>
        </div>
      </div>

      <button
        data-late
        type="button"
        onClick={closeProduct}
        className="meta absolute top-3 right-3 z-10 min-h-11 cursor-pointer bg-[#F3EFE6] px-4 transition-colors hover:bg-[#111318] hover:text-[#F3EFE6] lg:top-6 lg:right-8"
      >
        Close
      </button>
    </div>
  )
}
