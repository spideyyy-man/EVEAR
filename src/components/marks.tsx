import { useId } from 'react'

/** Vector EVEAR monogram, drawn from the same geometric letterform as the 3D mark. */
export function GarmentMark({ className = '' }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 96 26" className={className} role="img" aria-labelledby={id}>
      <title id={id}>Evear</title>
      <g fill="currentColor">
        <path d="M0 0h15v4.6H4.6v5h9.2v4.6H4.6v5H15V24H0z" />
        <path d="M19.5 0h4.9l3.4 17.8L31.2 0H36l-6.1 24h-5.3z" />
        <path d="M38.5 0h15v4.6h-10.4v5h9.2v4.6h-9.2v5h10.4V24h-15z" />
        <path d="M58 0h5.4L68.6 24h-4.9l-.9-4.4h-6.9L57 24h-4.6zm1.7 15.2h4.9l-2.4-11z" />
        <path d="M74.5 0h9.3c4.1 0 6.6 2.3 6.6 6.2 0 2.7-1.3 4.5-3.6 5.4L91 24h-5.2l-3.7-11.5h-2.6V24h-4.9zm4.9 8.2h3.9c1.6 0 2.6-.8 2.6-2.2s-1-2.1-2.6-2.1h-3.9z" />
      </g>
    </svg>
  )
}
