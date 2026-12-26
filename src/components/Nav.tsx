import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useCart } from '../lib/cart-types'
import { filmStore } from '../lib/film'
import { scrollToElementId, scrollToTarget } from '../lib/smoothScroll'

const ITEMS = [
  { label: 'Story', id: 'cinematic' },
  { label: 'Collection', id: 'collection' },
  { label: 'Cloth', id: 'cloth' },
  { label: 'Store', id: 'shop' },
]

export function Nav() {
  const cart = useCart()
  const count = cart.lines.reduce((n, l) => n + l.qty, 0)
  const bar = useRef<HTMLElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [active, setActive] = useState('Story')
  const [solid, setSolid] = useState(false)

  useEffect(() => {
    // looked up on each scroll because the sections load late
    const read = () => {
      const top = (id: string) => document.getElementById(id)?.getBoundingClientRect().top ?? Infinity
      const middle = window.innerHeight / 2
      // the shop stands behind the end of the film, so its place alone does not say that it is showing
      setActive(
        top('shop') < middle ? 'Store' : top('cloth') < middle ? 'Cloth' : filmStore.get().passed ? 'Collection' : 'Story',
      )
      // clear over the film and the shop; the pages below have type and light walls, so they get a bar
      setSolid(top('cloth') < (bar.current?.offsetHeight ?? 0))
    }
    read()
    const unwatch = filmStore.subscribe(read)
    window.addEventListener('scroll', read, { passive: true })
    return () => {
      unwatch()
      window.removeEventListener('scroll', read)
    }
  }, [])

  // scrolling on draws the menu up again; the last of a glide does not
  useEffect(() => {
    if (!menuOpen) return
    const from = window.scrollY
    const onScroll = () => {
      if (Math.abs(window.scrollY - from) > 40) setMenuOpen(false)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [menuOpen])

  return (
    <header
      ref={bar}
      className="nav fixed inset-x-0 top-0 z-40 text-[#F3EFE6]"
      data-solid={solid || menuOpen || undefined}
      data-menu={menuOpen || undefined}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setMenuOpen(false)
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !menuOpen) return
        e.stopPropagation()
        setMenuOpen(false)
        menuButton.current?.focus()
      }}
    >
      {/* the menu: a length of cloth let down from behind the bar */}
      <div className="nav-drop md:hidden" inert={!menuOpen}>
        <button type="button" tabIndex={-1} aria-hidden className="nav-shade" onClick={() => setMenuOpen(false)} />
        <nav id="mobile-menu" aria-label="Sections" className="nav-cloth">
          {ITEMS.map((item, i) => (
            <button
              key={item.id}
              type="button"
              aria-current={active === item.label ? 'true' : undefined}
              style={{ '--i': i } as CSSProperties}
              onClick={() => {
                setMenuOpen(false)
                menuButton.current?.focus({ preventScroll: true })
                scrollToElementId(item.id)
              }}
            >
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </div>

      <div aria-hidden className="nav-veil" />
      <div aria-hidden className="nav-bar" />

      <div className="relative mx-auto flex max-w-[1920px] items-center gap-10 px-6 py-3 md:px-10 md:py-4 lg:px-16">
        <a
          href="#top"
          className="wordmark flex min-h-11 shrink-0 items-center text-[15px] tracking-[0.28em]"
          aria-label="EVER, back to the beginning"
          onClick={(e) => {
            e.preventDefault()
            scrollToTarget(0)
          }}
        >
          EVER
        </a>

        <nav className="hidden items-center gap-8 md:flex" aria-label="Sections">
          {ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollToElementId(item.id)}
              aria-current={active === item.label ? 'true' : undefined}
              className="nav-item nav-link min-h-11 cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-5 md:gap-6">
          <button
            type="button"
            onClick={cart.openCart}
            className="nav-item nav-link flex min-h-11 cursor-pointer items-center gap-2"
            aria-label={`Cart, ${count} item${count === 1 ? '' : 's'}`}
          >
            Cart
            <span className="tabular min-w-[1ch]" aria-hidden>
              {count}
            </span>
          </button>
          <button
            ref={menuButton}
            type="button"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            onClick={() => setMenuOpen((v) => !v)}
            className="nav-toggle nav-link grid min-h-11 cursor-pointer md:hidden"
          >
            <span className="sr-only">{menuOpen ? 'Close' : 'Menu'}</span>
            <span aria-hidden>Menu</span>
            <span aria-hidden>Close</span>
          </button>
        </div>
      </div>
    </header>
  )
}
