import { Suspense, lazy, type ComponentProps } from 'react'
import { ErrorBoundary } from './ErrorBoundary'

const GarmentViewer = lazy(() =>
  import('./GarmentViewer').then((m) => ({ default: m.GarmentViewer })),
)

/** The garment viewer, loaded on demand; the page around it works without it. */
export function Viewer3D(props: ComponentProps<typeof GarmentViewer>) {
  return (
    <ErrorBoundary
      fallback={
        <p className={`grid place-items-center text-[#A5A8B0] ${props.className ?? ''}`}>
          The 3D view did not load. You can still order.
        </p>
      }
    >
      <Suspense fallback={<div className={props.className} />}>
        <GarmentViewer {...props} />
      </Suspense>
    </ErrorBoundary>
  )
}
