import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Stage } from './three/Stage'
import { Nav } from './components/Nav'
import { Cinematic } from './components/Cinematic'
import { Shop } from './components/Shop'
import { CartDrawer } from './components/CartDrawer'
import { Checkout } from './components/Checkout'
import { ProductModal } from './components/ProductModal'
import { CartProvider } from './lib/cart'
import { readScroll, scheduleScrollRead, useSceneIndex } from './lib/scenes'
import { initSmoothScroll, startScroll, stopScroll } from './lib/smoothScroll'

const INTRO_KEY = 'evear.intro.seen'

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function App() {
  const [inShop, setInShop] = useState(false)
  // The title card is pure motion, so a reduced-motion visitor goes straight to
  // the story instead of waiting on a hold they cannot turn off.
  const [intro, setIntro] = useState(() => {
    if (typeof window === 'undefined') return true
    if (prefersReducedMotion()) return false
    return sessionStorage.getItem(INTRO_KEY) !== '1'
  })
  const index = useSceneIndex()

  useEffect(() => initSmoothScroll(), [])

  useEffect(() => {
    readScroll()
    const onScroll = () => scheduleScrollRead()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    const t = window.setTimeout(() => scheduleScrollRead(), 120)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      window.clearTimeout(t)
    }
  }, [])

  useEffect(() => {
    const shop = document.getElementById('shop')
    if (!shop) return
    const io = new IntersectionObserver(
      ([entry]) => setInShop(entry.isIntersecting && entry.intersectionRatio > 0.04),
      { threshold: [0.04, 0.15] },
    )
    io.observe(shop)
    return () => io.disconnect()
  }, [])

  // The title card holds the page still. It shows once per visit, then gets
  // out of the way for the rest of the session.
  useEffect(() => {
    if (!intro) return
    sessionStorage.setItem(INTRO_KEY, '1')
    stopScroll('intro')
    document.documentElement.style.overflow = 'hidden'
    const t = window.setTimeout(() => {
      setIntro(false)
      document.documentElement.style.overflow = ''
      startScroll('intro')
    }, 2200)
    return () => {
      window.clearTimeout(t)
      document.documentElement.style.overflow = ''
    }
  }, [intro])

  // Every room is light except the one deliberate ink manifesto (scene 9).
  const light = index !== 8

  return (
    <CartProvider>
      <div id="top" />

      {/* persistent WebGL stage */}
      <div
        className="fixed inset-0 z-0"
        style={{ opacity: inShop ? 0 : 1, transition: 'opacity 900ms cubic-bezier(0.22,1,0.36,1)' }}
        aria-hidden={inShop}
      >
        <Stage active={!inShop} />
      </div>

      <Nav light={light} inShop={inShop} />

      {/* scroll progress: one thread, top edge */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px]" aria-hidden>
        <div
          className="h-full origin-left"
          style={{
            background: '#9b8061',
            transform: 'scaleX(var(--evear-progress, 0))',
          }}
        />
      </div>

      {/* the page layer never takes the pointer, so the 3D stage behind it can
          raycast the garments; interactive parts of the story opt back in */}
      <main className="pointer-events-none relative z-10">
        <Cinematic />
        <Shop />
      </main>

      <CartDrawer />
      <Checkout />
      <ProductModal />

      <AnimatePresence>
        {intro && (
          <motion.div
            key="intro"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-chalk"
          >
            <motion.p
              initial={{ opacity: 0, letterSpacing: '0.62em' }}
              animate={{ opacity: 1, letterSpacing: '0.42em' }}
              transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }}
              className="wordmark pl-[0.42em] text-[clamp(1.15rem,2.2vw,1.7rem)] text-ink"
            >
              Evear
            </motion.p>
            <div className="mt-7 h-px w-20 overflow-hidden bg-ink/12">
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: '0%' }}
                transition={{ duration: 1.9, ease: [0.65, 0, 0.35, 1] }}
                className="h-px w-full bg-terracotta"
              />
            </div>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5, duration: 1 }}
              className="eyebrow mt-7"
            >
              Symbolic wear
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>
    </CartProvider>
  )
}
