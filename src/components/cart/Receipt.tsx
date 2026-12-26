import { useRef, type ReactNode, type Ref } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { CHECKOUT_ENABLED, FREE_SHIPPING_AT, type CartLine } from '../../lib/cart-types'
import { money, productBySlug } from '../../lib/products'
import { TORN_END, TORN_SHEET, TORN_STUB, feed, useShift, type Shift } from './motion'

/** A row that the printer prints again, left to right, whenever `value` changes. */
function Ink({ value, now = false, children }: { value: string | number; now?: boolean; children: ReactNode }) {
  const still = useReducedMotion()
  return (
    <AnimatePresence initial={now}>
      <motion.div
        key={value}
        className="bag-row"
        initial={still ? false : { clipPath: 'inset(-10% 100% -10% 0%)' }}
        animate={{
          clipPath: 'inset(-10% 0% -10% 0%)',
          transition: { duration: 0.34, delay: now ? 0.75 : 0, ease: feed(9) },
        }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  )
}

export function Receipt({
  ref,
  lines,
  count,
  sums: { subtotal, shipping, total },
  open,
  still,
  torn,
  wait,
  known,
  grown,
  onTear,
  onShow,
}: {
  ref: Ref<HTMLDivElement>
  lines: CartLine[]
  count: number
  sums: { subtotal: number; shipping: number; total: number }
  open: boolean
  still: boolean
  torn: boolean
  /** seconds until the printer starts */
  wait: number
  /** lines printed on an earlier visit; null prints the whole receipt */
  known: Set<string> | null
  /** lines whose quantity went up since */
  grown: Set<string> | null
  onTear: () => void
  onShow: () => void
}) {
  const sheet = useRef<HTMLDivElement>(null)
  useShift(sheet, lines.map((l) => l.id).join(' '), still, (kind: Shift) =>
    kind === 'cut'
      ? { duration: 300, delay: 260, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }
      : { duration: 280, delay: kind === 'open' ? 800 : 300, easing: 'steps(4, end)' },
  )
  const rows = Math.min(lines.length, 7) + 5
  const away = { y: '-102%', transition: { duration: 0.26, ease: 'easeIn' as const } }

  return (
    <motion.section
      className="bag-till"
      aria-label="Receipt"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.2 } }}
      exit={{ opacity: 0, transition: { duration: 0.2, delay: 0.24 } }}
    >
      <div className="bag-printer">
        <span className="meta">{count === 1 ? '1 piece' : `${count} pieces`}</span>
        <span className="bag-sum tabular">{money(total)}</span>
        <button type="button" className="bag-show meta" onClick={onShow}>
          Receipt
        </button>
      </div>
      <div ref={ref} className="bag-paper">
        <div className="bag-stub" style={{ clipPath: TORN_STUB, opacity: torn ? 1 : 0 }} aria-hidden />
        <motion.div
          ref={sheet}
          className="bag-sheet"
          data-long={lines.length > 6 || undefined}
          // the left side gives first, so the sheet swings from its right corner
          style={{ originX: 1, originY: 0, clipPath: torn ? TORN_SHEET : undefined }}
          initial={known ? false : { y: '-102%' }}
          animate={
            torn
              ? {
                  y: [0, 12, 96],
                  x: [0, -4, -90],
                  rotate: [0, -2.6, -7],
                  scale: [1, 1, 1.12],
                  transition: { duration: 0.8, times: [0, 0.4, 1], ease: ['easeIn', [0.3, 0, 0.2, 1]] },
                }
              : open
                ? {
                    y: '0%',
                    x: 0,
                    rotate: 0,
                    scale: 1,
                    transition: { duration: rows * 0.07, delay: still ? 0 : wait, ease: feed(rows) },
                  }
                : away
          }
          exit={away}
        >
          <div className="bag-head">
            <p className="wordmark">EVER</p>
            <p>Symbolic wear</p>
          </div>

          <ul className="bag-lines">
            <AnimatePresence mode="popLayout" initial={false}>
              {lines.map((line) => {
                const { name, price } = productBySlug(line.slug)
                return (
                  <motion.li
                    key={line.id}
                    data-shift
                    data-fresh={(known && !known.has(line.id)) || undefined}
                    // struck through, then covered by the paper pulling up
                    variants={{ gone: { opacity: 0, transition: { duration: 0.01, delay: still ? 0 : 0.56 } } }}
                    exit="gone"
                  >
                    <Ink value={line.qty} now={!!grown?.has(line.id) && !!known?.has(line.id)}>
                      <span>
                        {line.qty} x {name}
                      </span>
                      <span>{money(price * line.qty)}</span>
                    </Ink>
                    <small>
                      {line.colour}, {line.size}
                    </small>
                    <motion.i
                      className="bag-strike"
                      aria-hidden
                      style={{ scaleX: 0 }}
                      variants={{ gone: { scaleX: 1, transition: { duration: 0.2, ease: 'easeOut' } } }}
                    />
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>

          <div className="bag-foot" data-shift style={{ clipPath: TORN_END }}>
            <dl>
              <Ink value={subtotal}>
                <dt>Subtotal</dt>
                <dd>{money(subtotal)}</dd>
              </Ink>
              <Ink value={shipping}>
                <dt>Shipping</dt>
                <dd>{shipping === 0 ? 'Free' : money(shipping)}</dd>
              </Ink>
            </dl>
            <dl className="bag-total">
              <Ink value={total}>
                <dt>Total</dt>
                <dd>{money(total)}</dd>
              </Ink>
            </dl>
            <p className="bag-note">
              {subtotal < FREE_SHIPPING_AT
                ? `${money(FREE_SHIPPING_AT - subtotal)} more and shipping is free`
                : 'Free shipping reached'}
            </p>
            <button type="button" className="bag-ink meta" onClick={onTear}>
              Checkout
            </button>
            <p className="bag-note">
              {CHECKOUT_ENABLED
                ? "You pay on Stripe's secure page."
                : 'Store preview. No payment is taken.'}
            </p>
          </div>
        </motion.div>
      </div>
    </motion.section>
  )
}
