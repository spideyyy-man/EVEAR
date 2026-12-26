import Lenis from 'lenis'
import { pageStore, showPage } from './page'

let lenis: Lenis | null = null
const locks = new Set<string>()

const reduced = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function initSmoothScroll(): () => void {
  if (reduced()) return () => {}

  const instance = new Lenis({
    lerp: 0.11,
    wheelMultiplier: 1,
    touchMultiplier: 1.15,
    smoothWheel: true,
    syncTouch: false,
    autoRaf: true,
  })
  lenis = instance

  return () => {
    instance.destroy()
    if (lenis === instance) lenis = null
    locks.clear()
  }
}

export function scrollToTarget(target: number | string | HTMLElement, offset = 0) {
  if (lenis) {
    lenis.scrollTo(target, { offset, lerp: 0.1 })
    return
  }
  if (typeof target === 'number') {
    window.scrollTo({ top: target, behavior: reduced() ? 'auto' : 'smooth' })
  } else if (typeof target === 'string') {
    document.querySelector(target)?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth' })
  } else {
    target.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth' })
  }
}

/** Immediate deterministic jump synced with Lenis. */
export function scrollToImmediate(y: number) {
  if (lenis) {
    lenis.resize() // it learns of a new page height late, and would stop at the old one
    lenis.scrollTo(y, { immediate: true, force: true })
  }
  window.scrollTo({ top: y, behavior: 'auto' })
}

export function scrollToElementId(id: string, offset = 0) {
  const page = id === 'shop' || id === 'cloth' ? id : null
  if (page !== pageStore.get().page) {
    showPage(page)
    requestAnimationFrame(() => {
      const el = document.getElementById(id)
      if (!el) return
      // another page is a cut, not a ride through everything in between
      if (!page) scrollToImmediate((el.closest('[data-seat]') ?? el).getBoundingClientRect().top + window.scrollY + (el.closest('[data-seat]') ? window.innerHeight / 2 : 0))
      el.tabIndex = -1
      el.focus({ preventScroll: true })
    })
    return
  }
  const el = document.getElementById(id)
  if (!el) return
  // a pinned section moves inside its seat, so the seat says where it is
  scrollToTarget(el.closest<HTMLElement>('[data-seat]') ?? el, offset)
  // keyboard and screen reader users arrive with the scroll
  el.tabIndex = -1
  el.focus({ preventScroll: true })
}

export function stopScroll(owner = 'page') {
  locks.add(owner)
  lenis?.stop()
  document.documentElement.classList.add('lenis-stopped')
}

export function startScroll(owner = 'page') {
  locks.delete(owner)
  if (locks.size > 0) return
  lenis?.start()
  document.documentElement.classList.remove('lenis-stopped')
}
