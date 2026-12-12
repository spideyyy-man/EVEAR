import { createStore, useStore } from './store'
import { scrollToTarget } from './smoothScroll'

/**
 * The narrative is made of 15 scenes. Scenes 01–14 are cinematic and share
 * one persistent WebGL stage. Scene 15 is the light-coloured store.
 */
export type Scene = {
  id: number
  act: 'I' | 'II' | 'III' | 'IV'
  name: string
  height: number // in viewport heights
}

export const SCENES: Scene[] = [
  { id: 1, act: 'I', name: 'The Birth of Evear', height: 2.4 },
  { id: 2, act: 'I', name: 'Inside the Letter', height: 2.4 },
  { id: 3, act: 'I', name: 'The Meaning of Evear', height: 2.6 },
  // scenes 04–06 carry the whole thread-to-shirt story, so they get more
  // scroll room: the visitor needs time to see each thread join
  { id: 4, act: 'II', name: 'The Thread', height: 2.9 },
  { id: 5, act: 'II', name: 'Fabric Comes Alive', height: 2.6 },
  { id: 6, act: 'II', name: 'The Shirt Takes Shape', height: 2.6 },
  { id: 7, act: 'II', name: 'Every Detail Matters', height: 2.4 },
  { id: 8, act: 'II', name: 'The Human Element', height: 2.4 },
  { id: 9, act: 'III', name: 'More Than Clothing', height: 2.4 },
  { id: 10, act: 'III', name: 'Different Perspectives', height: 2.4 },
  { id: 11, act: 'III', name: 'The Evear Collection', height: 2.6 },
  { id: 12, act: 'III', name: 'Your Choice', height: 2.4 },
  { id: 13, act: 'IV', name: 'Enter Evear', height: 2.6 },
  { id: 14, act: 'IV', name: 'The Showroom', height: 2.8 },
  { id: 15, act: 'IV', name: 'The Memory', height: 2.9 },
]

export const CINEMATIC_COUNT = SCENES.length

/** Mutable scroll state read inside the render loop (never triggers React). */
export const view = {
  t: 0, // 0..1 over the whole cinematic
  index: 0, // active scene index
  local: 0, // 0..1 inside the active scene
  velocity: 0,
  sweep: 0, // permanent slow forward motion, for continuity
}

/**
 * Discrete scroll state, for UI that must re-render. It changes only when the
 * scene changes: a per-frame React update here would re-render the whole story
 * on every wheel tick, which is the main cause of a rough scroll.
 * The progress line reads the CSS variable instead.
 */
export const uiStore = createStore<{ index: number; entered: boolean }>({
  index: 0,
  entered: false,
})

export const useSceneIndex = () => useStore(uiStore, (s) => s.index)
export const useEntered = () => useStore(uiStore, (s) => s.entered)

/**
 * Shared interaction state for the 3D stage.
 *   hover    the garment under the pointer (or keyboard focus)
 *   selected the garment the visitor last chose
 *   color    the colourway index shown in scene 12 and the product dialog
 *   focus    the garment the showroom camera is moving towards
 *   reset    a counter, bumped to send the showroom camera home
 */
export type StageState = {
  hover: string | null
  selected: string
  color: number
  focus: string | null
  reset: number
}

export const stageStore = createStore<StageState>({
  hover: null,
  selected: 'the-quiet-one',
  color: 0,
  focus: null,
  reset: 0,
})

export const useStage = <S,>(select: (s: StageState) => S) => useStore(stageStore, select)

let rafId = 0
let lastIndex = 0

let sections: HTMLElement[] = []

/**
 * The scenes are not the same height, so the active scene must come from the
 * real section geometry. A uniform division puts the text of one scene over
 * the camera move of another.
 */
function measure() {
  const el = document.getElementById('cinematic')
  if (!el) return null
  if (sections.length !== CINEMATIC_COUNT || !sections[0]?.isConnected) {
    sections = Array.from(el.querySelectorAll<HTMLElement>(':scope > section'))
  }
  return { el, vh: window.innerHeight }
}

export function readScroll() {
  const m = measure()
  if (!m) return
  const { el, vh } = m
  const total = el.offsetHeight - vh
  const top = el.getBoundingClientRect().top
  const y = Math.min(Math.max(-top, 0), Math.max(total, 1))
  const t = total > 0 ? y / total : 0

  let index = 0
  let local = 0
  if (sections.length === 0) {
    const raw = t * CINEMATIC_COUNT
    index = Math.min(Math.floor(raw), CINEMATIC_COUNT - 1)
    local = Math.min(raw - index, 1)
  }
  for (let i = 0; i < sections.length; i++) {
    const s = sections[i]
    const start = s.offsetTop
    const span = Math.max(s.offsetHeight - vh, 1)
    if (y < start + s.offsetHeight || i === sections.length - 1) {
      index = i
      local = Math.min(Math.max((y - start) / span, 0), 1)
      break
    }
  }

  view.velocity = t - view.t
  view.t = t
  view.index = index
  view.local = local
  view.sweep = t * 6

  // The thin progress line follows the page without a React render.
  document.documentElement.style.setProperty('--evear-progress', String(t))

  if (index !== lastIndex) {
    lastIndex = index
    uiStore.set({ index })
  }
  if (t > 0.055 && !uiStore.get().entered) uiStore.set({ entered: true })
}

export function scheduleScrollRead() {
  if (rafId) return
  rafId = requestAnimationFrame(() => {
    rafId = 0
    readScroll()
  })
}

export function scrollToScene(id: number, smooth = true) {
  const el = document.getElementById(`scene-${id}`)
  if (!el) return
  if (smooth) {
    scrollToTarget(el)
    return
  }
  window.scrollTo({ top: el.offsetTop, behavior: 'auto' })
}
