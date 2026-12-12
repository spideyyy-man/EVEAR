import Lenis from 'lenis'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

let lenis: Lenis | null = null
/** Who holds the page still. A Set, not a count: a component that mounts,
 *  unmounts and mounts again must not leave the page locked for good. */
const locks = new Set<string>()

const reduced = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * One Lenis instance for the whole page, advanced by the GSAP ticker so that
 * smooth scroll, ScrollTrigger and the WebGL camera all move in the same frame.
 *
 * The wheel keeps a little weight (lerp 0.11) but follows the hand closely.
 * A slower value makes the page trail the wheel and feel broken, not smooth.
 * Native scrolling is kept when the visitor asks for reduced motion.
 */
export function initSmoothScroll(): () => void {
  if (reduced()) return () => {}

  const instance = new Lenis({
    lerp: 0.11,
    wheelMultiplier: 1,
    touchMultiplier: 1.15,
    smoothWheel: true,
    syncTouch: false,
    autoRaf: false,
  })
  lenis = instance

  const onScroll = () => ScrollTrigger.update()
  instance.on('scroll', onScroll)

  const tick = (time: number) => instance.raf(time * 1000)
  gsap.ticker.add(tick)
  gsap.ticker.lagSmoothing(0)

  // Layout shifts (fonts, the garment load, a resize) must re-measure the
  // triggers, or a section starts its reveal at the wrong scroll offset.
  const refresh = () => ScrollTrigger.refresh()
  const onResize = () => window.setTimeout(refresh, 180)
  const first = window.setTimeout(refresh, 300)
  window.addEventListener('resize', onResize)
  document.fonts?.ready.then(refresh).catch(() => {})

  return () => {
    window.clearTimeout(first)
    window.removeEventListener('resize', onResize)
    gsap.ticker.remove(tick)
    gsap.ticker.lagSmoothing(500, 33)
    instance.destroy()
    if (lenis === instance) lenis = null
    locks.clear()
  }
}

/** Anchor navigation that stays inside the smooth-scroll instance. */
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

export function scrollToElementId(id: string, offset = 0) {
  const el = document.getElementById(id)
  if (el) scrollToTarget(el, offset)
}

/**
 * Stop and start take a named lock. A modal that closes must not unlock the
 * page while another surface still holds it, and the same surface may ask
 * twice without stacking up. The page moves again only when every lock clears.
 */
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
