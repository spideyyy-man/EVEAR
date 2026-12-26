import { useEffect, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ColourRadios } from '../ColourRadios'
import { PiecePhoto } from './PiecePhoto'
import { useCart } from '../../lib/cart-types'
import { money, type Product } from '../../lib/products'
import { openProduct, productModal } from '../../lib/productModal'
import { useStore } from '../../lib/store'
import { still } from '../../lib/still'

const EASE = [0.22, 1, 0.36, 1] as const

/** One piece on the store wall: its photograph, its colours, and a size away from the bag. */
export function Piece({
  ref,
  product,
  big,
  className,
  arrangement,
  order,
  walks,
  adding,
  setAdding,
}: {
  ref?: Ref<HTMLLIElement>
  product: Product
  big: boolean
  className: string
  /** changes when the wall is hung again; nothing else may move a piece */
  arrangement: string
  order: number
  /** it was in sight before the wall changed, so it is seen moving to its new place */
  walks: boolean
  adding: boolean
  setAdding: (on: boolean) => void
}) {
  const cart = useCart()
  const [colour, setColour] = useState(0)
  const [added, setAdded] = useState('')
  const plus = useRef<HTMLButtonElement>(null)
  const oneSize = product.sizes.length === 1

  // a colour picked on this piece's own page is the colour that comes back to the wall
  const picked = useStore(productModal, (s) => (s.slug === product.slug && s.from ? s.colour : -1))
  useEffect(() => {
    if (picked >= 0) setColour(picked)
  }, [picked])

  useEffect(() => {
    if (!added) return
    const t = window.setTimeout(() => setAdded(''), 2200)
    return () => window.clearTimeout(t)
  }, [added])

  const add = (size: string) => {
    cart.add(product, product.colours[colour].name, size, 1, false)
    setAdded(size)
    setAdding(false)
    plus.current?.focus({ preventScroll: true })
  }

  const calm = still()
  const move = { layout: { duration: walks ? 0.85 : 0, delay: walks ? Math.min(order, 8) * 0.015 : 0, ease: EASE } }

  // a piece from further down the wall would cross metres of empty paper; it is hung in place instead
  const card = useRef<HTMLDivElement>(null)
  const hungAs = useRef(arrangement)
  useLayoutEffect(() => {
    if (hungAs.current === arrangement) return
    hungAs.current = arrangement
    if (walks || calm) return
    card.current!.animate([{ opacity: 0, transform: 'translateY(36px)' }, { opacity: 1, transform: 'none' }], {
      duration: 620,
      delay: 60 + Math.min(order, 8) * 45,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'backwards',
    })
  }, [arrangement, walks, calm, order])

  return (
    <motion.li
      ref={ref}
      data-piece={product.slug}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: calm ? 0 : 0.45, delay: calm ? 0 : 0.22 } }}
      exit={{ opacity: 0, transition: { duration: calm ? 0 : 0.26 } }}
      className={`@container relative ${className}`}
    >
      <div ref={card} className="flex flex-col">
        {/* the paler patch a picture leaves on a wall */}
        <motion.div
          layout={!calm}
          layoutDependency={arrangement}
          transition={move}
          className="relative aspect-[4/5] bg-[#EAE4D8]"
        >
          <button
            type="button"
            aria-label={`${product.name}, open`}
            className="group absolute inset-0 cursor-pointer overflow-hidden"
            onClick={(e) => {
              setAdding(false)
              openProduct(product.slug, colour, undefined, e.currentTarget)
            }}
          >
            <span className="absolute inset-0 transition-transform duration-[1200ms] ease-[var(--ease-camera)] group-hover:scale-[1.025]">
              <PiecePhoto product={product} colour={colour} />
            </span>
          </button>

          <AnimatePresence initial={false}>
            {adding && (
              <motion.div
                role="group"
                aria-label={`Add ${product.name} in size`}
                initial={{ clipPath: 'inset(0 0% 0 100%)' }}
                animate={{ clipPath: 'inset(0 0% 0 0%)' }}
                exit={{ clipPath: 'inset(0 0% 0 100%)' }}
                transition={{ duration: calm ? 0 : 0.38, ease: EASE }}
                onKeyDown={(e) => {
                  if (e.key !== 'Escape') return
                  setAdding(false)
                  plus.current?.focus({ preventScroll: true })
                }}
                className="absolute right-12 bottom-0 left-0 grid grid-cols-3 bg-[#F3EFE6] @min-[300px]:grid-cols-6"
              >
                {product.sizes.map((s, i) => (
                  <button
                    key={s}
                    type="button"
                    autoFocus={i === 0}
                    onClick={() => add(s)}
                    className="h-12 cursor-pointer text-[0.86rem] font-medium transition-colors hover:bg-[#111318] hover:text-[#F3EFE6] focus-visible:!outline-offset-[-4px]"
                  >
                    {s}
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          <button
            ref={plus}
            type="button"
            aria-label={oneSize ? `Add ${product.name} to bag` : `Add ${product.name}, choose a size`}
            aria-expanded={oneSize ? undefined : adding}
            onClick={() => (oneSize ? add(product.sizes[0]) : setAdding(!adding))}
            className="absolute right-0 bottom-0 grid h-12 w-12 cursor-pointer place-items-center bg-[#F3EFE6] transition-colors hover:bg-[#111318] hover:text-[#F3EFE6]"
          >
            <svg
              viewBox="0 0 16 16"
              className="h-4 w-4 transition-transform duration-300 ease-[var(--ease-camera)]"
              style={{ transform: adding ? 'rotate(45deg)' : undefined }}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
              aria-hidden
            >
              <path d={added ? 'M2 8.5 6 12.5 14 4' : 'M8 1v14M1 8h14'} />
            </svg>
          </button>
        </motion.div>

        <motion.div
          layout={calm ? false : 'position'}
          layoutDependency={arrangement}
          transition={move}
          className="pt-3"
        >
          <div className="gap-x-3 @min-[220px]:flex @min-[220px]:items-baseline">
            <h3 className={`font-display leading-tight font-medium ${big ? 'text-[1.4rem] lg:text-[2.1rem]' : 'text-[1.4rem]'}`}>
              {product.name}
            </h3>
            <span className="tabular text-[0.92rem]" aria-live="polite">
              {added ? 'In your bag' : money(product.price)}
            </span>
          </div>
          {big && <p className="mt-1 hidden max-w-[52ch] text-[0.95rem] text-[#5C564A] lg:block">{product.story}</p>}
          <div className="-ml-2 [--chip:16px]">
            <ColourRadios
              name={`colour-${product.slug}`}
              colours={product.colours}
              value={colour}
              onChange={setColour}
            />
          </div>
        </motion.div>
      </div>
    </motion.li>
  )
}
