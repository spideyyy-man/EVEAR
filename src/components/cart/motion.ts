import { useLayoutEffect, useRef, type RefObject } from 'react'

/** 0..1, always the same for the same words: a piece keeps its resting angle between visits. */
export function hash(text: string, salt = 0) {
  let h = 2166136261 ^ salt
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 16), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** An uneven zigzag from left to right as `x%, y` pairs; `y` turns a depth in px into CSS. */
const teeth = (count: number, salt: number, y: (px: number) => string) =>
  Array.from({ length: count + 1 }, (_, i) => {
    const x = (i / count) * 100 + (i && i < count ? hash(`x${i}`, salt) - 0.5 : 0)
    return `${x.toFixed(2)}% ${y((i % 2 ? 3 : 8) + hash(`y${i}`, salt) * 3)}`
  })

const perforation = teeth(56, 1, (px) => `${px.toFixed(1)}px`)
/** the sheet once it is torn off, and the strip it leaves in the slot */
export const TORN_SHEET = `polygon(${[...perforation, '100% calc(100% + 400px)', '0% calc(100% + 400px)'].join()})`
export const TORN_STUB = `polygon(${['0% 0%', ...perforation, '100% 0%'].join()})`
/** the end of the paper, torn off by the shopper before */
export const TORN_END = `polygon(${['0% -400px', ...teeth(48, 2, (px) => `calc(100% - ${px.toFixed(1)}px)`), '100% -400px'].join()})`

/** Paper feeds one text row at a time: move, stop, move. */
export const feed = (rows: number) => (t: number) => {
  const row = Math.floor(t * rows)
  const f = Math.min(1, (t * rows - row) / 0.6)
  return Math.min(1, (row + f * f * (3 - 2 * f)) / rows)
}

export type Shift = 'open' | 'add' | 'cut'
type Place = { x: number; y: number; w: number }

/**
 * When `ids` change, every `[data-shift]` inside slides from where it was to where it is now.
 * On the first run a `[data-fresh]` item counts as not there yet, so what lies below it moves out.
 */
export function useShift(
  root: RefObject<HTMLElement | null>,
  ids: string,
  still: boolean,
  timing: (kind: Shift) => KeyframeAnimationOptions,
) {
  const places = useRef<Map<HTMLElement, Place> | null>(null)
  const count = useRef(0)
  useLayoutEffect(() => {
    const before = places.current
    const now = new Map<HTMLElement, Place>()
    const total = ids.split(' ').length
    const kind = !before ? 'open' : total < count.current ? 'cut' : 'add'
    let above = 0
    for (const el of root.current!.querySelectorAll<HTMLElement>('[data-shift]')) {
      const at = {
        x: el.offsetLeft + el.offsetWidth / 2,
        y: el.offsetTop + el.offsetHeight / 2,
        w: el.offsetWidth,
      }
      now.set(el, at)
      const was = before ? before.get(el) : { ...at, y: at.y - above }
      if (!before && el.dataset.fresh) above += el.offsetHeight
      if (!was || still || (was.x === at.x && was.y === at.y)) continue
      // a slide that is still running carries on from where it is
      const [rx = 0, ry = 0] = (getComputedStyle(el).translate.match(/-?[\d.]+/g) ?? []).map(Number)
      el.animate(
        [
          { translate: `${was.x - at.x + rx}px ${was.y - at.y + ry}px`, scale: String(was.w / at.w) },
          { translate: '0px 0px', scale: '1' },
        ],
        { fill: 'backwards', ...timing(kind) },
      )
    }
    places.current = now
    count.current = total
    // `timing` is a constant of the caller
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids])
}
