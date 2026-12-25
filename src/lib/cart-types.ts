import { createContext, useContext } from 'react'
import type { CartLine } from './order'
import type { Product } from './products'

export { FREE_SHIPPING_AT, MAX_QTY, lineKey, totals, type CartLine } from './order'

/** Off by default: without it checkout is a preview that takes no payment. */
export const CHECKOUT_ENABLED = import.meta.env.VITE_CHECKOUT_ENABLED === 'true'

export type CartState = {
  lines: CartLine[]
  open: boolean
  checkout: boolean
  /** Which confirmation checkout shows: 'paid' only on return from the payment page. */
  done: 'preview' | 'paid' | null
}

export type CartApi = CartState & {
  add: (product: Product, colour: string, size: string, qty?: number, openDrawer?: boolean) => void
  remove: (id: string) => void
  setQty: (id: string, qty: number) => void
  openCart: () => void
  closeCart: () => void
  startCheckout: () => void
  closeCheckout: () => void
  finishPreview: () => void
}

export const CartContext = createContext<CartApi | null>(null)

export function useCart(): CartApi {
  const cart = useContext(CartContext)
  if (!cart) throw new Error('useCart must be inside CartProvider')
  return cart
}
