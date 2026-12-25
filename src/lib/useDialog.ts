import { useEffect, useId, useRef } from 'react'
import { startScroll, stopScroll } from './smoothScroll'

const FOCUSABLE =
  'a[href], button:not(:disabled), select:not(:disabled), input:not(:disabled):not([type="radio"]:not(:checked))'

/** Open dialogs, topmost last. The page stays locked until this is empty. */
const stack: string[] = []

/**
 * Modal behaviour for one dialog. Put the ref on its root, with tabIndex={-1} and
 * data-lenis-prevent (a stopped Lenis otherwise blocks the wheel inside the dialog).
 */
export function useDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    stack.push(id)
    stopScroll(id)
    document.body.style.overflow = 'hidden'
    ref.current?.focus({ preventScroll: true })

    const onKey = (e: KeyboardEvent) => {
      const node = ref.current
      if (stack.at(-1) !== id || !node) return
      // The showroom listens on window, and closing one dialog promotes the next mid-event.
      e.stopImmediatePropagation()
      if (e.key === 'Escape') {
        e.preventDefault()
        closeRef.current()
      } else if (e.key === 'Tab') {
        const items = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
          (el) => el.getClientRects().length > 0,
        )
        const active = document.activeElement
        const edge = e.shiftKey ? items[0] : items.at(-1)
        if (active === edge || !node.contains(active) || (e.shiftKey && active === node)) {
          e.preventDefault()
          ;(e.shiftKey ? items.at(-1) : items[0])?.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)

    return () => {
      document.removeEventListener('keydown', onKey)
      stack.splice(stack.indexOf(id), 1)
      startScroll(id)
      if (stack.length === 0) document.body.style.overflow = ''
      opener?.focus({ preventScroll: true })
    }
  }, [open, id])

  return ref
}
