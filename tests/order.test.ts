import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EMPTY_DELIVERY, deliveryErrors, totals, validLines } from '../src/lib/order.ts'

const line = { slug: 'the-quiet-one', colour: 'Raw Ivory', size: 'M', qty: 2 }

test('shipping is flat below 250, free from 250, and zero for an empty bag', () => {
  const at = (price: number) => totals([{ slug: 'x', qty: 1 }], () => price)
  assert.deepEqual(at(249), { subtotal: 249, shipping: 18, total: 267 })
  assert.deepEqual(at(250), { subtotal: 250, shipping: 0, total: 250 })
  assert.deepEqual(totals([], () => 1), { subtotal: 0, shipping: 0, total: 0 })
})

test('stored lines survive only when every part is real', () => {
  const [kept] = validLines([{ ...line, id: 'forged' }])
  assert.deepEqual(kept, { ...line, id: 'the-quiet-one__raw-ivory__M' })
  const bad = [
    null,
    'x',
    { ...line, slug: 'nope' },
    { ...line, colour: 'Chalk' },
    { ...line, size: 'XXXL' },
    ...[0, -1, 1.5, 10, '2', NaN, undefined].map((qty) => ({ ...line, qty })),
  ]
  assert.deepEqual(validLines(bad), [])
  assert.equal(validLines([line, line]).length, 1)
  for (const raw of [undefined, null, {}, 'x']) assert.deepEqual(validLines(raw), [])
})

test('a region is asked for only where post needs one', () => {
  const at = (country: string) => 'region' in deliveryErrors({ ...EMPTY_DELIVERY, country })
  assert.equal(at('United States'), true)
  assert.equal(at('France'), false)
})

test('delivery rules name the fields that need work', () => {
  assert.deepEqual(Object.keys(deliveryErrors(EMPTY_DELIVERY)), [
    'email', 'first', 'last', 'address', 'city', 'postcode',
  ])
})
