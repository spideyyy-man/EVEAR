// Pure order rules shared by the browser and api/checkout.ts: no React or DOM imports here.
import { PRODUCTS } from './products.ts'

export type CartLine = {
  id: string
  slug: string
  colour: string
  size: string
  qty: number
}

export const MAX_QTY = 9
export const FREE_SHIPPING_AT = 250
export const SHIPPING_FLAT = 18

export const lineKey = (slug: string, colour: string, size: string) =>
  `${slug}__${colour.replace(/\s+/g, '-').toLowerCase()}__${size}`

export function totals(
  lines: Pick<CartLine, 'slug' | 'qty'>[],
  priceOf: (slug: string) => number,
) {
  const subtotal = lines.reduce((sum, line) => sum + priceOf(line.slug) * line.qty, 0)
  const shipping = subtotal === 0 || subtotal >= FREE_SHIPPING_AT ? 0 : SHIPPING_FLAT
  return { subtotal, shipping, total: subtotal + shipping }
}

/** Keeps only lines that name a real product, colour, size and quantity, once each. */
export function validLines(raw: unknown): CartLine[] {
  if (!Array.isArray(raw)) return []
  const byId = new Map<string, CartLine>()
  for (const line of raw) {
    const { slug, colour, size, qty } = (line ?? {}) as Partial<CartLine>
    const product = PRODUCTS.find((p) => p.slug === slug)
    if (!product || !Number.isInteger(qty) || qty! < 1 || qty! > MAX_QTY) continue
    if (!product.colours.some((c) => c.name === colour) || !product.sizes.includes(size!)) continue
    const id = lineKey(slug!, colour!, size!)
    if (!byId.has(id)) byId.set(id, { id, slug: slug!, colour: colour!, size: size!, qty: qty! })
  }
  return [...byId.values()]
}

export const COUNTRIES: Record<string, string> = {
  'United Kingdom': 'GB',
  'United States': 'US',
  Germany: 'DE',
  France: 'FR',
  India: 'IN',
  Japan: 'JP',
  Australia: 'AU',
}

export const EMPTY_DELIVERY = {
  email: '',
  first: '',
  last: '',
  address: '',
  city: '',
  region: '',
  postcode: '',
  country: 'United Kingdom',
}
export type Delivery = typeof EMPTY_DELIVERY

export const MAX_FIELD = 200

export const needsRegion = (country: string) =>
  ['United States', 'Australia', 'India'].includes(country)

export function deliveryErrors(d: Delivery): Partial<Record<keyof Delivery, string>> {
  const errors: Partial<Record<keyof Delivery, string>> = {}
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email.trim())) errors.email = 'Enter a valid email.'
  if (!d.first.trim()) errors.first = 'Enter a first name.'
  if (!d.last.trim()) errors.last = 'Enter a last name.'
  if (d.address.trim().length < 4) errors.address = 'Enter a street address.'
  if (d.city.trim().length < 2) errors.city = 'Enter a city.'
  if (needsRegion(d.country) && !d.region.trim()) errors.region = 'Enter a state or region.'
  if (d.postcode.trim().length < 3) errors.postcode = 'Enter a postal code.'
  if (!Object.hasOwn(COUNTRIES, d.country)) errors.country = 'Choose a country.'
  for (const key of Object.keys(EMPTY_DELIVERY) as (keyof Delivery)[]) {
    if (d[key].length > MAX_FIELD) errors[key] = `Use ${MAX_FIELD} characters or fewer.`
  }
  return errors
}
