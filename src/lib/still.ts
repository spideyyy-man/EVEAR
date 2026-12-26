const motion = typeof window === 'undefined' ? null : window.matchMedia('(prefers-reduced-motion: reduce)')

/** True while the visitor asks for reduced motion. No three here: the first page load needs this without it. */
export const still = () => motion?.matches ?? false
