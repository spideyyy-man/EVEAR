import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { useCart } from '../lib/cart-types'
import { useSceneIndex } from '../lib/scenes'
import { scrollToElementId, scrollToTarget } from '../lib/smoothScroll'

export function Nav({ light, inShop = false }: { light: boolean; inShop?: boolean }) {
  const cart = useCart()
  const index = useSceneIndex()
  const [scrolled, setScrolled] = useState(false)
  const count = cart.lines.reduce((n, l) => n + l.qty, 0)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const active = inShop ? 'Store' : index >= 11 ? 'Collection' : 'Story'

  const items = [
    { label: 'Story', action: () => scrollToElementId('cinematic') },
    { label: 'Collection', action: () => scrollToElementId('scene-11') },
    { label: 'Store', action: () => scrollToElementId('shop') },
  ]

  return (
    <header
      className="fixed inset-x-0 top-0 z-40 transition-colors duration-700"
      style={{
        color: light ? '#282722' : '#f2efe8',
        background: light
          ? scrolled
            ? 'rgba(242,239,232,0.96)'
            : 'transparent'
          : scrolled
            ? 'rgba(40,39,34,0.96)'
            : 'transparent',
      }}
    >
      <div className="mx-auto flex h-[76px] max-w-[1920px] items-center gap-10 px-5 sm:px-8 lg:px-14">
        <a
          href="#top"
          className="wordmark shrink-0 text-[0.95rem]"
          aria-label="Evear, back to the beginning"
          onClick={(e) => {
            e.preventDefault()
            scrollToTarget(0)
          }}
        >
          EVEAR
        </a>

        <nav className="hidden items-center gap-8 md:flex" aria-label="Sections">
          {items.map((item) => {
            const isActive = active === item.label
            return (
              <button
                key={item.label}
                onClick={item.action}
                aria-current={isActive ? 'true' : undefined}
                className="nav-link relative py-2 transition-opacity duration-300"
                style={{ opacity: isActive ? 1 : 0.82 }}
              >
                {item.label}
                <span
                  aria-hidden
                  className="absolute inset-x-0 -bottom-0.5 h-px origin-left transition-transform duration-500"
                  style={{
                    background: 'currentColor',
                    transform: isActive ? 'scaleX(1)' : 'scaleX(0)',
                  }}
                />
              </button>
            )
          })}
        </nav>

        <div className="ml-auto flex items-center gap-6">
          <button
            onClick={() => scrollToElementId('shop')}
            className="nav-link hidden opacity-80 transition-opacity hover:opacity-100 sm:inline"
          >
            {inShop ? 'The story' : 'Enter store'}
          </button>
          <button
            onClick={cart.openCart}
            className="group relative flex items-center gap-2.5 border px-4 py-2.5 transition-colors"
            style={{ borderColor: light ? 'rgba(41,37,31,0.26)' : 'rgba(245,240,231,0.3)' }}
            aria-label={`Cart, ${count} item${count === 1 ? '' : 's'}`}
          >
            <span className="nav-link">Cart</span>
            <span className="nav-link tabular" aria-hidden>
              {String(count).padStart(2, '0')}
            </span>
            {count > 0 && (
              <motion.span
                key={count}
                initial={{ scale: 0.4, opacity: 0.6 }}
                animate={{ scale: 1, opacity: 1 }}
                className="absolute -right-1 -top-1 h-1.5 w-1.5 rounded-full"
                style={{ background: '#777a65' }}
              />
            )}
          </button>
        </div>
      </div>
      <div
        className="mx-5 h-px sm:mx-8 lg:mx-14"
        style={{ background: light ? 'rgba(41,37,31,0.14)' : 'rgba(245,240,231,0.14)' }}
      />
    </header>
  )
}
