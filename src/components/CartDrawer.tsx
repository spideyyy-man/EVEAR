import { AnimatePresence, motion } from 'framer-motion'
import { useCart } from '../lib/cart-types'
import { FREE_SHIPPING_AT, totals } from '../lib/cart-types'
import { money, productBySlug } from '../lib/products'
import { scrollToElementId } from '../lib/smoothScroll'

export function CartDrawer() {
  const cart = useCart()
  const priceOf = (slug: string) => productBySlug(slug).price
  const { subtotal, shipping, total } = totals(cart.lines, priceOf)
  const count = cart.lines.reduce((n, l) => n + l.qty, 0)
  const remaining = Math.max(0, FREE_SHIPPING_AT - subtotal)
  const progress = Math.min(1, subtotal / FREE_SHIPPING_AT)

  return (
    <AnimatePresence>
      {cart.open && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Shopping cart">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="absolute inset-0 bg-ink/60 backdrop-blur-[2px]"
            onClick={cart.closeCart}
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'tween', ease: [0.22, 1, 0.36, 1], duration: 0.55 }}
            className="absolute right-0 top-0 flex h-full w-full max-w-[440px] flex-col bg-ivory text-ink"
          >
            <header className="flex items-center justify-between border-b border-ink/10 px-6 py-5">
              <div className="flex items-baseline gap-3">
                <h2 className="font-display text-[1.3rem] leading-none tracking-tight">Your cart</h2>
                <span className="label text-ink/64">{String(count).padStart(2, '0')}</span>
              </div>
              <button onClick={cart.closeCart} className="label border border-ink/15 px-3 py-2 hover:border-ink" aria-label="Close cart">
                Close
              </button>
            </header>

            {cart.lines.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-5 px-8 text-center">
                <p className="font-display text-2xl leading-tight">Nothing here yet.</p>
                <p className="max-w-[28ch] text-[0.95rem] text-ink/74">
                  Every garment begins as one thread. Pick where yours starts.
                </p>
                <button
                  className="btn-primary mt-2"
                  onClick={() => {
                    cart.closeCart()
                    scrollToElementId('shop')
                  }}
                >
                  Browse the collection
                </button>
              </div>
            ) : (
              <>
                <div className="border-b border-ink/10 px-6 py-4">
                  <div className="flex items-center justify-between text-[0.74rem] uppercase tracking-[0.12em] text-ink/70">
                    <span>{remaining > 0 ? `${money(remaining)} to free shipping` : 'Free shipping applied'}</span>
                    <span>{money(subtotal)}</span>
                  </div>
                  <div className="mt-2 h-px w-full bg-ink/12">
                    <div
                      className="h-px bg-ink transition-all duration-500"
                      style={{ width: `${progress * 100}%` }}
                    />
                  </div>
                </div>

                <ul className="flex-1 overflow-y-auto px-6">
                  {cart.lines.map((line) => {
                    const p = productBySlug(line.slug)
                    const c = p.colours.find((x) => x.name === line.colour) ?? p.colours[0]
                    return (
                      <li key={line.id} className="flex gap-4 border-b border-ink/10 py-5">
                        <div
                          className="mt-0.5 h-16 w-14 shrink-0"
                          style={{
                            background: `linear-gradient(160deg, ${c.hex}, ${c.hex}dd 60%, #28272218)`,
                            border: '1px solid rgba(41,37,31,0.3)',
                          }}
                          aria-hidden
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-[0.98rem] leading-tight">{p.name}</p>
                              <p className="mt-1 text-[0.78rem] text-ink/70">
                                {line.colour} · Size {line.size}
                              </p>
                            </div>
                            <span className="tabular text-[0.9rem]">{money(p.price * line.qty)}</span>
                          </div>
                          <div className="mt-3 flex items-center gap-3">
                            <div className="flex items-center border border-ink/15">
                              <button
                                className="h-8 w-8 text-sm leading-none hover:bg-ink/5"
                                onClick={() => cart.setQty(line.id, line.qty - 1)}
                                aria-label={`Decrease quantity of ${p.name}`}
                              >
                                −
                              </button>
                              <span className="tabular w-6 text-center text-[0.82rem]">{line.qty}</span>
                              <button
                                className="h-8 w-8 text-sm leading-none hover:bg-ink/5"
                                onClick={() => cart.setQty(line.id, line.qty + 1)}
                                aria-label={`Increase quantity of ${p.name}`}
                              >
                                +
                              </button>
                            </div>
                            <button
                              className="text-[0.74rem] uppercase tracking-[0.1em] text-ink/68 underline-offset-4 hover:text-ink hover:underline"
                              onClick={() => cart.remove(line.id)}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>

                <footer className="border-t border-ink/10 px-6 py-5">
                  <dl className="space-y-2 text-[0.82rem]">
                    <div className="flex justify-between">
                      <dt className="text-ink/70">Subtotal</dt>
                      <dd className="tabular">{money(subtotal)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-ink/70">Shipping</dt>
                      <dd className="tabular">{shipping === 0 ? 'Free' : money(shipping)}</dd>
                    </div>
                    <div className="flex justify-between border-t border-ink/10 pt-2 text-[0.95rem]">
                      <dt>Total</dt>
                      <dd className="tabular">{money(total)}</dd>
                    </div>
                  </dl>
                  <button className="btn-primary mt-4 w-full" onClick={cart.startCheckout}>
                    Checkout
                  </button>
                  <p className="mt-3 text-center text-[0.72rem] leading-relaxed text-ink/62">
                    Demo store. No payment is taken and no order is shipped.
                  </p>
                </footer>
              </>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  )
}
