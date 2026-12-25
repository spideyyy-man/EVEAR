import { useEffect, useRef, useState } from 'react'
import { useCart } from '../lib/cart-types'
import { useSceneIndex } from '../lib/scenes'
import { scrollToElementId, scrollToTarget } from '../lib/smoothScroll'

export function Nav({ inShop = false }: { inShop?: boolean }) {
  const cart = useCart()
  const index = useSceneIndex()
  const count = cart.lines.reduce((n, l) => n + l.qty, 0)
  const scrolled = inShop || index > 0
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)

  const [inWalk, setInWalk] = useState(false)
  const [inCloth, setInCloth] = useState(false)
  useEffect(() => {
    // looked up on each scroll because the section can load late
    const onScroll = () => {
      const middle = window.innerHeight / 2
      const inside = (id: string) => {
        const box = document.getElementById(id)?.getBoundingClientRect()
        return !!box && box.top < middle && box.bottom > middle
      }
      setInWalk(inside('collection'))
      setInCloth(inside('cloth'))
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // the cloth rooms can be light, so the links need their own ground there
  const solid = inShop || inCloth || inWalk

  const active = inShop
    ? 'Store'
    : inWalk
      ? 'Collection'
    : inCloth
      ? 'Cloth'
      : index === 8
        ? 'Showroom'
        : index === 6 || index === 7
          ? 'Collection'
          : 'Story'

  const items = [
    { label: 'Story', action: () => scrollToElementId('cinematic') },
    { label: 'Collection', action: () => scrollToElementId('collection') },
    {
      label: 'Showroom',
      action: () => {
        const el = document.getElementById('scene-9')
        if (el) scrollToElementId('scene-9', Math.round(el.offsetHeight * 0.22))
      },
    },
    { label: 'Cloth', action: () => scrollToElementId('cloth') },
    { label: 'Store', action: () => scrollToElementId('shop') },
  ]

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 transition-colors duration-300 ${
        solid ? 'bg-[#090A0D]' : ''
      }`}
      style={{
        color: '#F3EFE6',
        background: solid
          ? '#090A0D'
          : 'linear-gradient(180deg, rgba(7,8,11,0.94) 0%, rgba(7,8,11,0.8) 65%, rgba(7,8,11,0) 100%)',
      }}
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
      <div className="mx-auto max-w-[1920px] px-6 md:px-10 lg:px-16">
        <div className="flex items-center gap-10 pb-2.5 pt-5 md:pb-[18px] md:pt-[28px]">
          <a
            href="#top"
            className="wordmark flex min-h-11 shrink-0 items-center md:min-h-0 text-[15px] tracking-[0.28em] text-[#F3EFE6] transition-colors hover:text-[#C9AD82]"
            aria-label="EVER, back to the beginning"
            onClick={(e) => {
              e.preventDefault()
              scrollToTarget(0)
            }}
          >
            EVER
          </a>

          <nav className="hidden items-center gap-8 md:flex" aria-label="Sections">
            {items.map((item) => {
              const isActive = active === item.label
              return (
                <button
                  key={item.label}
                  onClick={item.action}
                  aria-current={isActive ? 'true' : undefined}
                  className={`nav-link relative cursor-pointer py-1 transition-colors duration-200 ${
                    isActive ? 'text-[#F3EFE6]' : 'text-[#A5A8B0] hover:text-[#F3EFE6]'
                  }`}
                >
                  {item.label}
                  <span
                    aria-hidden
                    className="absolute inset-x-0 -bottom-0.5 h-px origin-left transition-transform duration-300"
                    style={{
                      background: '#C9AD82',
                      transform: isActive ? 'scaleX(1)' : 'scaleX(0)',
                    }}
                  />
                </button>
              )
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2 md:gap-6">
            <span className="meta hidden tabular text-[#A5A8B0] lg:block" aria-hidden>
              {String(index + 1).padStart(2, '0')} / 10
            </span>

            <button
              onClick={cart.openCart}
              className="nav-link relative flex min-h-11 cursor-pointer items-center gap-2.5 border md:min-h-0 border-[#2B303B] bg-[#111318] px-3.5 py-2 text-[#F3EFE6] transition-colors hover:border-[#C9AD82]"
              aria-label={`Cart, ${count} item${count === 1 ? '' : 's'}`}
            >
              <span>Cart</span>
              <span
                className="meta inline-flex min-w-[20px] items-center justify-center bg-[#1A1D24] px-1.5 py-0.5 tabular text-[#C9AD82]"
                aria-hidden
              >
                {String(count).padStart(2, '0')}
              </span>
              {count > 0 && (
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-[#C9AD82]" />
              )}
            </button>

            <button
              ref={menuButton}
              type="button"
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              onClick={() => setMenuOpen((v) => !v)}
              className="nav-link min-h-11 cursor-pointer border border-[#2B303B] bg-[#111318] px-3.5 text-[#F3EFE6] md:hidden"
            >
              {menuOpen ? 'Close' : 'Menu'}
            </button>
          </div>
        </div>

        <div
          className="h-px w-full transition-opacity duration-300"
          style={{
            background: '#2B303B',
            opacity: scrolled ? 1 : 0.45,
          }}
          aria-hidden
        />
      </div>

      <nav
        id="mobile-menu"
        aria-label="Sections"
        hidden={!menuOpen}
        className="absolute inset-x-0 top-full max-h-[calc(100dvh-76px)] overflow-y-auto border-b border-[#2B303B] bg-[#090A0D] px-6 py-2 md:hidden"
      >
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            aria-current={active === item.label ? 'true' : undefined}
            onClick={() => {
              setMenuOpen(false)
              menuButton.current?.focus({ preventScroll: true })
              item.action()
            }}
            className={`nav-link block min-h-12 w-full cursor-pointer text-left ${
              active === item.label ? 'text-[#C9AD82]' : 'text-[#F3EFE6]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>
    </header>
  )
}
