import { Suspense, lazy, useEffect, useRef, type ReactNode } from 'react'
import { Nav } from './components/Nav'
import { Film } from './components/Film'
import { CartDrawer } from './components/CartDrawer'
import { Checkout } from './components/Checkout'
import { ErrorBoundary, ReloadNote } from './components/ErrorBoundary'
import { CartProvider } from './lib/cart'
import { closeProduct, useOpenProduct } from './lib/productModal'
import { filmStore } from './lib/film'
import { initSmoothScroll, scrollToTarget } from './lib/smoothScroll'

// Everything that pulls in three.js loads after the first paint.
const ClothLibrary = lazy(() => import('./components/ClothLibrary'))
const WalkShop = lazy(() => import('./components/WalkShop'))
const Shop = lazy(() => import('./components/Shop').then((m) => ({ default: m.Shop })))
const ProductModal = lazy(() =>
  import('./components/ProductModal').then((m) => ({ default: m.ProductModal })),
)

function Thread({ label, className = 'items-center' }: { label: string; className?: string }) {
  return (
    <div className={`flex min-h-svh justify-center ${className}`} role="status">
      <span className="sr-only">{label}</span>
      <span aria-hidden className="block h-px w-40 animate-pulse bg-[#C9AD82]" />
    </div>
  )
}

/** A lazy page section. It holds its id and a screen of height while loading or failed. */
function LazySection({ id, name, children }: { id: string; name: string; children: ReactNode }) {
  const shell = (content: ReactNode) => (
    <section id={id} className="relative min-h-svh bg-[#090A0D]">
      {content}
    </section>
  )
  return (
    <ErrorBoundary
      fallback={shell(
        <div className="px-6 py-32 md:px-16" role="alert">
          <ReloadNote>{`${name} did not load. Check your connection and try again.`}</ReloadNote>
        </div>,
      )}
    >
      <Suspense fallback={shell(<Thread label={`Loading ${name.toLowerCase()}`} />)}>{children}</Suspense>
    </ErrorBoundary>
  )
}

export function App() {
  const openSlug = useOpenProduct()
  const seat = useRef<HTMLDivElement>(null)

  useEffect(() => initSmoothScroll(), [])

  return (
    <CartProvider>
      <div id="top" />
      <Nav />

      <main>
        <Film />
        {/* The shop waits, pinned, behind the last half screen of the film, which clears to show it in place. */}
        <div
          ref={seat}
          data-seat
          className="relative -mt-[calc(100lvh+50svh)] scroll-mt-[-50svh]"
          onFocus={(e) => {
            // tabbing into the shop while the film still covers it goes to the shop
            if (!filmStore.get().passed && e.target.id !== 'collection') scrollToTarget(seat.current!)
          }}
        >
          <div className="sticky top-0">
            <LazySection id="collection" name="The collection">
              <WalkShop />
            </LazySection>
          </div>
          <div className="h-[50svh]" aria-hidden />
        </div>
        <LazySection id="cloth" name="The cloth library">
          <ClothLibrary />
        </LazySection>
        <LazySection id="shop" name="The store">
          <Shop />
        </LazySection>
      </main>

      <CartDrawer />
      <Checkout />
      <ErrorBoundary
        fallback={
          openSlug && (
            <div className="fixed inset-x-0 bottom-0 z-[55] border-t border-[#C9AD82] bg-[#111318] p-6" role="alert">
              <ReloadNote>The product page did not load. Your bag is safe.</ReloadNote>
              <button type="button" className="btn-ghost mt-3" onClick={closeProduct}>
                Close
              </button>
            </div>
          )
        }
      >
        <Suspense fallback={null}>
          <ProductModal />
        </Suspense>
      </ErrorBoundary>
    </CartProvider>
  )
}
