import { COUNTRIES, EMPTY_DELIVERY, deliveryErrors, totals, validLines } from '../src/lib/order.ts'
import type { Delivery } from '../src/lib/order.ts'
import { productBySlug } from '../src/lib/products.ts'

declare const process: { env: Record<string, string | undefined> }

const MAX_BODY = 32_000
const MAX_LINES = 100 // Stripe's own limit per session

const fail = (status: number, error: string) => Response.json({ error }, { status })
const invalid = () => fail(400, 'Check your bag and delivery details, then try again.')

/** Creates a Stripe Checkout Session. Prices and shipping are always worked out here. */
export async function POST(request: Request): Promise<Response> {
  const secret = process.env.STRIPE_SECRET_KEY
  const site = URL.parse(process.env.SITE_URL ?? '')?.origin
  if (!secret || !site) return fail(503, 'Checkout is not available right now.')

  let body
  try {
    const text = await request.text()
    if (text.length > MAX_BODY) return fail(413, 'That order is too large.')
    body = JSON.parse(text)
  } catch {
    return invalid()
  }

  const raw = body?.lines
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_LINES) return invalid()
  const lines = validLines(raw)
  if (lines.length !== raw.length) return invalid()

  const sent = { ...body.delivery, email: body.email }
  const delivery = Object.fromEntries(
    Object.keys(EMPTY_DELIVERY).map((k) => [k, typeof sent[k] === 'string' ? sent[k].trim() : '']),
  ) as Delivery
  if (Object.keys(deliveryErrors(delivery)).length > 0) return invalid()

  const { shipping } = totals(lines, (slug) => productBySlug(slug).price)
  const form = new URLSearchParams({
    mode: 'payment',
    success_url: `${site}/?order=success`,
    cancel_url: `${site}/?order=cancelled`,
    customer_email: delivery.email,
    'shipping_options[0][shipping_rate_data][type]': 'fixed_amount',
    'shipping_options[0][shipping_rate_data][display_name]': shipping ? 'Shipping' : 'Free shipping',
    'shipping_options[0][shipping_rate_data][fixed_amount][amount]': String(shipping * 100),
    'shipping_options[0][shipping_rate_data][fixed_amount][currency]': 'usd',
    'payment_intent_data[shipping][name]': `${delivery.first} ${delivery.last}`,
    'payment_intent_data[shipping][address][line1]': delivery.address,
    'payment_intent_data[shipping][address][city]': delivery.city,
    'payment_intent_data[shipping][address][postal_code]': delivery.postcode,
    'payment_intent_data[shipping][address][country]': COUNTRIES[delivery.country],
  })
  if (delivery.region) form.set('payment_intent_data[shipping][address][state]', delivery.region)
  lines.forEach((line, i) => {
    const product = productBySlug(line.slug)
    const item = `line_items[${i}]`
    form.set(`${item}[quantity]`, String(line.qty))
    form.set(`${item}[price_data][currency]`, 'usd')
    form.set(`${item}[price_data][unit_amount]`, String(product.price * 100))
    form.set(`${item}[price_data][product_data][name]`, product.name)
    form.set(`${item}[price_data][product_data][description]`, `${line.colour}, size ${line.size}`)
  })

  try {
    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret}` },
      body: form,
      signal: AbortSignal.timeout(10_000),
    })
    const session = await res.json()
    if (!res.ok || typeof session.url !== 'string') {
      // the message can quote customer details, so only the codes are logged
      const { type, code, param } = session.error ?? {}
      if (param === 'customer_email') return fail(400, 'That email address was not accepted. Please check it.')
      throw new Error(`Stripe ${res.status} ${type} ${code} ${param}`)
    }
    return Response.json({ url: session.url })
  } catch (error) {
    console.error('checkout failed:', error instanceof Error ? error.message : 'unknown error')
    return fail(502, 'We could not start the payment. Please try again.')
  }
}
