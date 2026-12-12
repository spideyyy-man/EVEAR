import { createContext, useContext } from 'react'
import type { Product } from './products'

export type CartLine = {
  id: string
  slug: string
  colour: string
  size: string
  qty: number
}

export type CartState = {
  lines: CartLine[]
  open: boolean
  checkout: boolean
  order: { number: string; total: number } | null
}

export type CartApi = CartState & {
  add: (product: Product, colour: string, size: string, qty?: number) => void
  remove: (id: string) => void
  setQty: (id: string, qty: number) => void
  clear: () => void
  openCart: () => void
  closeCart: () => void
  startCheckout: () => void
  closeCheckout: () => void
  placeOrder: (total: number) => void
}

export const CartContext = createContext<CartApi | null>(null)

export function useCart(): CartApi {
  const cart = useContext(CartContext)
  if (!cart) throw new Error('useCart must be inside CartProvider')
  return cart
}

export const lineKey = (slug: string, colour: string, size: string) =>
  `${slug}__${colour.replace(/\s+/g, '-').toLowerCase()}__${size}`

export const FREE_SHIPPING_AT = 250
export const SHIPPING_FLAT = 18

export function totals(lines: CartLine[], priceOf: (slug: string) => number) {
  const subtotal = lines.reduce((sum, line) => sum + priceOf(line.slug) * line.qty, 0)
  const shipping = subtotal === 0 || subtotal >= FREE_SHIPPING_AT ? 0 : SHIPPING_FLAT
  return { subtotal, shipping, total: subtotal + shipping }
}
