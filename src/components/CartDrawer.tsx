import { useEffect, useRef } from 'react'
import { AnimatePresence, MotionConfig } from 'framer-motion'
import { useCart } from '../lib/cart-types'
import { useDialog } from '../lib/useDialog'
import { Counter, warm } from './cart/Counter'

/** The bag: the shop's counter from straight above, your pieces laid on it and the till receipt beside them. */
export function CartDrawer() {
  const cart = useCart()
  const dialog = useDialog(cart.open, cart.closeCart)
  // what lay on the counter last time, so the next visit only sets down what is new
  const seen = useRef(cart.lines)
  useEffect(() => {
    if (cart.open) seen.current = cart.lines
  }, [cart.open, cart.lines])
  useEffect(() => {
    // an empty bag needs nothing yet, and the first paint of the story must not pay for it
    if (cart.lines.length > 0) warm(cart.lines)
  }, [cart.lines])

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {cart.open && <Counter key="counter" dialog={dialog} seen={seen} />}
      </AnimatePresence>
    </MotionConfig>
  )
}
