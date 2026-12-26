import { useEffect, useRef, useState, type CSSProperties } from 'react'
import film from '../assets/film/film.json'
import tallUrl from '../assets/film/tall.bin?url'
import wideUrl from '../assets/film/wide.bin?url'
import { Film as Reel, chapterAt, filmStore, frameAt, glide, lineRise } from '../lib/film'
import { ReloadNote } from './ErrorBoundary'

const { count, starts, shade } = film
const posters = import.meta.glob<string>('../assets/film/*.webp', { eager: true, import: 'default', query: '?url' })

type Chapter = { id: string; title: string; line?: string; dye: string; at: string }

/** `dye` colours the progress thread. `at` is where the words stand. */
const CHAPTERS: Chapter[] = [
  { id: 'thread', title: 'EVER', line: 'A shirt starts as one thread.', dye: '#C9AD82', at: 'left-0 bottom-0 items-start' },
  { id: 'loom', title: 'Over, under', dye: '#8FA6D9', at: 'right-0 top-[22%] items-end text-right max-md:top-[14%]' },
  { id: 'cloth', title: 'Cloth', dye: '#D9896F', at: 'left-0 bottom-0 items-start' },
  { id: 'sewn', title: 'Cut, then sewn', dye: '#D8B45C', at: 'inset-x-0 bottom-0 items-center text-center' },
  { id: 'shirt', title: 'One shirt', dye: '#9DBB8E', at: 'right-0 top-[14%] items-end text-right max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:right-auto max-md:items-start max-md:text-left' },
  { id: 'shop', title: 'Come in', dye: '#7FB6BF', at: 'right-0 bottom-0 items-end text-right' },
]

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The live shop is drawing, or has said that it cannot. */
function shopReady() {
  const canvas = document.querySelector('#collection .shop-in')
  if (canvas) return canvas.getAnimations().every((a) => a.playState === 'finished')
  return !!document.querySelector('#collection [role="alert"]')
}

export function Film() {
  const track = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const screen = useRef<HTMLCanvasElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  const thread = useRef<HTMLDivElement>(null)
  const [stills, setStills] = useState(still)
  const [failed, setFailed] = useState(false)
  const [chapter, setChapter] = useState(0)

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onMotion = () => setStills(motion.matches)
    motion.addEventListener('change', onMotion)
    return () => motion.removeEventListener('change', onMotion)
  }, [])

  useEffect(() => {
    const canvas = screen.current!
    const ctx = canvas.getContext('2d', { alpha: false })!
    const blocks = [...copy.current!.children] as HTMLElement[]
    const lines = blocks.map((b) => [...b.querySelectorAll<HTMLElement>('[data-line]')])
    const wound = [...thread.current!.children] as HTMLElement[]
    const portrait = window.matchMedia('(max-aspect-ratio: 3/4)')
    const plain = stills || failed

    const playhead = { at: 0, speed: 0 }
    let cover = 1 // how much of the film still hides the shop behind it
    let raf = 0
    let last = 0
    let drawn = ''
    let shaded = 0
    let seen = 0 // the frame that words, header and thread go by
    let reel: Reel | null = null

    const measure = () => {
      const scrolled = -track.current!.getBoundingClientRect().top
      const height = stage.current!.offsetHeight
      const range = track.current!.offsetHeight - height
      return { scrolled, range, height, to: frameAt(scrolled, range, count) }
    }

    const shades = () => shade[portrait.matches ? 'tall' : 'wide']
    const load = () => {
      blocks.forEach((block, c) => tone(block, shades().words[c]))
      shaded = 0
      reel?.close()
      drawn = ''
      reel = plain ? null : new Reel(portrait.matches ? tallUrl : wideUrl, count, portrait.matches ? 20 : 28, wake, () => setFailed(true))
    }

    /** Fits the picture to the stage, and by the last frame to the live shop's own box. */
    const draw = (height: number) => {
      if (!reel) return
      const under = Math.min(Math.floor(playhead.at), count - 1)
      const part = playhead.at - under
      const a = reel.get(under)
      const b = reel.get(under + 1)
      // two real neighbours melt into one another; across a wider gap that would show double
      const pair = a && b && part > 0.02 && part < 0.98
      const frame = pair ? under : reel.nearest(playhead.at)
      const picture = pair ? a : reel.get(frame)
      if (!picture) return
      // after a violent flick the picture can trail; the words then wait for it
      if (Math.abs(frame - playhead.at) > 8) seen = frame
      const key = `${frame}:${pair ? part.toFixed(2) : 1}:${canvas.width}:${canvas.height}`
      if (key === drawn) return
      drawn = key

      const shop = document.getElementById('collection')?.offsetHeight ?? height
      const arriving = Math.max(0, Math.min(1, (playhead.at - starts[5]) / (count - 1 - starts[5])))
      const box = (canvas.height / height) * (height + (shop - height) * arriving)
      const scale = Math.max(canvas.width / picture.width, box / picture.height)
      const w = picture.width * scale
      const h = picture.height * scale
      const x = (canvas.width - w) / 2
      const y = (box - h) / 2
      ctx.drawImage(picture, x, y, w, h)
      if (pair) {
        ctx.globalAlpha = part
        ctx.drawImage(b, x, y, w, h)
        ctx.globalAlpha = 1
      }
      canvas.style.opacity = '1'
    }

    const words = () => {
      blocks.forEach((block, c) => {
        let shown = 0
        lines[c].forEach((line, i) => {
          const rise = lineRise(seen, c, i, starts, count)
          line.style.transform = stills ? '' : `translate3d(0,${(rise * 112).toFixed(2)}%,0)`
          shown = Math.max(shown, 1 - Math.abs(rise))
        })
        if (stills) {
          block.style.opacity = shown > 0.5 ? '1' : '0' // reduced motion: words fade where they stand
          block.style.setProperty('--shown', '1')
          return
        }
        block.style.setProperty('--shown', shown.toFixed(3))
      })
      wound.forEach((segment, c) => {
        const end = starts[c + 1] ?? count - 1
        const done = Math.max(0, Math.min(1, (seen - starts[c]) / (end - starts[c])))
        segment.style.transform = `scaleX(${done.toFixed(4)})`
      })
    }

    /** pale or ink type, and how much shade it needs, as measured on the pictures by pack.py */
    const tone = (el: HTMLElement, value: number) => {
      el.dataset.tone = value < 0 ? 'ink' : 'pale'
      el.style.setProperty('--need', String(Math.abs(value)))
    }
    const header = (passed: boolean) => {
      const value = shades().header[Math.round(seen)]
      // the live shop can turn any way, so its shade never thins out
      const next = passed ? Math.sign(value) * Math.max(Math.abs(value), 0.55) : value
      if (next !== shaded) tone(document.documentElement, (shaded = next))
    }

    const tick = (now: number) => {
      raf = 0
      if (!stage.current!.offsetHeight) return // another page is open; the film keeps its place
      const dt = Math.min((now - (last || now - 16)) / 1000, 0.1)
      last = now
      const { scrolled, range, height, to } = measure()

      if (plain) playhead.at = to
      else glide(playhead, to, dt)
      const resting = Math.abs(playhead.at - to) < 0.01 && Math.abs(playhead.speed) < 0.05
      if (resting) Object.assign(playhead, { at: to, speed: 0 })

      reel?.seek(playhead.at, playhead.speed)
      seen = playhead.at
      draw(height)
      words()

      const c = chapterAt(seen, starts)
      const passed = scrolled >= range - 2
      header(passed)
      // the film clears once its last frame stands exactly on the shop; coming back it is whole
      // again before the shop, pinned for half a screen, can slide away under it
      const open = passed && count - 1 - playhead.at < 0.5 && (cover < 1 || shopReady())
      if (open) cover = Math.max(0, cover - dt / 0.7)
      else if (!passed) cover = Math.min(1, Math.max(cover + dt / 0.5, (range - scrolled) / (window.innerHeight * 0.4)))
      const box = stage.current!
      box.style.opacity = String(cover * cover * (3 - 2 * cover))
      box.style.pointerEvents = passed && cover < 1 ? 'none' : 'auto'

      const was = filmStore.get()
      if (was.chapter !== c || was.passed !== passed || was.open !== (cover === 0)) {
        filmStore.set({ chapter: c, passed, open: cover === 0 })
        setChapter(c)
        document.documentElement.style.setProperty('--dye', CHAPTERS[c].dye)
      }

      // waiting at the end for the shop keeps looking; anything else still sleeps
      if (!resting || (passed ? cover > 0 && scrolled < range + height : cover < 1)) wake()
      else last = 0
    }

    const wake = () => {
      if (!raf) raf = requestAnimationFrame(tick)
    }

    const resize = () => {
      if (!canvas.clientWidth) return
      const dpr = Math.min(window.devicePixelRatio, 2)
      canvas.width = Math.round(canvas.clientWidth * dpr)
      canvas.height = Math.round(canvas.clientHeight * dpr)
      ctx.imageSmoothingQuality = 'high'
      drawn = ''
      if (reel) draw(stage.current!.offsetHeight) // in this same frame, so a resize never flashes black
      wake()
    }

    // a reload in the middle of the page starts there instead of racing through the film
    playhead.at = measure().to
    canvas.style.opacity = '0'
    load()
    const size = new ResizeObserver(resize)
    size.observe(canvas)
    window.addEventListener('scroll', wake, { passive: true })
    portrait.addEventListener('change', load)
    wake()
    return () => {
      cancelAnimationFrame(raf)
      raf = -1 // a decode that lands late must not wake it
      reel?.close()
      size.disconnect()
      window.removeEventListener('scroll', wake)
      portrait.removeEventListener('change', load)
    }
  }, [stills, failed])

  const plain = stills || failed
  return (
    <>
      {/* wound on as the story goes, each chapter in its own dye */}
      <div ref={thread} className="film-thread" aria-hidden>
        {CHAPTERS.map((c) => (
          <span key={c.id} style={{ background: c.dye }} />
        ))}
      </div>

      <section
        ref={track}
        id="cinematic"
        aria-label="How the shirt is made"
        className="pointer-events-none relative z-10"
        style={{ height: `calc(100lvh + ${stills ? CHAPTERS.length * 90 : Math.round(count * 3.4)}svh)` }}
      >
        <div ref={stage} className="film sticky top-0 h-lvh overflow-hidden bg-[#0D0F14]">
          {CHAPTERS.map(
            (c, i) =>
              // the first picture always waits under the film; the others only stand in for it
              (i === 0 || plain) && (
                <picture key={c.id}>
                  <source media="(max-aspect-ratio: 3/4)" srcSet={posters[`../assets/film/${c.id}-tall.webp`]} />
                  <img
                    src={posters[`../assets/film/${c.id}-wide.webp`]}
                    alt=""
                    className="film-still"
                    data-on={i === 0 || i <= chapter || undefined}
                    fetchPriority={i === 0 ? 'high' : undefined}
                  />
                </picture>
              ),
          )}
          <canvas ref={screen} aria-hidden className="absolute inset-0 h-full w-full" hidden={plain} />

          <div ref={copy} className="film-copy">
            {CHAPTERS.map((c, i) => {
              const Title = i === 0 ? 'h1' : 'h2'
              return (
                <div key={c.id} className={`film-words ${c.at}`} style={{ '--dye': c.dye } as CSSProperties}>
                  <Title className={i === 0 ? 'film-name' : 'film-title'}>
                    <span data-line>{c.title}</span>
                  </Title>
                  {c.line && (
                    <p className="film-line">
                      <span data-line>{c.line}</span>
                    </p>
                  )}
                </div>
              )
            })}
          </div>

          {failed && (
            <div role="alert" className="absolute inset-x-6 top-24 bg-[#111318] p-6 md:left-auto md:right-16 md:w-[320px]">
              <ReloadNote>The film did not load. You can still read on.</ReloadNote>
            </div>
          )}
        </div>
      </section>
    </>
  )
}
