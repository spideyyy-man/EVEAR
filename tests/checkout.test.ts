import assert from 'node:assert/strict'
import { afterEach, beforeEach, mock, test } from 'node:test'
import { POST } from '../api/checkout.ts'
import { PRODUCTS } from '../src/lib/products.ts'

const line = { slug: 'the-quiet-one', colour: 'Raw Ivory', size: 'M', qty: 1 }
const order = {
  lines: [line],
  email: 'ada@example.com',
  delivery: {
    first: 'Ada', last: 'L', address: '1 Main Street', city: 'London', region: '',
    postcode: 'N1 1AA', country: 'United Kingdom',
  },
}
const post = (body: unknown) =>
  POST(
    new Request('https://attacker.example/api/checkout', {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  )
const stripe = (reply: () => Response) =>
  mock.method(globalThis, 'fetch', async (_url: string, _init: RequestInit) => reply())

beforeEach(() => {
  process.env.STRIPE_SECRET_KEY = 'sk_test_placeholder'
  process.env.SITE_URL = 'https://ever.example'
  mock.method(console, 'error', () => {})
})
afterEach(() => mock.restoreAll())

test('charges catalogue prices and ignores what the client claims', async () => {
  const calls = stripe(() => Response.json({ url: 'https://checkout.stripe.com/c/1' }))
  const res = await post({ ...order, total: 1, lines: [{ ...line, price: 1, unit_amount: 1 }] })
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { url: 'https://checkout.stripe.com/c/1' })
  const form = calls.mock.calls[0].arguments[1]!.body as unknown as URLSearchParams
  assert.equal(form.get('line_items[0][price_data][unit_amount]'), '14800')
  assert.equal(form.get('shipping_options[0][shipping_rate_data][fixed_amount][amount]'), '1800')
  assert.equal(form.get('payment_intent_data[shipping][address][country]'), 'GB')
  assert.equal(form.get('success_url'), 'https://ever.example/?order=success')
})

test('ships free from 250', async () => {
  const calls = stripe(() => Response.json({ url: 'https://checkout.stripe.com/c/1' }))
  await post({ ...order, lines: [{ ...line, qty: 2 }] })
  const form = calls.mock.calls[0].arguments[1]!.body as unknown as URLSearchParams
  assert.equal(form.get('shipping_options[0][shipping_rate_data][fixed_amount][amount]'), '0')
})

const everyVariant = PRODUCTS.flatMap((p) =>
  p.colours.flatMap((c) => p.sizes.map((size) => ({ slug: p.slug, colour: c.name, size, qty: 1 }))),
)

test('rejects bad orders before calling Stripe', async () => {
  const calls = stripe(() => Response.json({}))
  assert.ok(everyVariant.length > 100)
  const bad: unknown[] = [
    '{', 'null', { ...order, lines: [] }, { ...order, lines: everyVariant.slice(0, 101) },
    { ...order, email: 'x' }, { ...order, delivery: null },
    { ...order, delivery: { ...order.delivery, country: 'toString' } },
    { ...order, lines: [line, { ...line, size: 'Q' }] },
    ...[0, -1, 1.5, 10, '1'].map((qty) => ({ ...order, lines: [{ ...line, qty }] })),
  ]
  for (const body of bad) assert.equal((await post(body)).status, 400, JSON.stringify(body))
  assert.equal((await post('x'.repeat(40_000))).status, 413)
  assert.equal(calls.mock.callCount(), 0)
})

test('returns 503 until both settings exist', async () => {
  for (const key of ['STRIPE_SECRET_KEY', 'SITE_URL']) {
    const saved = process.env[key]
    delete process.env[key]
    assert.equal((await post(order)).status, 503)
    process.env[key] = saved
  }
})

test('hides Stripe and network errors from the client', async () => {
  const failures = [
    () => Response.json({ error: { message: 'No such key sk_test_x' } }, { status: 401 }),
    () => { throw new Error('ECONNRESET sk_test_x') },
  ]
  for (const failure of failures) {
    stripe(failure)
    const res = await post(order)
    assert.equal(res.status, 502)
    assert.deepEqual(await res.json(), { error: 'We could not start the payment. Please try again.' })
    mock.restoreAll()
  }
})

test('tells the shopper when Stripe rejects the email', async () => {
  stripe(() => Response.json({ error: { param: 'customer_email' } }, { status: 400 }))
  const res = await post(order)
  assert.equal(res.status, 400)
  assert.match((await res.json()).error, /email/)
})
