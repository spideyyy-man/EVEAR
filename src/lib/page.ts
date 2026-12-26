import { createStore } from './store.ts'

/** The film and the shop are the home page (null); the cloth library and the store each have their own. */
export type Page = 'cloth' | 'shop' | null

export const pageOf = (hash: string): Page => (hash === '#cloth' || hash === '#shop' ? (hash.slice(1) as Page) : null)

const start = typeof window === 'undefined' ? null : pageOf(window.location.hash)
export const pageStore = createStore<{ page: Page; homeY: number }>({ page: start, homeY: 0 })

const turn = (page: Page) =>
  pageStore.set((was) => ({ page, homeY: was.page === null && page !== null ? window.scrollY : was.homeY }))

export function showPage(page: Page) {
  if (page === pageStore.get().page) return
  // the way back to the film is put right by App; the browser would guess before the page has its height
  if (page !== null && pageStore.get().page === null) window.history.scrollRestoration = 'manual'
  window.history.pushState(null, '', page ? `#${page}` : window.location.pathname + window.location.search)
  window.history.scrollRestoration = 'auto'
  turn(page)
}

/** Back, forward and typed addresses. */
export function watchPage() {
  const onPop = () => {
    const page = pageOf(window.location.hash)
    if (page !== pageStore.get().page) turn(page)
  }
  window.addEventListener('popstate', onPop)
  return () => window.removeEventListener('popstate', onPop)
}
