import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { CartContext, MAX_QTY, lineKey, type CartState } from './cart-types'
import { validLines } from './order'
import type { Product } from './products'

const KEY = 'evear.cart.v1'
/** set just before leaving for the payment page, so a shared link cannot empty a bag */
const PAYING = 'ever.paying'

export const markPaying = () => {
  try {
    sessionStorage.setItem(PAYING, '1')
  } catch {
    // without it the return page keeps the bag, which is the safe side
  }
}

const parseLines = (raw: string | null) => validLines(JSON.parse(raw ?? '{}')?.lines)

function readStored(): CartState {
  let lines: CartState['lines'] = []
  let paying = false
  try {
    lines = parseLines(localStorage.getItem(KEY))
    paying = sessionStorage.getItem(PAYING) !== null
  } catch {
    // unreadable storage starts an empty bag
  }
  // shortcut: the return url is not proof of payment, add a Stripe webhook before automating fulfilment
  const result = new URLSearchParams(window.location.search).get('order')
  if (result === 'success' && paying) return { lines: [], open: false, checkout: true, done: 'paid' }
  return { lines, open: result === 'cancelled', checkout: false, done: null }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CartState>(readStored)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ lines: state.lines }))
    } catch {
      // storage is blocked or full: the bag still works for this visit
    }
  }, [state.lines])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY) return
      try {
        const lines = parseLines(e.newValue)
        setState((s) => (JSON.stringify(s.lines) === JSON.stringify(lines) ? s : { ...s, lines }))
      } catch {
        // another tab wrote something unreadable: keep this bag
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    try {
      sessionStorage.removeItem(PAYING)
    } catch {
      // storage is blocked
    }
    const url = new URL(window.location.href)
    if (!url.searchParams.has('order')) return
    url.searchParams.delete('order')
    window.history.replaceState(window.history.state, '', url)
  }, [])

  const add = useCallback(
    (product: Product, colour: string, size: string, qty = 1, openDrawer = true) => {
      const id = lineKey(product.slug, colour, size)
      setState((s) => {
        const existing = s.lines.find((l) => l.id === id)
        const lines = existing
          ? s.lines.map((l) => (l.id === id ? { ...l, qty: Math.min(MAX_QTY, l.qty + qty) } : l))
          : [...s.lines, { id, slug: product.slug, colour, size, qty }]
        return { ...s, lines, open: openDrawer ? true : s.open, checkout: false }
      })
    },
    [],
  )

  const remove = useCallback((id: string) => {
    setState((s) => ({ ...s, lines: s.lines.filter((l) => l.id !== id) }))
  }, [])

  const setQty = useCallback((id: string, qty: number) => {
    setState((s) => ({
      ...s,
      lines:
        qty <= 0
          ? s.lines.filter((l) => l.id !== id)
          : s.lines.map((l) => (l.id === id ? { ...l, qty: Math.min(MAX_QTY, qty) } : l)),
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
      startCheckout: () => setState((s) => ({ ...s, open: false, checkout: true, done: null })),
      closeCheckout: () => setState((s) => ({ ...s, checkout: false })),
      finishPreview: () => setState((s) => ({ ...s, done: 'preview' })),
    }),
    [state, add, remove, setQty],
  )

  return <CartContext.Provider value={api}>{children}</CartContext.Provider>
}
