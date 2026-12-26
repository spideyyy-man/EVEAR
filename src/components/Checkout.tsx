import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { PiecePhoto } from './store/PiecePhoto'
import { CHECKOUT_ENABLED, totals, useCart } from '../lib/cart-types'
import { COUNTRIES, EMPTY_DELIVERY, MAX_FIELD, deliveryErrors, needsRegion, type Delivery } from '../lib/order'
import { markPaying } from '../lib/cart'
import { money, productBySlug } from '../lib/products'
import { scrollToElementId, scrollToTarget } from '../lib/smoothScroll'
import { useDialog } from '../lib/useDialog'
import { still } from '../lib/still'

const EASE = [0.22, 1, 0.36, 1] as const

const priceOf = (slug: string) => productBySlug(slug).price

/** A problem the shopper can fix; its message is shown as it is. */
class OrderError extends Error {}

async function createPayment(body: object, signal: AbortSignal): Promise<string> {
  const res = await fetch('/api/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  if (res.status === 400 || res.status === 413) {
    const { error } = await res.json()
    throw new OrderError(String(error))
  }
  if (!res.ok) throw new Error(`Checkout failed with ${res.status}`)
  const { url } = await res.json()
  if (new URL(url).protocol !== 'https:') throw new Error('Checkout returned an unsafe url')
  return url
}

export function Checkout() {
  const cart = useCart()
  const [step, setStep] = useState(1)
  const [fields, setFields] = useState<Delivery>(EMPTY_DELIVERY)
  const [errors, setErrors] = useState<Partial<Record<keyof Delivery, string>>>({})
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState('')
  const request = useRef<AbortController | null>(null)

  const { subtotal, shipping, total } = useMemo(() => totals(cart.lines, priceOf), [cart.lines])

  const cancelRequest = () => {
    request.current?.abort()
    request.current = null
    setPending(false)
    setFailure('')
  }
  const close = () => {
    cancelRequest()
    setStep(1)
    cart.closeCheckout()
  }
  const dialog = useDialog(cart.checkout, close)

  useEffect(() => {
    // while it leaves, focus already belongs to the page again
    if (cart.checkout) dialog.current?.focus()
  }, [step, cart.done, cart.checkout, dialog])

  useEffect(() => {
    // the browser's Back button can restore this page frozen mid-redirect
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) cancelRequest()
    }
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [])

  const set = (key: keyof Delivery, value: string) => {
    setFields((f) => ({ ...f, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const pay = async () => {
    if (request.current) return
    const ctrl = new AbortController()
    request.current = ctrl
    setPending(true)
    setFailure('')
    const timer = window.setTimeout(() => ctrl.abort(), 15000)
    try {
      const { email, ...delivery } = fields
      const lines = cart.lines.map(({ slug, colour, size, qty }) => ({ slug, colour, size, qty }))
      const url = await createPayment({ lines, email, delivery }, ctrl.signal)
      // stays pending while the browser leaves
      if (request.current !== ctrl) return
      markPaying()
      window.location.assign(url)
    } catch (error) {
      if (request.current !== ctrl) return
      request.current = null
      setPending(false)
      setFailure(
        error instanceof OrderError
          ? error.message
          : 'We could not open the payment page. You have not been charged, and your bag and details are still here. Please try again.',
      )
    } finally {
      window.clearTimeout(timer)
    }
  }

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (step === 1) {
      const next = deliveryErrors(fields)
      setErrors(next)
      const first = (Object.keys(EMPTY_DELIVERY) as (keyof Delivery)[]).find((k) => next[k])
      if (first) document.getElementById(`checkout-${first}`)?.focus()
      else setStep(2)
    } else if (CHECKOUT_ENABLED) {
      void pay()
    } else {
      cart.finishPreview()
    }
  }

  const field = (name: keyof Delivery) => ({
    name,
    value: fields[name],
    error: errors[name],
    onChange: (v: string) => set(name, v),
  })

  const calm = still()
  const pieces = cart.lines.reduce((n, l) => n + l.qty, 0)

  return (
    <AnimatePresence>
      {cart.checkout && (
        <motion.div
          ref={dialog}
          tabIndex={-1}
          data-lenis-prevent
          role="dialog"
          aria-modal="true"
          aria-label={cart.done ? 'Checkout finished' : `Checkout, step ${step} of 2`}
          className="fixed inset-0 z-[60] flex items-start justify-center overflow-x-hidden overflow-y-auto outline-none sm:items-center sm:p-6"
          initial="away"
          animate="flat"
          exit="gone"
          variants={{ gone: { pointerEvents: 'none' } }}
        >
          <motion.div
            aria-hidden
            className="fixed inset-0 bg-[#07080B]/88"
            variants={{ away: { opacity: 0 }, flat: { opacity: 1 }, gone: { opacity: 0 } }}
            transition={{ duration: calm ? 0.12 : 0.4 }}
          />
          {/* the counter comes up, then the slip from the bag is laid on it */}
          <motion.div
            variants={{
              away: { opacity: 0, y: calm ? 0 : 48 },
              flat: { opacity: 1, y: 0, transition: { duration: calm ? 0.12 : 0.55, ease: EASE } },
              gone: {
                opacity: 0,
                y: calm ? 0 : 32,
                transition: { duration: calm ? 0.12 : 0.3, delay: calm ? 0 : 0.08, ease: [0.4, 0, 1, 1] },
              },
            }}
            className="relative my-auto min-h-svh w-full max-w-[1000px] bg-[#111318] text-[#F3EFE6] sm:min-h-0"
          >
            {cart.done ? (
              <div className="flex flex-col items-center px-6 py-16 text-center sm:px-16">
                <span className="meta text-[#C9AD82]">
                  {cart.done === 'paid' ? 'Thank you' : 'Preview finished'}
                </span>
                <h2 className="display mt-4 text-[clamp(2rem,4vw,3rem)] text-[#F3EFE6]">
                  {cart.done === 'paid' ? 'Your thread begins here.' : 'This is where payment opens.'}
                </h2>
                <p className="mt-5 max-w-[44ch] text-sm leading-relaxed text-[#A5A8B0]">
                  {cart.done === 'paid'
                    ? "You finished checkout on Stripe's secure page. We make each piece to order, then send it to the address you gave."
                    : 'No order was placed, no payment was taken and nothing will ship. Your bag is still here.'}
                </p>
                <div className="mt-8 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      close()
                      // Lenis ignores scrollTo until the dialog has released its lock
                      requestAnimationFrame(() => scrollToElementId('shop'))
                    }}
                  >
                    Back to the collection
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => {
                      close()
                      requestAnimationFrame(() => scrollToTarget(0))
                    }}
                  >
                    Restart the story
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_380px]">
                <form className="order-2 px-5 py-7 sm:px-9 md:order-1" noValidate onSubmit={submit}>
                  <div className="flex items-center justify-between">
                    <span className="meta text-[#C9AD82]">Step {step} of 2</span>
                    <button
                      type="button"
                      className="meta min-h-11 cursor-pointer border border-[#2B303B] bg-[#090A0D] px-3 py-1.5 text-[#A5A8B0] transition-colors hover:border-[#C9AD82] hover:text-[#F3EFE6]"
                      onClick={close}
                    >
                      Close
                    </button>
                  </div>

                  <div className="mt-6 flex gap-2" aria-hidden>
                    {[1, 2].map((s) => (
                      <span
                        key={s}
                        className={`h-px flex-1 ${s <= step ? 'bg-[#C9AD82]' : 'bg-[#2B303B]'}`}
                      />
                    ))}
                  </div>

                  {step === 1 && (
                    <div className="mt-7">
                      <h2 className="font-display text-2xl tracking-tight text-[#F3EFE6]">
                        Delivery
                      </h2>
                      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <Field
                          {...field('email')}
                          label="Email"
                          type="email"
                          autoComplete="email"
                          placeholder="you@domain.com"
                          full
                        />
                        <Field {...field('first')} label="First name" autoComplete="given-name" />
                        <Field {...field('last')} label="Last name" autoComplete="family-name" />
                        <Field
                          {...field('address')}
                          label="Address"
                          autoComplete="street-address"
                          full
                        />
                        <Field {...field('city')} label="City" autoComplete="address-level2" />
                        <Field
                          {...field('region')}
                          label={needsRegion(fields.country) ? 'State or region' : 'State or region (optional)'}
                          autoComplete="address-level1"
                        />
                        <Field {...field('postcode')} label="Postal code" autoComplete="postal-code" />
                        <label className="flex flex-col gap-1.5">
                          <span className="meta text-[#A5A8B0]">Country</span>
                          <select
                            name="country"
                            autoComplete="country-name"
                            value={fields.country}
                            onChange={(e) => set('country', e.target.value)}
                            className="h-11 border border-[#747984] bg-[#090A0D] px-3 text-base text-[#F3EFE6] outline-offset-2 outline-[#F3EFE6] focus-visible:outline-2 transition-colors focus:border-[#C9AD82] sm:text-sm"
                          >
                            {Object.keys(COUNTRIES).map((c) => (
                              <option key={c} className="bg-[#111318] text-[#F3EFE6]">
                                {c}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    </div>
                  )}

                  {step === 2 && (
                    <div className="mt-7">
                      <h2 className="font-display text-2xl tracking-tight text-[#F3EFE6]">
                        Review
                      </h2>
                      <ul className="mt-4 divide-y divide-[#2B303B] border-y border-[#2B303B]">
                        {cart.lines.map((l) => {
                          const p = productBySlug(l.slug)
                          return (
                            <li
                              key={l.id}
                              className="flex items-baseline justify-between gap-4 py-3 text-sm"
                            >
                              <span className="text-[#F3EFE6]">
                                {p.name}
                                <span className="text-[#A5A8B0]">
                                  {' '}
                                  · {l.colour} · {l.size} · ×{l.qty}
                                </span>
                              </span>
                              <span className="tabular text-[#F3EFE6]">
                                {money(p.price * l.qty)}
                              </span>
                            </li>
                          )
                        })}
                      </ul>
                      <div className="mt-5 grid gap-2 text-sm text-[#F3EFE6]">
                        <p className="meta text-[#C9AD82]">Ship to</p>
                        <p>
                          {fields.first} {fields.last}, {fields.address}, {fields.city}{' '}
                          {fields.region} {fields.postcode}, {fields.country}
                        </p>
                        <p className="text-[#A5A8B0]">{fields.email}</p>
                      </div>
                      <p className="mt-5 border-l border-[#C9AD82] pl-4 text-sm leading-relaxed text-[#A5A8B0]">
                        {CHECKOUT_ENABLED
                          ? "Next you pay on Stripe's secure page. We never see your card details."
                          : 'This store is a preview. No payment is taken, nothing ships and your details are not sent anywhere.'}
                      </p>
                    </div>
                  )}

                  <p role="alert" className="mt-5 text-sm leading-relaxed text-[#C9AD82] empty:hidden">
                    {failure}
                  </p>

                  <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      type="button"
                      className="btn-ghost w-full sm:w-auto"
                      onClick={() => {
                        if (step === 1) {
                          close()
                          cart.openCart()
                        } else {
                          cancelRequest()
                          setStep(1)
                        }
                      }}
                    >
                      {step === 1 ? 'Back to bag' : 'Back'}
                    </button>
                    <button
                      type="submit"
                      aria-disabled={pending}
                      className="btn-primary w-full aria-disabled:cursor-wait aria-disabled:opacity-60 sm:w-auto"
                    >
                      {step === 1
                        ? 'Continue to review'
                        : !CHECKOUT_ENABLED
                          ? 'Finish preview'
                          : pending
                            ? 'Opening payment page'
                            : `Continue to payment · ${money(total)}`}
                    </button>
                  </div>
                  <p role="status" className="sr-only">
                    {pending ? 'Opening the payment page' : ''}
                  </p>
                </form>

                <aside className="order-1 px-4 pt-5 md:order-2 md:py-7 md:pr-7 md:pl-0" aria-label="Order">
                  <motion.div
                    variants={{
                      // it arrives at the angle at which the bag tore it off
                      away: calm ? {} : { opacity: 0, x: '16vw', y: -30, rotate: -8, scale: 1.12 },
                      flat: {
                        opacity: 1,
                        x: 0,
                        y: 0,
                        rotate: 0,
                        scale: 1,
                        transition: { type: 'spring', visualDuration: 0.6, bounce: 0, delay: 0.1, opacity: { duration: 0.15, delay: 0.1 } },
                      },
                      gone: calm
                        ? {}
                        : { x: '10vw', y: -40, rotate: -5, scale: 1.08, transition: { duration: 0.34, ease: [0.5, 0, 0.9, 0.5] } },
                    }}
                    className="[filter:drop-shadow(0_12px_16px_rgba(0,0,0,0.45))]"
                  >
                    <div className="torn bg-[#F3EFE6] px-5 pt-7 pb-6 font-mono text-[0.78rem] text-[#111318] md:pt-9 md:pb-8">
                      <p className="hidden text-center font-sans text-[15px] font-semibold tracking-[0.28em] md:block">EVER</p>
                      <ul className="hidden space-y-4 md:mt-7 md:block">
                        {cart.lines.map((l) => {
                          const p = productBySlug(l.slug)
                          const c = Math.max(0, p.colours.findIndex((x) => x.name === l.colour))
                          return (
                            <li key={l.id} className="flex items-center gap-3">
                              <span className="relative h-[60px] w-12 shrink-0" aria-hidden>
                                <PiecePhoto product={p} colour={c} eager />
                              </span>
                              <span className="min-w-0 flex-1 leading-snug">
                                {p.name}
                                <span className="block text-[#5C564A]">
                                  {l.colour}, {l.size}, ×{l.qty}
                                </span>
                              </span>
                              <span className="tabular">{money(p.price * l.qty)}</span>
                            </li>
                          )
                        })}
                      </ul>
                      <dl className="space-y-1.5 md:mt-6 md:border-t md:border-dashed md:border-[#111318]/40 md:pt-4">
                        <div className="flex justify-between">
                          <dt>
                            {pieces} piece{pieces === 1 ? '' : 's'}
                          </dt>
                          <dd className="tabular">{money(subtotal)}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt>Shipping</dt>
                          <dd className="tabular">{shipping === 0 ? 'Free' : money(shipping)}</dd>
                        </div>
                        <div className="flex items-baseline justify-between border-t border-dashed border-[#111318]/40 pt-2.5 text-[1.05rem] font-medium">
                          <dt>Total</dt>
                          <dd className="tabular">{money(total)}</dd>
                        </div>
                      </dl>
                      <p className="mt-5 hidden leading-relaxed text-[#5C564A] md:block">
                        Made to order in Portugal. 30 days to return.
                        {!CHECKOUT_ENABLED && ' Store preview: no payment is taken.'}
                      </p>
                    </div>
                  </motion.div>
                </aside>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Field({
  name,
  label,
  value,
  onChange,
  error,
  full,
  type = 'text',
  autoComplete,
  placeholder,
}: {
  name: keyof Delivery
  label: string
  value: string
  onChange: (v: string) => void
  error?: string
  full?: boolean
  type?: string
  autoComplete?: string
  placeholder?: string
}) {
  const id = `checkout-${name}`
  return (
    <div className={`flex flex-col gap-1.5 ${full ? 'sm:col-span-2' : ''}`}>
      <label className="meta text-[#A5A8B0]" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={MAX_FIELD}
        autoComplete={autoComplete}
        placeholder={placeholder}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-err` : undefined}
        className="h-11 border border-[#747984] bg-[#090A0D] px-3 text-base text-[#F3EFE6] outline-offset-2 outline-[#F3EFE6] focus-visible:outline-2 transition-colors placeholder:text-[#747984] focus:border-[#C9AD82] sm:text-sm"
        style={{ borderColor: error ? '#C9AD82' : undefined }}
      />
      {error && (
        <span id={`${id}-err`} className="text-[0.76rem] text-[#C9AD82]">
          {error}
        </span>
      )}
    </div>
  )
}
