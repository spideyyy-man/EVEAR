import { again } from './again.ts'
import { createStore } from './store.ts'

/** Where the visitor is in the film. `passed`: scrolled to its end. `open`: it has cleared off the live shop behind it. */
export const filmStore = createStore({ chapter: 0, passed: false, open: false })

const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1)

export type FilmHeader = { width: number; height: number; frames: number[]; sizes: number[] }

/** Reads a film as it arrives, in pieces of any size. File layout: tools/film/pack.py. */
export class FilmReader {
  header: FilmHeader | null = null
  private count: number
  private bytes = new Uint8Array(1 << 14)
  private filled = 0
  private start = 0 // of the next picture
  private next = 0

  constructor(count: number) {
    this.count = count
  }

  /** The pictures completed by this piece. */
  push(chunk: Uint8Array): { frame: number; data: Uint8Array }[] {
    if (this.filled + chunk.length > this.bytes.length) {
      if (this.header) throw new Error('Film is longer than its header says')
      this.grow(Math.max(this.bytes.length * 2, this.filled + chunk.length))
    }
    this.bytes.set(chunk, this.filled)
    this.filled += chunk.length
    if (!this.header && !this.readHeader()) return []

    const done = []
    const { frames, sizes } = this.header!
    while (this.next < frames.length && this.start + sizes[this.next] <= this.filled) {
      const end = this.start + sizes[this.next]
      done.push({ frame: frames[this.next], data: this.bytes.subarray(this.start, end) })
      this.start = end
      this.next++
    }
    return done
  }

  private readHeader() {
    if (this.filled < 4) return false
    const length = new DataView(this.bytes.buffer).getUint32(0, true)
    if (length > 1 << 20) throw new Error('Not a film')
    if (this.filled < 4 + length) return false
    const head = JSON.parse(new TextDecoder().decode(this.bytes.subarray(4, 4 + length))) as FilmHeader
    const whole = (n: number) => Number.isInteger(n) && n >= 0
    if (
      head.frames?.length !== this.count ||
      head.sizes?.length !== this.count ||
      new Set(head.frames).size !== this.count ||
      !head.frames.every((f) => whole(f) && f < this.count) ||
      !head.sizes.every(whole)
    )
      throw new Error('Film header does not match film.json')
    this.start = 4 + length
    const total = head.sizes.reduce((sum, n) => sum + n, this.start)
    if (this.filled > total) throw new Error('Film is longer than its header says')
    this.grow(total)
    this.header = head
    return true
  }

  private grow(size: number) {
    const bytes = new Uint8Array(size)
    bytes.set(this.bytes.subarray(0, this.filled))
    this.bytes = bytes
  }
}

/** The frame closest to `at` that `has` says is there, or -1. */
export function nearestFrame(has: (frame: number) => boolean, at: number, count: number): number {
  const from = Math.min(Math.max(Math.round(at), 0), count - 1)
  for (let d = 0; d < count; d++) {
    // on a tie the closer side of `at` wins
    const [a, b] = at < from ? [from - d, from + d] : [from + d, from - d]
    if (a >= 0 && a < count && has(a)) return a
    if (b >= 0 && b < count && has(b)) return b
  }
  return -1
}

/** Whole frames only, so the film rests on a real picture and never between two. */
export const frameAt = (scrolled: number, range: number, count: number) =>
  Math.round(clamp01(range > 0 ? scrolled / range : 0) * (count - 1))

export const chapterAt = (frame: number, starts: readonly number[]) => {
  let c = 0
  while (c + 1 < starts.length && frame >= starts[c + 1]) c++
  return c
}

/** A critically damped spring, solved exactly, so a slow frame never makes it overshoot or explode. */
export function glide(s: { at: number; speed: number }, to: number, dt: number, stiffness = 20) {
  const off = s.at - to
  const push = s.speed + stiffness * off
  const decay = Math.exp(-stiffness * dt)
  s.at = to + (off + push * dt) * decay
  s.speed = (s.speed - stiffness * push * dt) * decay
}

const smooth = (t: number) => t * t * (3 - 2 * t)
const out = (t: number) => 1 - (1 - t) ** 3

/**
 * How far a line of a chapter's copy is raised at `frame`, in line heights:
 * 1 waiting below its mask, 0 in place, -1 gone above it.
 */
export function lineRise(frame: number, chapter: number, line: number, starts: readonly number[], count: number) {
  const last = chapter === starts.length - 1
  // the last words are gone before the picture has to match the live shop
  const end = (starts[chapter + 1] ?? count) - (last ? 8 : 0)
  const enter = chapter === 0 ? 1 : clamp01((frame - starts[chapter] - 1 - line * 1.5) / 7)
  const leave = clamp01((frame - (end - 10) - line) / 7)
  return leave > 0 ? -smooth(leave) : 1 - out(enter)
}

/** Streams one film and keeps the pictures around the playhead decoded. */
export class Film {
  /** pictures downloaded so far */
  readonly blobs: (Blob | undefined)[]
  private held = new Map<number, ImageBitmap>()
  private busy = new Set<number>()
  private stop = new AbortController()
  private at = 0
  private count: number
  private keep: number
  private onChange: () => void

  constructor(url: string, count: number, keep: number, onChange: () => void, onFail: () => void) {
    this.count = count
    this.keep = keep
    this.onChange = onChange
    this.blobs = new Array(count)
    // shortcut: a dropped film starts over, ask for the missing range if that proves too slow
    again(() => this.stream(url), () => this.stop.signal.aborted).catch((e) => {
      if (this.stop.signal.aborted) return
      console.warn('Film stopped loading', e)
      // the first coarse pass is enough to tell the story
      if (!this.blobs[0] || !this.blobs[count - 1]) onFail()
    })
  }

  private async stream(url: string) {
    const res = await fetch(url, { signal: this.stop.signal })
    if (!res.ok || !res.body) throw new Error(`Film: ${res.status}`)
    const reader = new FilmReader(this.count)
    const pieces = res.body.getReader()
    let got = 0
    for (;;) {
      const { done, value } = await pieces.read()
      if (done) break
      for (const { frame, data } of reader.push(value)) {
        this.blobs[frame] ??= new Blob([data as Uint8Array<ArrayBuffer>], { type: 'image/webp' })
        got++
      }
      this.fill()
    }
    if (got < this.count) throw new Error('Film was cut short')
  }

  /** Moves the decode window to `at`, a little ahead in the direction of travel. */
  seek(at: number, speed: number) {
    this.at = at + Math.max(-this.keep / 3, Math.min(this.keep / 3, speed * 0.12))
    this.fill()
  }

  private fill() {
    const far = (f: number) => Math.abs(f - this.at)
    for (const [frame, bitmap] of this.held) {
      // one always stays, so there is something to draw after a long jump
      if (far(frame) <= this.keep / 2 + 2 || this.held.size === 1) continue
      bitmap.close()
      this.held.delete(frame)
    }
    while (this.busy.size < 4) {
      const want = nearestFrame((f) => !!this.blobs[f] && !this.held.has(f) && !this.busy.has(f), this.at, this.count)
      if (want < 0 || (far(want) > this.keep / 2 && this.held.size + this.busy.size > 0)) return
      this.decode(want)
    }
  }

  private decode(frame: number) {
    this.busy.add(frame)
    createImageBitmap(this.blobs[frame]!)
      .then((bitmap) => {
        if (this.stop.signal.aborted) bitmap.close()
        else this.held.set(frame, bitmap)
      })
      .catch(() => (this.blobs[frame] = undefined)) // a broken picture: its neighbours stand in
      .finally(() => {
        this.busy.delete(frame)
        if (this.stop.signal.aborted) return
        this.fill()
        this.onChange()
      })
  }

  /** The decoded picture closest to `at`, or -1. */
  nearest(at: number) {
    return nearestFrame((f) => this.held.has(f), at, this.count)
  }

  get(frame: number) {
    return this.held.get(frame)
  }

  close() {
    this.stop.abort()
    for (const bitmap of this.held.values()) bitmap.close()
    this.held.clear()
  }
}
