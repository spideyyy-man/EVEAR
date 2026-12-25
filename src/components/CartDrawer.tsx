import { AnimatePresence, motion } from 'framer-motion'
import { CHECKOUT_ENABLED, FREE_SHIPPING_AT, totals, useCart } from '../lib/cart-types'
import { money, productBySlug } from '../lib/products'
import { scrollToElementId } from '../lib/smoothScroll'
import { useDialog } from '../lib/useDialog'

export function CartDrawer() {
  const cart = useCart()
  const dialog = useDialog(cart.open, cart.closeCart)
  const priceOf = (slug: string) => productBySlug(slug).price
  const { subtotal, shipping, total } = totals(cart.lines, priceOf)
  const count = cart.lines.reduce((n, l) => n + l.qty, 0)
  const remaining = Math.max(0, FREE_SHIPPING_AT - subtotal)
  const progress = Math.min(1, subtotal / FREE_SHIPPING_AT)

  return (
    <AnimatePresence>
      {cart.open && (
        <div
          ref={dialog}
          tabIndex={-1}
          data-lenis-prevent
          className="fixed inset-0 z-50 outline-none"
          role="dialog"
          aria-modal="true"
          aria-label="Your bag"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="absolute inset-0"
            style={{ background: 'rgba(7, 8, 11, 0.82)' }}
            // a double-click on 'Add to bag' lands its second click here
            onClick={(e) => e.detail < 2 && cart.closeCart()}
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'tween', ease: [0.22, 1, 0.36, 1], duration: 0.55 }}
            className="absolute right-0 top-0 flex h-full w-full max-w-[440px] flex-col border-l border-[#2B303B] bg-[#111318] text-[#F3EFE6] shadow-[-16px_0_48px_rgba(0,0,0,0.6)]"
          >
            <header className="flex items-center justify-between border-b border-[#2B303B] px-6 py-5">
              <div className="flex items-baseline gap-3">
                <h2 className="font-display text-[1.45rem] leading-none tracking-tight text-[#F3EFE6]">
                  Your bag
                </h2>
                <span className="meta text-[#C9AD82]">{String(count).padStart(2, '0')}</span>
              </div>
              <p role="status" className="sr-only">
                {`${count} item${count === 1 ? '' : 's'}, subtotal ${money(subtotal)}`}
              </p>
              <button
                type="button"
                onClick={cart.closeCart}
                className="meta min-h-11 cursor-pointer border border-[#2B303B] bg-[#090A0D] px-3 py-2 text-[#A5A8B0] transition-colors hover:border-[#C9AD82] hover:text-[#F3EFE6]"
                aria-label="Close bag"
              >
                Close
              </button>
            </header>

            {cart.lines.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-5 px-8 text-center">
                <p className="font-display text-2xl leading-tight text-[#F3EFE6]">
                  Nothing here yet.
                </p>
                <p className="max-w-[28ch] text-[0.95rem] text-[#A5A8B0]">
                  Every garment begins as one thread. Pick where yours starts.
                </p>
                <button
                  type="button"
                  className="btn-primary mt-2"
                  onClick={() => {
                    cart.closeCart()
                    // Lenis ignores scrollTo until the dialog has released its lock
                    requestAnimationFrame(() => scrollToElementId('shop'))
                  }}
                >
                  Browse the collection
                </button>
              </div>
            ) : (
              <>
                <div className="border-b border-[#2B303B] px-6 py-4">
                  <div className="flex items-center justify-between meta text-[#A5A8B0]">
                    <span>
                      {remaining > 0 ? `${money(remaining)} to free shipping` : 'Free shipping applied'}
                    </span>
                    <span className="text-[#F3EFE6]">{money(subtotal)}</span>
                  </div>
                  <div className="mt-2.5 h-px w-full bg-[#2B303B]">
                    <div
                      className="h-px bg-[#C9AD82] transition-all duration-500"
                      style={{ width: `${progress * 100}%` }}
                    />
                  </div>
                </div>

                <ul className="flex-1 overflow-y-auto px-6">
                  {cart.lines.map((line) => {
                    const p = productBySlug(line.slug)
                    const c = p.colours.find((x) => x.name === line.colour) ?? p.colours[0]
                    return (
                      <li key={line.id} className="flex gap-4 border-b border-[#2B303B] py-5">
                        <div
                          className="mt-0.5 h-16 w-14 shrink-0 border border-[#2B303B]"
                          style={{
                            background: `linear-gradient(160deg, ${c.hex}, ${c.hex}cc 68%, #090A0D 100%)`,
                          }}
                          aria-hidden
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-display text-[1.12rem] leading-tight text-[#F3EFE6]">
                                {p.name}
                              </p>
                              <p className="mt-1 text-[0.78rem] text-[#A5A8B0]">
                                {line.colour} · Size {line.size}
                              </p>
                            </div>
                            <span className="tabular text-[0.92rem] font-medium text-[#F3EFE6]">
                              {money(p.price * line.qty)}
                            </span>
                          </div>
                          <div className="mt-3 flex items-center gap-3">
                            <div className="flex items-center border border-[#2B303B] bg-[#090A0D]">
                              <button
                                type="button"
                                className="h-11 w-11 cursor-pointer text-sm leading-none text-[#A5A8B0] transition-colors hover:bg-[#1A1D24] hover:text-[#F3EFE6]"
                                onClick={() => {
                                  cart.setQty(line.id, line.qty - 1)
                                  if (line.qty === 1) dialog.current?.focus()
                                }}
                                aria-label={`Decrease quantity of ${p.name}`}
                              >
                                −
                              </button>
                              <span className="tabular w-7 text-center text-[0.82rem] text-[#F3EFE6]">
                                {line.qty}
                              </span>
                              <button
                                type="button"
                                className="h-11 w-11 cursor-pointer text-sm leading-none text-[#A5A8B0] transition-colors hover:bg-[#1A1D24] hover:text-[#F3EFE6]"
                                onClick={() => cart.setQty(line.id, line.qty + 1)}
                                aria-label={`Increase quantity of ${p.name}`}
                              >
                                +
                              </button>
                            </div>
                            <button
                              type="button"
                              className="meta min-h-11 cursor-pointer text-[#A5A8B0] underline-offset-4 transition-colors hover:text-[#C9AD82] hover:underline"
                              onClick={() => {
                                cart.remove(line.id)
                                dialog.current?.focus()
                              }}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>

                <footer className="border-t border-[#2B303B] bg-[#0D0F14] px-6 py-5">
                  <dl className="space-y-2 text-[0.84rem]">
                    <div className="flex justify-between">
                      <dt className="text-[#A5A8B0]">Subtotal</dt>
                      <dd className="tabular text-[#F3EFE6]">{money(subtotal)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-[#A5A8B0]">Shipping</dt>
                      <dd className="tabular text-[#F3EFE6]">
                        {shipping === 0 ? 'Free' : money(shipping)}
                      </dd>
                    </div>
                    <div className="flex justify-between border-t border-[#2B303B] pt-2.5 text-[0.98rem]">
                      <dt className="text-[#F3EFE6]">Total</dt>
                      <dd className="tabular font-semibold text-[#C9AD82]">{money(total)}</dd>
                    </div>
                  </dl>
                  <button
                    type="button"
                    className="btn-primary mt-4 w-full"
                    onClick={cart.startCheckout}
                  >
                    Proceed to checkout
                  </button>
                  <p className="mt-3 text-center text-[0.72rem] leading-relaxed text-[#A5A8B0]">
                    {CHECKOUT_ENABLED
                      ? 'You pay on Stripe\'s secure page. We never see your card.'
                      : 'Store preview. No payment is taken and nothing ships.'}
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
