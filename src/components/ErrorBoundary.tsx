import { Component, type ReactNode } from 'react'

export function ReloadNote({ children }: { children: ReactNode }) {
  return (
    <>
      <p className="type-body max-w-[44ch] text-[#A5A8B0]">{children}</p>
      <button type="button" className="btn-ghost mt-5" onClick={() => window.location.reload()}>
        Reload the page
      </button>
    </>
  )
}

/** Shows `fallback` when anything inside throws, including a lazy chunk that fails to download. */
export class ErrorBoundary extends Component<
  { children: ReactNode; fallback?: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    if (this.props.fallback !== undefined) return this.props.fallback
    return (
      <main
        role="alert"
        className="flex min-h-svh flex-col items-start justify-center bg-[#090A0D] px-6 text-[#F3EFE6] md:px-16"
      >
        <p className="wordmark text-[15px]">EVER</p>
        <h1 className="type-scene mb-4 mt-8">A thread came loose.</h1>
        <ReloadNote>Something went wrong while showing this page. Reloading usually fixes it.</ReloadNote>
      </main>
    )
  }
}
