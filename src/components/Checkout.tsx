import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useCart } from '../lib/cart-types'
import { totals } from '../lib/cart-types'
import { money, productBySlug } from '../lib/products'
import { scrollToElementId, scrollToTarget } from '../lib/smoothScroll'

type Fields = {
  email: string
  first: string
  last: string
  address: string
  city: string
  postcode: string
  country: string
  card: string
  expiry: string
  cvc: string
  holder: string
}

const COUNTRIES = ['United Kingdom', 'United States', 'Germany', 'France', 'India', 'Japan', 'Australia']

const empty: Fields = {
  email: '',
  first: '',
  last: '',
  address: '',
  city: '',
  postcode: '',
  country: 'United Kingdom',
  card: '',
  expiry: '',
  cvc: '',
  holder: '',
}

export function Checkout() {
  const cart = useCart()
  const [step, setStep] = useState(1)
  const [fields, setFields] = useState<Fields>(empty)
  const [errors, setErrors] = useState<Partial<Record<keyof Fields, string>>>({})

  const priceOf = (slug: string) => productBySlug(slug).price
  const { subtotal, shipping, total } = useMemo(() => totals(cart.lines, priceOf), [cart.lines])

  if (!cart.checkout) return null

  const set = (key: keyof Fields, value: string) => {
    setFields((f) => ({ ...f, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const validate = (which: number) => {
    const next: Partial<Record<keyof Fields, string>> = {}
    if (which === 1) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(fields.email)) next.email = 'Enter a valid email.'
      if (fields.first.trim().length < 2) next.first = 'Required.'
      if (fields.last.trim().length < 2) next.last = 'Required.'
      if (fields.address.trim().length < 4) next.address = 'Enter a street address.'
      if (fields.city.trim().length < 2) next.city = 'Required.'
      if (fields.postcode.trim().length < 3) next.postcode = 'Enter a postal code.'
    }
    if (which === 2) {
      const digits = fields.card.replace(/\s/g, '')
      if (digits.length !== 16) next.card = 'Use 16 digits.'
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(fields.expiry)) next.expiry = 'MM/YY.'
      if (!/^\d{3,4}$/.test(fields.cvc)) next.cvc = '3 or 4 digits.'
      if (fields.holder.trim().length < 3) next.holder = 'Name on card.'
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const order = cart.order

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-ink/70 p-4 backdrop-blur-sm sm:items-center">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="my-auto w-full max-w-[880px] bg-ivory text-ink"
          role="dialog"
          aria-modal="true"
          aria-label="Checkout"
        >
          {order ? (
            <div className="flex flex-col items-center px-6 py-16 text-center sm:px-16">
              <span className="label text-champagne-deep">Order confirmed</span>
              <h2 className="display mt-4 text-[clamp(2rem,4vw,3rem)]">Your thread is on its way.</h2>
              <p className="mt-4 max-w-[42ch] text-sm text-ink/72">
                Order {order.number} for {money(order.total)} is recorded. This is a demonstration store,
                so no payment was processed and nothing will ship.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <button
                  className="btn-primary"
                  onClick={() => {
                    cart.closeCheckout()
                    scrollToElementId('shop')
                  }}
                >
                  Back to the collection
                </button>
                <button className="btn-ghost" onClick={() => {
                  scrollToTarget(0)
                  cart.closeCheckout()
                }}>
                  Restart the story
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-[1fr_320px]">
              <div className="px-6 py-7 sm:px-9">
                <div className="flex items-center justify-between">
                  <span className="label text-ink/58">Checkout · Step {step} of 3</span>
                  <button className="label border border-ink/15 px-3 py-1.5 hover:border-ink" onClick={cart.closeCheckout}>
                    Close
                  </button>
                </div>

                <div className="mt-6 flex gap-2" aria-hidden>
                  {[1, 2, 3].map((s) => (
                    <span key={s} className={`h-px flex-1 ${s <= step ? 'bg-ink' : 'bg-ink/15'}`} />
                  ))}
                </div>

                {step === 1 && (
                  <div className="mt-7">
                    <h2 className="font-display text-2xl tracking-tight">Delivery</h2>
                    <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Field label="Email" value={fields.email} error={errors.email} onChange={(v) => set('email', v)} type="email" autoComplete="email" full />
                      <Field label="First name" value={fields.first} error={errors.first} onChange={(v) => set('first', v)} autoComplete="given-name" />
                      <Field label="Last name" value={fields.last} error={errors.last} onChange={(v) => set('last', v)} autoComplete="family-name" />
                      <Field label="Address" value={fields.address} error={errors.address} onChange={(v) => set('address', v)} autoComplete="street-address" full />
                      <Field label="City" value={fields.city} error={errors.city} onChange={(v) => set('city', v)} autoComplete="address-level2" />
                      <Field label="Postal code" value={fields.postcode} error={errors.postcode} onChange={(v) => set('postcode', v)} autoComplete="postal-code" />
                      <label className="flex flex-col gap-1.5 sm:col-span-2">
                                                  <span className="label text-ink/68">Country</span>
                        <select
                          value={fields.country}
                          onChange={(e) => set('country', e.target.value)}
                          className="h-11 border border-ink/20 bg-transparent px-3 text-sm outline-none focus:border-ink"
                        >
                          {COUNTRIES.map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div className="mt-7">
                    <h2 className="font-display text-2xl tracking-tight">Payment</h2>
                    <p className="mt-2 text-[0.86rem] leading-relaxed text-ink/70">
                      Demonstration only. Use any 16 digits, a future MM/YY and a 3-digit code.
                    </p>
                    <div className="mt-5 grid grid-cols-2 gap-4">
                      <Field
                        label="Card number"
                        value={fields.card}
                        error={errors.card}
                        onChange={(v) =>
                          set(
                            'card',
                            v
                              .replace(/\D/g, '')
                              .slice(0, 16)
                              .replace(/(.{4})/g, '$1 ')
                              .trim(),
                          )
                        }
                        inputMode="numeric"
                        full
                        placeholder="0000 0000 0000 0000"
                      />
                      <Field
                        label="Expiry"
                        value={fields.expiry}
                        error={errors.expiry}
                        onChange={(v) => {
                          const d = v.replace(/\D/g, '').slice(0, 4)
                          set('expiry', d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d)
                        }}
                        placeholder="MM/YY"
                        inputMode="numeric"
                      />
                      <Field
                        label="Security code"
                        value={fields.cvc}
                        error={errors.cvc}
                        onChange={(v) => set('cvc', v.replace(/\D/g, '').slice(0, 4))}
                        placeholder="123"
                        inputMode="numeric"
                      />
                      <Field label="Name on card" value={fields.holder} error={errors.holder} onChange={(v) => set('holder', v)} full autoComplete="cc-name" />
                    </div>
                  </div>
                )}

                {step === 3 && (
                  <div className="mt-7">
                    <h2 className="font-display text-2xl tracking-tight">Review</h2>
                    <ul className="mt-4 divide-y divide-ink/10 border-y border-ink/10">
                      {cart.lines.map((l) => {
                        const p = productBySlug(l.slug)
                        return (
                          <li key={l.id} className="flex items-baseline justify-between gap-4 py-3 text-sm">
                            <span>
                              {p.name}
                              <span className="text-ink/62"> · {l.colour} · {l.size} · ×{l.qty}</span>
                            </span>
                            <span className="tabular">{money(p.price * l.qty)}</span>
                          </li>
                        )
                      })}
                    </ul>
                    <div className="mt-5 grid gap-2 text-sm">
                      <p className="label text-ink/58">Ship to</p>
                      <p>
                        {fields.first} {fields.last}, {fields.address}, {fields.city} {fields.postcode},{' '}
                        {fields.country}
                      </p>
                      <p className="text-ink/70">{fields.email}</p>
                      <p className="mt-2 text-ink/70">Card ending {fields.card.slice(-4) || '••••'}</p>
                    </div>
                  </div>
                )}

                <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    className="btn-ghost w-full sm:w-auto"
                    onClick={() => (step === 1 ? cart.closeCheckout() : setStep(step - 1))}
                  >
                    {step === 1 ? 'Back to cart' : 'Back'}
                  </button>
                  {step < 3 ? (
                    <button
                      className="btn-primary w-full sm:w-auto"
                      onClick={() => {
                        if (validate(step)) setStep(step + 1)
                      }}
                    >
                      Continue
                    </button>
                  ) : (
                    <button className="btn-primary w-full sm:w-auto" onClick={() => cart.placeOrder(total)}>
                      Place order · {money(total)}
                    </button>
                  )}
                </div>
              </div>

              <aside className="border-t border-ink/10 bg-ivory-deep/60 px-6 py-7 md:border-l md:border-t-0">
                <p className="label text-ink/58">Order summary</p>
                <ul className="mt-4 space-y-3">
                  {cart.lines.map((l) => {
                    const p = productBySlug(l.slug)
                    return (
                      <li key={l.id} className="flex items-center gap-3">
                        <span
                          className="h-10 w-8 shrink-0"
                          style={{ background: p.colours[0].hex }}
                          aria-hidden
                        />
                        <span className="flex-1 text-[0.86rem] leading-tight">
                          {p.name}
                          <span className="block text-ink/62">{l.colour} · {l.size} · ×{l.qty}</span>
                        </span>
                        <span className="tabular text-[0.84rem]">{money(p.price * l.qty)}</span>
                      </li>
                    )
                  })}
                </ul>
                <dl className="mt-5 space-y-2 border-t border-ink/10 pt-4 text-[0.86rem]">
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
                <p className="mt-6 text-[0.76rem] leading-relaxed text-ink/62">
                  Made to order in Portugal. Returns within 30 days. Demo store: no payment is taken.
                </p>
              </aside>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  )
}

function Field({
  label,
  value,
  onChange,
  error,
  full,
  type = 'text',
  autoComplete,
  placeholder,
  inputMode,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  error?: string
  full?: boolean
  type?: string
  autoComplete?: string
  placeholder?: string
  inputMode?: 'numeric' | 'text' | 'email'
}) {
  const id = `f-${label.toLowerCase().replace(/\s+/g, '-')}`
  return (
    <label className={`flex flex-col gap-1.5 ${full ? 'sm:col-span-2' : ''}`} htmlFor={id}>
      <span className="label text-ink/68">{label}</span>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
        inputMode={inputMode}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-err` : undefined}
        className="h-11 border bg-transparent px-3 text-sm outline-none transition-colors placeholder:text-ink/25 focus:border-ink"
        style={{ borderColor: error ? '#9b8061' : 'rgba(41,37,31,0.2)' }}
      />
      {error && (
        <span id={`${id}-err`} className="text-[0.72rem]" style={{ color: '#9b8061' }}>
          {error}
        </span>
      )}
    </label>
  )
}
