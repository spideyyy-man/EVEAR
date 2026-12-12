import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { CartContext, lineKey, type CartLine, type CartState } from './cart-types'
import { PRODUCTS, productBySlug, type Product } from './products'
import { startScroll, stopScroll } from './smoothScroll'

const KEY = 'evear.cart.v1'

function readStored(): CartState {
  const empty: CartState = { lines: [], open: false, checkout: false, order: null }
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return empty
    const parsed = JSON.parse(raw) as { lines?: CartLine[] }
    const lines = (parsed.lines ?? []).filter((l) => PRODUCTS.some((p) => p.slug === l.slug))
    return { ...empty, lines }
  } catch {
    return empty
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CartState>(readStored)

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify({ lines: state.lines }))
  }, [state.lines])

  useEffect(() => {
    const locked = state.open || state.checkout
    document.body.style.overflow = locked ? 'hidden' : ''
    if (locked) stopScroll()
    else startScroll()
    return () => {
      document.body.style.overflow = ''
      startScroll()
    }
  }, [state.open, state.checkout])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setState((s) => ({ ...s, open: false, checkout: false }))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const add = useCallback((product: Product, colour: string, size: string, qty = 1) => {
    const id = lineKey(product.slug, colour, size)
    setState((s) => {
      const existing = s.lines.find((l) => l.id === id)
      const lines = existing
        ? s.lines.map((l) => (l.id === id ? { ...l, qty: Math.min(9, l.qty + qty) } : l))
        : [...s.lines, { id, slug: product.slug, colour, size, qty }]
      return { ...s, lines, open: true, checkout: false }
    })
  }, [])

  const remove = useCallback((id: string) => {
    setState((s) => ({ ...s, lines: s.lines.filter((l) => l.id !== id) }))
  }, [])

  const setQty = useCallback((id: string, qty: number) => {
    setState((s) => ({
      ...s,
      lines:
        qty <= 0
          ? s.lines.filter((l) => l.id !== id)
          : s.lines.map((l) => (l.id === id ? { ...l, qty: Math.min(9, qty) } : l)),
    }))
  }, [])

  const api = useMemo(
    () => ({
      ...state,
      add,
      remove,
      setQty,
      openCart: () => setState((s) => ({ ...s, open: true, checkout: false })),
      closeCart: () => setState((s) => ({ ...s, open: false })),
      startCheckout: () => setState((s) => ({ ...s, open: false, checkout: true, order: null })),
      closeCheckout: () => setState((s) => ({ ...s, checkout: false })),
      clear: () => setState((s) => ({ ...s, lines: [] })),
      placeOrder: (total: number) =>
        setState((s) => ({
          ...s,
          lines: [],
          order: { number: `EV-${Math.floor(100000 + Math.random() * 899999)}`, total },
        })),
    }),
    [state, add, remove, setQty],
  )

  return <CartContext.Provider value={api}>{children}</CartContext.Provider>
}

export { productBySlug }
