import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { AnimatePresence, motion, useReducedMotion, type Variants } from 'framer-motion'
import oak from '../../assets/shop/oak.jpg'
import { MAX_QTY, totals, useCart, type CartLine } from '../../lib/cart-types'
import { foldedPhoto } from '../../lib/photos'
import { money, productBySlug } from '../../lib/products'
import { scrollToElementId } from '../../lib/smoothScroll'
import { Receipt } from './Receipt'
import { hash, useShift, type Shift } from './motion'

const priceOf = (slug: string) => productBySlug(slug).price
const EASE = [0.22, 1, 0.36, 1] as const

/** `a` is the resting angle, `d` the wait before the piece is set down. */
type Rest = { a: number; d: number }
const weight = (d: number, visualDuration: number) => ({
  type: 'spring' as const,
  bounce: 0,
  visualDuration,
  delay: d,
  opacity: { duration: 0.06, delay: d },
})
const LIFT = { duration: 0.24, ease: 'easeIn' as const }
// picked up: slowly off the wood, then straight out of the picture
const GONE = { duration: 0.56, ease: [0.55, 0, 0.75, 0.4] as const, opacity: { duration: 0.08, delay: 0.48 } }
const away = () => -window.innerHeight

const garment: Variants = {
  air: ({ a }: Rest) => ({ opacity: 0, y: -70, scale: 1.2, rotate: a + 5 }),
  rest: ({ a, d }: Rest) => ({ opacity: 1, y: 0, scale: 1, rotate: a, transition: weight(d, 0.42) }),
  lift: ({ a }: Rest) => ({ opacity: 1, y: -40, scale: 1.1, rotate: a, transition: LIFT }),
  gone: ({ a }: Rest) => ({ opacity: 0, y: away(), scale: 1.34, rotate: a + 6, transition: GONE }),
}
const shade: Variants = {
  air: ({ a }: Rest) => ({ opacity: 0, x: 60, y: 90, scale: 1.3, rotate: a + 5 }),
  rest: ({ a, d }: Rest) => ({ opacity: 0.55, x: 5, y: 9, scale: 1, rotate: a, transition: weight(d, 0.42) }),
  lift: ({ a }: Rest) => ({ opacity: 0.4, x: 40, y: 60, scale: 1.15, rotate: a, transition: LIFT }),
  gone: ({ a }: Rest) => ({ opacity: 0, x: 110, y: 150, scale: 1.45, rotate: a + 6, transition: { ...GONE, opacity: { duration: 0.4 } } }),
}
// the tag trails the cloth on its string and lands after it
const tag: Variants = {
  air: () => ({ opacity: 0, y: -80, rotate: 20 }),
  rest: ({ a, d }: Rest) => ({ opacity: 1, y: 0, rotate: a * -0.5, transition: weight(d + 0.1, 0.55) }),
  lift: () => ({ opacity: 1, y: -46, rotate: 6, transition: LIFT }),
  gone: () => ({ opacity: 0, y: away(), rotate: 20, transition: GONE }),
}

const slide = (kind: Shift): KeyframeAnimationOptions => ({
  duration: 460,
  delay: kind === 'cut' ? 160 : 0,
  easing: 'cubic-bezier(0.3, 0, 0.1, 1)',
})

const colourOf = ({ slug, colour }: CartLine) =>
  Math.max(0, productBySlug(slug).colours.findIndex((c) => c.name === colour))

/** Fetches the pictures before the bag opens, so a piece never lands without its cloth. */
export function warm(lines: CartLine[]) {
  for (const src of [oak, ...lines.map((l) => foldedPhoto(l.slug, colourOf(l)))]) {
    if (src) new Image().src = src
  }
}

function Cloth({ line }: { line: CartLine }) {
  const i = colourOf(line)
  const photo = foldedPhoto(line.slug, i)
  return photo ? (
    <img src={photo} alt="" width={640} height={640} decoding="sync" draggable={false} />
  ) : (
    <span className="bag-swatch" style={{ backgroundColor: productBySlug(line.slug).colours[i].hex }} />
  )
}

export function Counter({
  dialog,
  seen,
}: {
  dialog: RefObject<HTMLDivElement | null>
  seen: RefObject<CartLine[]>
}) {
  const { lines, open, closeCart, startCheckout, setQty, remove } = useCart()
  const still = useReducedMotion() ?? false
  // true for the first render only: later pieces are set down without waiting
  const [arriving, setArriving] = useState(true)
  /** ids that are new or grew since the last visit; when nothing did, the whole bag is laid out again */
  const [added] = useState(() => {
    const grew = lines.filter((l) => l.qty > (seen.current.find((s) => s.id === l.id)?.qty ?? 0))
    return new Set(grew.map((l) => l.id))
  })
  const [printed] = useState(() => new Set(seen.current.map((l) => l.id)))
  const onlyNew = added.size > 0 && printed.size > 0
  const [torn, setTorn] = useState(false)
  const pressed = useRef(false)
  const scroller = useRef<HTMLDivElement>(null)
  const pieces = useRef<HTMLUListElement>(null)
  const paper = useRef<HTMLDivElement>(null)
  const last = useRef(lines.length)
  const ids = lines.map((l) => l.id).join(' ')
  const empty = lines.length === 0
  const count = lines.reduce((n, l) => n + l.qty, 0)
  const sums = totals(lines, priceOf)

  useShift(pieces, ids, still, slide)
  useEffect(() => setArriving(false), [])

  // the piece that was just added must be in sight
  useLayoutEffect(() => {
    const fresh = arriving ? lines.findIndex((l) => onlyNew && added.has(l.id)) : lines.length - 1
    if (arriving ? fresh >= 0 : lines.length > last.current) {
      const li = pieces.current!.children[fresh] as HTMLElement
      const box = scroller.current!
      const over = li.offsetTop + li.offsetHeight + 90 - box.clientHeight
      if (over > box.scrollTop || li.offsetTop < box.scrollTop)
        box.scrollTo({ top: over, behavior: arriving || still ? 'auto' : 'smooth' })
    }
    last.current = lines.length
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids])

  // checkout opens while the torn sheet is still in the air; closing the bag calls it off
  useEffect(() => {
    if (!open || empty) setTorn(false)
    else if (torn) {
      const t = window.setTimeout(startCheckout, still ? 0 : 400)
      return () => window.clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [torn, open, empty])

  const waitFor = (id: string, i: number) => {
    if (!arriving || still) return 0
    if (onlyNew) return added.has(id) ? 0.4 : 0
    return 0.22 + Math.min(i, 8) * 0.07
  }
  const take = (id: string) => {
    remove(id)
    dialog.current?.focus()
  }

  return (
    <motion.div
      ref={dialog}
      tabIndex={-1}
      data-lenis-prevent
      className="bag"
      style={{ pointerEvents: open ? 'auto' : 'none' }}
      role="dialog"
      aria-modal="true"
      aria-label="Your bag"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.18 } }}
      exit={{ opacity: 0, transition: { duration: 0.2, delay: 0.16 } }}
      // a double-click on 'Add to bag' lands its second click here
      onClickCapture={(e) => {
        if (e.detail < 2) pressed.current = true
        else if (!pressed.current) e.stopPropagation()
      }}
    >
      {/* the camera tilts down until it looks straight at the counter */}
      <motion.div
        className="bag-top"
        initial={{ rotateX: 42, y: '38%', scale: 0.94 }}
        animate={{ rotateX: 0, y: '0%', scale: 1, transition: { duration: 0.62, ease: EASE } }}
        exit={{ rotateX: 26, y: '26%', scale: 0.97, transition: { duration: 0.36, ease: [0.5, 0, 0.8, 0.4] } }}
      >
        <div ref={scroller} className="bag-scroll">
          <div className="bag-counter" data-n={lines.length > 4 ? 'many' : lines.length}>
            <button type="button" onClick={closeCart} className="bag-close meta" aria-label="Close bag">
              Close
            </button>
            <svg className="bag-oak" aria-hidden>
              <pattern id="bag-oak" width="1180" height="1180" patternUnits="userSpaceOnUse" patternTransform="rotate(90)">
                <image href={oak} width="1181" height="1181" />
              </pattern>
              <rect width="100%" height="100%" fill="url(#bag-oak)" />
            </svg>
            <div className="bag-light" aria-hidden />

            <header className="bag-title">
              <h2 className="font-display">Your bag</h2>
              <p role="status" className="sr-only">
                {`${count} item${count === 1 ? '' : 's'}, subtotal ${money(sums.subtotal)}`}
              </p>
            </header>

            <ul ref={pieces} className="bag-pieces" aria-label="Pieces in your bag">
              <AnimatePresence mode="popLayout">
                {lines.map((line, i) => {
                  const { name } = productBySlug(line.slug)
                  const rest: Rest = {
                    a: (hash(line.id) - 0.5) * 15,
                    d: waitFor(line.id, i),
                  }
                  return (
                    <motion.li
                      key={line.id}
                      data-shift
                      className="bag-piece"
                      style={{ '--x': hash(line.id, 1) - 0.5, '--y': hash(line.id, 2) - 0.5 } as CSSProperties}
                      initial={arriving && onlyNew && !added.has(line.id) ? 'rest' : 'air'}
                      animate={open ? 'rest' : 'lift'}
                      variants={{ gone: { pointerEvents: 'none', zIndex: 4, transition: { duration: 0 } } }}
                      exit="gone"
                    >
                      <motion.div className="bag-cloth bag-shade" variants={shade} custom={rest} aria-hidden>
                        <Cloth line={line} />
                      </motion.div>
                      <motion.div className="bag-cloth" variants={garment} custom={rest} aria-hidden>
                        <Cloth line={line} />
                      </motion.div>
                      <motion.div className="bag-tag" variants={tag} custom={rest}>
                        <svg className="bag-string" viewBox="0 0 64 44" aria-hidden>
                          <path d="M61 41C44 40 47 18 30 21S14 12 3 4M61 41C50 30 38 34 27 25S12 16 3 4" />
                        </svg>
                        <div className="bag-card">
                          <p className="bag-name font-display">{name}</p>
                          <p className="bag-spec">
                            {line.colour}
                            <span>{line.size === 'One size' ? line.size : `Size ${line.size}`}</span>
                          </p>
                          <div className="bag-controls">
                            <button
                              type="button"
                              onClick={() => (line.qty === 1 ? take(line.id) : setQty(line.id, line.qty - 1))}
                              aria-label={`Decrease quantity of ${name}`}
                            >
                              −
                            </button>
                            <span className="tabular">
                              <span className="sr-only">Quantity </span>
                              {line.qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => setQty(line.id, line.qty + 1)}
                              aria-disabled={line.qty >= MAX_QTY}
                              aria-label={`Increase quantity of ${name}`}
                            >
                              +
                            </button>
                            <button
                              type="button"
                              className="bag-remove"
                              onClick={() => take(line.id)}
                              aria-label={`Remove ${name}`}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>

            <AnimatePresence>
              {!empty && (
                <Receipt
                  key="receipt"
                  ref={paper}
                  lines={lines}
                  count={count}
                  sums={sums}
                  open={open}
                  still={still}
                  torn={torn}
                  wait={!arriving ? 0.3 : onlyNew ? 0.8 : 0.45 + Math.min(lines.length, 8) * 0.07}
                  known={onlyNew && arriving ? printed : null}
                  grown={onlyNew && arriving ? added : null}
                  onTear={() => setTorn(true)}
                  onShow={() =>
                    scroller.current?.scrollTo({
                      top: paper.current!.offsetTop - 144,
                      behavior: still ? 'auto' : 'smooth',
                    })
                  }
                />
              )}
              {empty && (
                <motion.div
                  key="empty"
                  className="bag-empty"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: open ? 1 : 0, transition: { duration: 0.3, delay: still || !open ? 0 : 0.4 } }}
                  exit={{ opacity: 0, transition: { duration: 0.12 } }}
                >
                  <p className="font-display">Nothing on the counter yet.</p>
                  <button
                    type="button"
                    className="bag-ink meta"
                    onClick={() => {
                      closeCart()
                      // Lenis ignores scrollTo until the dialog has released its lock
                      requestAnimationFrame(() => scrollToElementId('shop'))
                    }}
                  >
                    Browse the collection
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}
