import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

const reduced = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

type Kind = 'mask' | 'fade' | 'side' | 'scale' | 'line' | 'meet-left' | 'meet-right'

/**
 * Split an element into word spans, each clipped by its own wrapper, so the
 * words can rise from behind a hard edge. Spaces stay outside the masks, so
 * the line still wraps and reads normally for a screen reader.
 */
function splitWords(host: HTMLElement): HTMLElement[] {
  if (host.dataset.split === 'done') return []
  const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    if (node.nodeValue && node.nodeValue.trim()) nodes.push(node)
  }

  const words: HTMLElement[] = []
  nodes.forEach((node) => {
    const frag = document.createDocumentFragment()
    const chunks = node.nodeValue ? node.nodeValue.split(/(\s+)/) : []
    chunks.forEach((chunk) => {
      if (!chunk.trim()) {
        frag.appendChild(document.createTextNode(chunk))
        return
      }
      const mask = document.createElement('span')
      mask.style.display = 'inline-block'
      mask.style.overflow = 'hidden'
      mask.style.verticalAlign = 'top'
      mask.style.paddingBottom = '0.14em'
      mask.style.marginBottom = '-0.14em'
      const inner = document.createElement('span')
      inner.style.display = 'inline-block'
      inner.style.willChange = 'transform'
      inner.textContent = chunk
      mask.appendChild(inner)
      frag.appendChild(mask)
      words.push(inner)
    })
    node.parentNode?.replaceChild(frag, node)
  })
  host.dataset.split = 'done'
  return words
}

/**
 * One scrubbed timeline per section.
 *   data-reveal            clipped wipe, the block rises into the frame
 *   data-reveal="fade"     opacity only, for quiet metadata
 *   data-reveal="side"     sideways arrival, for secondary columns
 *   data-reveal="scale"    a slow settling, for objects
 *   data-reveal="line"     a rule that draws itself
 *   data-reveal="meet-left"  a half that slides in to meet its partner
 *   data-reveal="meet-right" the other half, from the other side
 *   data-split             word-by-word rise, for headlines
 *   data-drift             parallax drift while the section is on screen
 *   data-drift-x="24"      sideways drift, in pixels, while scrolling past
 */
export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const hosts = Array.from(el.querySelectorAll<HTMLElement>('[data-split]'))
    const words = hosts.flatMap(splitWords)

    const items = Array.from(el.querySelectorAll<HTMLElement>('[data-reveal]')).filter(
      (item) => !item.closest('[data-split]'),
    )
    const drift = Array.from(el.querySelectorAll<HTMLElement>('[data-drift]'))
    const driftX = Array.from(el.querySelectorAll<HTMLElement>('[data-drift-x]'))

    const groups: Record<Kind, HTMLElement[]> = {
      mask: [],
      fade: [],
      side: [],
      scale: [],
      line: [],
      'meet-left': [],
      'meet-right': [],
    }
    items.forEach((item) => {
      const kind = (item.dataset.reveal || 'mask') as Kind
      ;(groups[kind] ?? groups.mask).push(item)
    })

    if (reduced()) {
      gsap.set([...items, ...words], { clearProps: 'all', opacity: 1, y: 0, x: 0, scale: 1 })
      items.forEach((item) => {
        item.style.clipPath = 'none'
        item.style.transformOrigin = ''
      })
      return
    }

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        scrollTrigger: { trigger: el, start: 'top 84%', end: 'top 38%', scrub: 0.7 },
      })

      if (groups.mask.length) {
        gsap.set(groups.mask, { clipPath: 'inset(0% 0% 102% 0%)', y: 24 })
        tl.to(
          groups.mask,
          {
            clipPath: 'inset(0% 0% 0% 0%)',
            y: 0,
            duration: 1,
            stagger: 0.07,
            ease: 'power2.out',
          },
          0,
        )
      }

      if (groups.fade.length) {
        gsap.set(groups.fade, { opacity: 0 })
        tl.to(groups.fade, { opacity: 1, duration: 0.8, stagger: 0.06, ease: 'power1.out' }, 0.12)
      }

      if (groups.side.length) {
        gsap.set(groups.side, { opacity: 0, x: 28 })
        tl.to(groups.side, { opacity: 1, x: 0, duration: 1, stagger: 0.08, ease: 'power3.out' }, 0.1)
      }

      if (groups.scale.length) {
        gsap.set(groups.scale, { opacity: 0, scale: 1.03 })
        tl.to(groups.scale, { opacity: 1, scale: 1, duration: 1.1, stagger: 0.08, ease: 'power2.out' }, 0)
      }

      if (groups.line.length) {
        gsap.set(groups.line, { scaleX: 0, transformOrigin: 'left center' })
        tl.to(groups.line, { scaleX: 1, duration: 1.1, stagger: 0.08, ease: 'power2.inOut' }, 0.05)
      }

      // Two halves of one idea: they start apart and close the gap as the
      // section pins. The gap is the scroll, so the word joins itself while
      // the visitor is looking at it, not before it arrives.
      if (groups['meet-left'].length || groups['meet-right'].length) {
        gsap.fromTo(
          groups['meet-left'],
          { x: -52, opacity: 0 },
          {
            x: 0,
            opacity: 1,
            ease: 'power2.out',
            scrollTrigger: { trigger: el, start: 'top 78%', end: 'top top', scrub: 0.6 },
          },
        )
        gsap.fromTo(
          groups['meet-right'],
          { x: 52, opacity: 0 },
          {
            x: 0,
            opacity: 1,
            ease: 'power2.out',
            scrollTrigger: { trigger: el, start: 'top 78%', end: 'top top', scrub: 0.6 },
          },
        )
      }

      if (words.length) {
        gsap.set(words, { yPercent: 106 })
        tl.to(words, { yPercent: 0, duration: 1.1, stagger: 0.032, ease: 'power3.out' }, 0)
      }

      if (drift.length) {
        gsap.to(drift, {
          yPercent: -10,
          ease: 'none',
          scrollTrigger: { trigger: el, start: 'top top', end: 'bottom top', scrub: true },
        })
      }

      // A slow sideways slide, one value per element. Two elements with
      // opposite values cross each other as the scene passes.
      driftX.forEach((node) => {
        const v = Number(node.dataset.driftX) || 24
        gsap.fromTo(
          node,
          { x: -v },
          {
            x: v,
            ease: 'none',
            scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true },
          },
        )
      })
    }, el)

    return () => ctx.revert()
  }, [])

  return ref
}
