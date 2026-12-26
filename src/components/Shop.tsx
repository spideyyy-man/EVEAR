import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Piece } from './store/Piece'
import { KINDS, PRODUCTS, money, type Kind } from '../lib/products'
import { CHECKOUT_ENABLED, FREE_SHIPPING_AT } from '../lib/cart-types'
import { still } from '../lib/still'
import { scrollToElementId, scrollToImmediate, scrollToTarget } from '../lib/smoothScroll'

type Filter = Kind | 'all'
type Sort = 'featured' | 'low' | 'high'

const FILTERS: [Filter, string, number][] = [
  ['all', 'Everything', PRODUCTS.length],
  ...(Object.entries(KINDS) as [Kind, string][]).map(
    ([kind, label]): [Filter, string, number] => [kind, label, PRODUCTS.filter((p) => p.kind === kind).length],
  ),
]

type Place = { className: string; big: boolean }
const place = (className: string, big = false): Place => ({ className, big })

/**
 * Hangs `n` pieces on a 12 column wall without a hole: one large with four small, then three
 * even ones, the large one changing sides. Few pieces hang apart from each other instead.
 */
function hang(n: number): Place[] {
  if (n === 1) return [place('lg:col-span-5 lg:col-start-4')]
  if (n === 2) return [place('lg:col-span-5'), place('lg:col-span-4 lg:col-start-8 lg:self-end')]
  const wall: Place[] = []
  let left = n
  let fives = 0
  let last = 0
  while (left > 0) {
    if (left >= 5 && (left === 5 || (last !== 5 && left - 5 > 2))) {
      const small = () => place('lg:col-span-3')
      const big = place('lg:col-span-6 lg:row-span-2', true)
      wall.push(...(fives++ % 2 ? [small(), small(), big, small(), small()] : [big, small(), small(), small(), small()]))
      last = 5
    } else {
      last = left === 4 || left === 2 ? left : Math.min(3, left)
      const span = { 1: 'lg:col-span-5', 2: 'lg:col-span-6', 3: 'lg:col-span-4', 4: 'lg:col-span-3' }[last]!
      for (let i = 0; i < last; i++) wall.push(place(span))
    }
    left -= last
  }
  return wall
}

export function Shop() {
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<Sort>('featured')
  /** the one piece whose sizes are out */
  const [adding, setAdding] = useState<string | null>(null)
  const bar = useRef<HTMLDivElement>(null)
  const wall = useRef<HTMLDivElement>(null)
  /** the pieces in sight when the wall was last changed */
  const [seen, setSeen] = useState<Set<string>>(new Set())

  const rehang = (next: { filter?: Filter; sort?: Sort }) => {
    const inSight = [...wall.current!.querySelectorAll<HTMLElement>('[data-piece]')].filter((el) => {
      const r = el.getBoundingClientRect()
      return r.bottom > 0 && r.top < window.innerHeight
    })
    setSeen(new Set(inSight.map((el) => el.dataset.piece!)))
    if (next.filter) setFilter(next.filter)
    if (next.sort) setSort(next.sort)
    setAdding(null)
  }

  const list = useMemo(() => {
    const base = PRODUCTS.filter((p) => filter === 'all' || p.kind === filter)
    if (sort === 'low') return base.sort((a, b) => a.price - b.price)
    if (sort === 'high') return base.sort((a, b) => b.price - a.price)
    return base
  }, [filter, sort])
  const places = useMemo(() => hang(list.length), [list.length])
  const arrangement = `${filter} ${sort}`

  // deep in the store a new filter starts again from its first piece
  const first = useRef(true)
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const past = bar.current!.getBoundingClientRect().bottom - wall.current!.getBoundingClientRect().top
    if (past > 0) scrollToImmediate(window.scrollY - past)
  }, [arrangement])

  return (
    <section id="shop" className="on-paper pointer-events-auto relative bg-[#F3EFE6] text-[#111318]">
      <div className="mx-auto max-w-[1600px] px-4 sm:px-8 lg:px-12">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5 pt-28 pb-8 lg:pt-36">
          <h2 className="type-hero">The store</h2>
          <div className="flex w-full items-center justify-between gap-8 text-[0.9rem] text-[#5C564A] sm:w-auto">
            <p>
              Made in Portugal.
              <br />
              Free shipping from {money(FREE_SHIPPING_AT)}.
            </p>
            <label>
              <span className="sr-only">Sort</span>
              <select
                value={sort}
                onChange={(e) => rehang({ sort: e.target.value as Sort })}
                className="min-h-11 cursor-pointer border-b border-[#111318]/40 bg-[#F3EFE6] pr-2 text-[#111318]"
              >
                <option value="featured">Featured</option>
                <option value="low">Price, low to high</option>
                <option value="high">Price, high to low</option>
              </select>
            </label>
          </div>
        </div>
      </div>

      <div
        ref={bar}
        data-store-bar
        className="sticky top-[68px] z-30 border-b border-[#111318]/15 bg-[#F3EFE6] md:top-[76px]"
      >
        <div
          className="no-scrollbar mx-auto flex max-w-[1600px] gap-6 overflow-x-auto px-4 sm:px-8 lg:gap-9 lg:px-12"
          role="group"
          aria-label="Show"
        >
          {FILTERS.map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={(e) => {
                rehang({ filter: key })
                e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center' })
              }}
              className={`font-display relative min-h-14 shrink-0 cursor-pointer text-[1.35rem] leading-none whitespace-nowrap transition-colors focus-visible:!outline-offset-[-4px] ${
                filter === key ? 'text-[#111318]' : 'text-[#5C564A] hover:text-[#111318]'
              }`}
            >
              {label}
              <span className="tabular ml-1.5 align-super font-sans text-[0.68rem]">{count}</span>
              {filter === key && (
                <motion.span
                  layoutId={still() ? undefined : 'store-filter'}
                  aria-hidden
                  transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[#111318]"
                />
              )}
            </button>
          ))}
        </div>
      </div>
      <p role="status" className="sr-only">
        {`${list.length} piece${list.length === 1 ? '' : 's'}`}
      </p>

      <div ref={wall} className="mx-auto max-w-[1600px] px-4 pt-8 pb-28 sm:px-8 lg:px-12 lg:pt-12">
        <ul className="relative grid grid-cols-2 gap-x-3 gap-y-9 sm:gap-x-5 lg:grid-cols-12 lg:gap-y-12">
          <AnimatePresence mode="popLayout" initial={false}>
            {list.map((p, i) => (
              <Piece
                key={p.slug}
                product={p}
                big={places[i].big}
                // on a phone every fifth piece takes the full width
                className={`${list.length !== 2 && i % 5 === 0 ? 'col-span-2' : ''} ${places[i].className}`}
                arrangement={arrangement}
                order={i}
                walks={seen.has(p.slug)}
                adding={adding === p.slug}
                setAdding={(on) => setAdding(on ? p.slug : null)}
              />
            ))}
          </AnimatePresence>
        </ul>
      </div>

      {/* Footer */}
      <footer className="bg-[#090A0D] text-[#F3EFE6]">
        <div className="mx-auto grid max-w-[1600px] grid-cols-1 gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[1.4fr_1fr_1fr] lg:px-12">
          <div>
            <p className="wordmark text-[15px] tracking-[0.28em] text-[#F3EFE6]">EVER</p>
            <p className="mt-4 max-w-[28ch] text-[0.9rem] leading-relaxed text-[#A5A8B0]">
              Symbolic wear from one continuous thread. Designed in London, made in Portugal.
            </p>
          </div>
          <div>
            <p className="meta text-[#C9AD82]">Sections</p>
            <ul className="mt-3 space-y-2 text-[0.84rem]">
              {[
                ['The story', 'cinematic'],
                ['The collection', 'collection'],
                ['The cloth library', 'cloth'],
              ].map(([label, id]) => (
                <li key={id}>
                  <button
                    type="button"
                    className="cursor-pointer text-[#A5A8B0] transition-colors hover:text-[#F3EFE6]"
                    onClick={() => scrollToElementId(id)}
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="meta text-[#C9AD82]">Care</p>
            <p className="mt-3 text-[0.9rem] leading-relaxed text-[#A5A8B0]">
              Wash cold, inside out. Dry in shade. Press on the reverse. The thread keeps its shape
              for years when you let it rest.
            </p>
            {!CHECKOUT_ENABLED && (
              <p className="meta mt-6 text-[#A5A8B0]">Demo store · no payment is taken</p>
            )}
          </div>
        </div>
        <div className="mx-auto max-w-[1600px] px-5 sm:px-8 lg:px-12">
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#2B303B] pb-12 pt-8">
            <span className="meta text-[#A5A8B0]">EVER · EDITION 01</span>
            <span className="meta text-[#C9AD82]">
              Made in Portugal
            </span>
            <button
              type="button"
              onClick={() => scrollToTarget(0)}
              className="meta cursor-pointer border-b border-[#2B303B] pb-0.5 text-[#F3EFE6] transition-colors hover:border-[#C9AD82] hover:text-[#C9AD82]"
            >
              Back to top ↑
            </button>
          </div>
        </div>
      </footer>
    </section>
  )
}
