import { Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react'
import { Nav } from './components/Nav'
import { Cinematic } from './components/Cinematic'
import { CartDrawer } from './components/CartDrawer'
import { Checkout } from './components/Checkout'
import { ErrorBoundary, ReloadNote } from './components/ErrorBoundary'
import { CartProvider } from './lib/cart'
import { closeProduct, useOpenProduct } from './lib/productModal'
import { readScroll, scheduleScrollRead } from './lib/scenes'
import { initSmoothScroll } from './lib/smoothScroll'

// Everything that pulls in three.js loads after the first paint.
const Stage = lazy(() => import('./three/Stage').then((m) => ({ default: m.Stage })))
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
    <section id={id} className="pointer-events-auto relative min-h-svh bg-[#090A0D]">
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
  const [inShop, setInShop] = useState(false)
  // The opaque sections after the story hide the stage, so it can stop rendering.
  const [covered, setCovered] = useState(false)
  const afterStory = useRef<HTMLDivElement>(null)
  const shop = useRef<HTMLDivElement>(null)
  const openSlug = useOpenProduct()

  useEffect(() => initSmoothScroll(), [])

  useEffect(() => {
    readScroll()
    const onScroll = () => scheduleScrollRead()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    const t = window.setTimeout(() => readScroll(), 120)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      window.clearTimeout(t)
    }
  }, [])

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.target === shop.current) setInShop(e.isIntersecting)
          else setCovered(e.isIntersecting)
        }
      },
      // on once the section's top edge has passed 55% of the viewport
      { rootMargin: '0px 0px -45% 0px' },
    )
    io.observe(afterStory.current!)
    io.observe(shop.current!)
    return () => io.disconnect()
  }, [])

  return (
    <CartProvider>
      <div id="top" />

      {/* persistent WebGL stage */}
      <div
        className="fixed inset-0 z-0"
        style={{
          opacity: covered ? 0 : 1,
          transition: 'opacity 600ms cubic-bezier(0.22,1,0.36,1)',
        }}
        aria-hidden={covered}
      >
        <ErrorBoundary
          fallback={
            <div className="absolute left-6 right-6 top-[120px] md:left-auto md:right-16 md:max-w-[320px]" role="alert">
              <ReloadNote>The 3D story did not load. You can still read on.</ReloadNote>
            </div>
          }
        >
          {/* clear of the hero copy: low on phones, right of it on wide screens */}
          <Suspense
            fallback={
              <Thread
                label="Loading the 3D story"
                className="items-end pb-[18svh] md:items-center md:pb-0 md:pl-[45vw]"
              />
            }
          >
            <Stage active={!covered && !openSlug} />
          </Suspense>
        </ErrorBoundary>
      </div>

      <Nav inShop={inShop} />

      {/* scroll progress: 1px champagne hairline along top edge */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-50 h-px" aria-hidden>
        <div
          data-progress
          className="h-full origin-left"
          style={{
            background: '#C9AD82',
            transform: 'scaleX(var(--evear-progress, 0))',
          }}
        />
      </div>

      {/* the page layer never takes the pointer, so the 3D stage behind it can
          raycast the garments; interactive parts of the story opt back in */}
      <main className="pointer-events-none relative z-10">
        <Cinematic inShop={covered} />
        <div ref={afterStory}>
          <LazySection id="collection" name="The collection">
            <WalkShop />
          </LazySection>
          <LazySection id="cloth" name="The cloth library">
            <ClothLibrary />
          </LazySection>
          <div ref={shop}>
            <LazySection id="shop" name="The store">
              <Shop />
            </LazySection>
          </div>
        </div>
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
