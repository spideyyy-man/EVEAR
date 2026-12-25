import Lenis from 'lenis'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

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
    autoRaf: false,
  })
  lenis = instance

  const onScroll = () => ScrollTrigger.update()
  instance.on('scroll', onScroll)

  const tick = (time: number) => instance.raf(time * 1000)
  gsap.ticker.add(tick)
  gsap.ticker.lagSmoothing(0)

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

/** Immediate deterministic jump synced with Lenis (used by debug/QA inspection). */
export function scrollToImmediate(y: number) {
  if (lenis) {
    lenis.scrollTo(y, { immediate: true, force: true })
  }
  window.scrollTo({ top: y, behavior: 'auto' })
}

export function scrollToElementId(id: string, offset = 0) {
  const el = document.getElementById(id)
  if (!el) return
  scrollToTarget(el, offset)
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
