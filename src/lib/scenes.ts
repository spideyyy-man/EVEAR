import { createStore, useStore } from './store'
import { scrollToImmediate, scrollToTarget } from './smoothScroll'

/**
 * 10-beat continuous narrative sharing one persistent WebGL stage,
 * followed by the editorial store below (#shop).
 */
export type Scene = {
  id: string
  num: number
  act: 'I' | 'II' | 'III' | 'IV'
  name: string
  height: number // in svh units
  bg: string
  baseHex: string
}

/**
 * The colour journey: ink, a dye bath, the made garment, then the rooms it lives in.
 * Every colour keeps #A5A8B0 body text above 4.5:1.
 */
export const SCENE_BG = [
  '#0B0E1A', // 0 opening: ink
  '#141B3D', // 1 logo: ink turning blue
  '#1B2A6B', // 2 weaving: indigo dye bath
  '#5A1628', // 3 fabric: madder
  '#35281A', // 4 formation: walnut
  '#5C2D1F', // 5 presentation: warm clay
  '#27392A', // 6 collection: moss
  '#4A3313', // 7 entrance: bronze dusk
  '#12343B', // 8 showroom: petrol
  '#2E1633', // 9 ending: aubergine night
] as const

export const SCENES: Scene[] = [
  { id: 'opening', num: 1, act: 'I', name: 'Story opening', height: 2.4, bg: SCENE_BG[0], baseHex: SCENE_BG[0] },
  { id: 'logo', num: 2, act: 'I', name: 'EVER logo', height: 2.4, bg: SCENE_BG[1], baseHex: SCENE_BG[1] },
  { id: 'weaving', num: 3, act: 'II', name: 'Thread & weaving', height: 2.8, bg: SCENE_BG[2], baseHex: SCENE_BG[2] },
  { id: 'fabric', num: 4, act: 'II', name: 'Fabric reveal', height: 2.4, bg: SCENE_BG[3], baseHex: SCENE_BG[3] },
  { id: 'formation', num: 5, act: 'II', name: 'Shirt formation', height: 2.8, bg: SCENE_BG[4], baseHex: SCENE_BG[4] },
  { id: 'presentation', num: 6, act: 'II', name: 'Shirt presentation', height: 2.2, bg: SCENE_BG[5], baseHex: SCENE_BG[5] },
  { id: 'collection', num: 7, act: 'III', name: 'Collection arrival', height: 2.6, bg: SCENE_BG[6], baseHex: SCENE_BG[6] },
  { id: 'entrance', num: 8, act: 'IV', name: 'Store entrance', height: 2.2, bg: SCENE_BG[7], baseHex: SCENE_BG[7] },
  { id: 'showroom', num: 9, act: 'IV', name: '3D showroom', height: 2.8, bg: SCENE_BG[8], baseHex: SCENE_BG[8] },
  { id: 'ending', num: 10, act: 'IV', name: 'Final ending', height: 2.2, bg: SCENE_BG[9], baseHex: SCENE_BG[9] },
]

export const CINEMATIC_COUNT = SCENES.length

export const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1)

/**
 * Deterministic cubic-bezier solver (Newton-Raphson + bisection fallback).
 */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx

  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by

  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t
  const sampleDerivX = (t: number) => (3 * ax * t + 2 * bx) * t + cx

  const solveX = (x: number) => {
    let t = x
    for (let i = 0; i < 8; i++) {
      const err = sampleX(t) - x
      if (Math.abs(err) < 1e-6) return t
      const d = sampleDerivX(t)
      if (Math.abs(d) < 1e-6) break
      t -= err / d
    }
    let lo = 0
    let hi = 1
    t = x
    for (let i = 0; i < 16; i++) {
      const val = sampleX(t)
      if (Math.abs(val - x) < 1e-6) return t
      if (x > val) lo = t
      else hi = t
      t = (lo + hi) * 0.5
    }
    return t
  }

  return (x: number): number => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    return sampleY(solveX(x))
  }
}

/** Camera & 3D object motion: cubic-bezier(0.22, 1, 0.36, 1) */
export const easeCamera = cubicBezier(0.22, 1, 0.36, 1)

/** Text & UI motion: cubic-bezier(0.4, 0, 0.2, 1) */
export const easeText = cubicBezier(0.4, 0, 0.2, 1)

/** Mutable scroll state read inside the render loop (never triggers React). */
export const view = {
  t: 0, // 0..1 over the whole cinematic
  index: 0, // active scene index 0..9
  local: 0, // 0..1 inside the active scene
  progress: 0, // continuous deterministic float 0..10
  velocity: 0,
  sweep: 0,
}

export const uiStore = createStore<{ index: number; memoryReady: boolean }>({
  index: 0,
  memoryReady: false,
})

export const useSceneIndex = () => useStore(uiStore, (s) => s.index)
export const useMemoryReady = () => useStore(uiStore, (s) => s.memoryReady)

export type ShowroomState =
  | 'SHOWROOM_OVERVIEW'
  | 'GARMENT_HOVER'
  | 'GARMENT_SELECTED'
  | 'GARMENT_INSPECTION'
  | 'PRODUCT_OPTIONS'
  | 'CART_FEEDBACK'

export type ScreenCoord = { x: number; y: number }

export type GarmentScreenCoord = {
  x: number
  y: number
  visible: boolean
}

export type StageState = {
  showroomState: ShowroomState
  hover: string | null
  hoverScreen: ScreenCoord | null
  selected: string | null
  color: number
  size: string
  focus: string | null
  reset: number
}

export const stageStore = createStore<StageState>({
  showroomState: 'SHOWROOM_OVERVIEW',
  hover: null,
  hoverScreen: null,
  selected: null,
  color: 0,
  size: 'M',
  focus: null,
  reset: 0,
})

export const useStage = <S,>(select: (s: StageState) => S) => useStore(stageStore, select)

const garmentScreenCoords: Record<string, GarmentScreenCoord> = {}

export function setGarmentScreenCoord(slug: string, coord: GarmentScreenCoord) {
  garmentScreenCoords[slug] = coord
}

export function getGarmentScreenCoords(): Record<string, GarmentScreenCoord> {
  const out: Record<string, GarmentScreenCoord> = {}
  for (const [k, v] of Object.entries(garmentScreenCoords)) {
    out[k] = { ...v }
  }
  return out
}

let hoverExitTimer: number | null = null

export function cancelShowroomHoverClear() {
  if (hoverExitTimer !== null) {
    window.clearTimeout(hoverExitTimer)
    hoverExitTimer = null
  }
}

export function setShowroomHover(slug: string, screen?: ScreenCoord | null) {
  cancelShowroomHoverClear()
  const cur = stageStore.get()
  if (cur.focus !== null) return
  const nextScreen = screen ?? cur.hoverScreen
  if (
    cur.hover !== slug ||
    cur.showroomState !== 'GARMENT_HOVER' ||
    (screen &&
      (!cur.hoverScreen ||
        Math.abs(cur.hoverScreen.x - screen.x) > 1 ||
        Math.abs(cur.hoverScreen.y - screen.y) > 1))
  ) {
    stageStore.set({
      hover: slug,
      hoverScreen: nextScreen,
      showroomState: 'GARMENT_HOVER',
    })
  }
  if (typeof document !== 'undefined') document.body.style.cursor = 'pointer'
}

export function clearShowroomHoverNow() {
  cancelShowroomHoverClear()
  const cur = stageStore.get()
  const nextState = cur.showroomState === 'GARMENT_HOVER' ? 'SHOWROOM_OVERVIEW' : cur.showroomState
  if (cur.hover !== null || cur.hoverScreen !== null || cur.showroomState !== nextState) {
    stageStore.set({
      hover: null,
      hoverScreen: null,
      showroomState: nextState,
    })
  }
  if (typeof document !== 'undefined' && document.body.style.cursor === 'pointer') {
    document.body.style.cursor = ''
  }
}

export function scheduleShowroomHoverClear(slug?: string, delay = 50) {
  cancelShowroomHoverClear()
  hoverExitTimer = window.setTimeout(() => {
    hoverExitTimer = null
    const cur = stageStore.get()
    if (slug && cur.hover !== slug) return
    clearShowroomHoverNow()
  }, delay)
}

export function resetShowroom() {
  cancelShowroomHoverClear()
  const cur = stageStore.get()
  stageStore.set({
    showroomState: 'SHOWROOM_OVERVIEW',
    hover: null,
    hoverScreen: null,
    selected: null,
    focus: null,
    reset: cur.reset + 1,
  })
  if (typeof document !== 'undefined') document.body.style.cursor = ''
}

const SHOWROOM_DEFAULT_COLOR: Record<string, number> = {
  'the-quiet-one': 0,
  'paper-thread': 1,
  'the-negative-space': 2,
  'second-skin': 1,
  'field-study': 0,
  'the-symbol': 0,
}

export function selectShowroomGarment(slug: string, initialColor?: number) {
  cancelShowroomHoverClear()
  const color = initialColor ?? SHOWROOM_DEFAULT_COLOR[slug] ?? 0
  stageStore.set({
    selected: slug,
    focus: slug,
    color,
    size: 'M',
    hover: null,
    hoverScreen: null,
    showroomState: 'GARMENT_SELECTED',
  })
  if (typeof document !== 'undefined') document.body.style.cursor = ''
}

let rafId = 0
let lastIndex = -1
let lastMemoryReady = false
let progressEl: HTMLElement | null = null
let lastProgressBar = -1

type Box = { top: number; height: number }
let sections: HTMLElement[] = []
let copyNodes: HTMLElement[] = []
let hudEl: HTMLElement | null = null
let boxes: Box[] = []
let cacheTop = 0
let cacheVh = 0
let cacheWidth = 0

function measureLayout(): boolean {
  const el = document.getElementById('cinematic')
  const hud = document.getElementById('cinematic-hud')
  if (!el || !hud) return false
  sections = Array.from(el.querySelectorAll<HTMLElement>(':scope > section'))
  copyNodes = Array.from(hud.querySelectorAll<HTMLElement>(':scope > [data-scene-copy]'))
  if (sections.length !== CINEMATIC_COUNT || copyNodes.length !== CINEMATIC_COUNT) return false
  hudEl = hud
  const base = el.getBoundingClientRect().top + window.scrollY
  boxes = sections.map((s) => {
    const r = s.getBoundingClientRect()
    return { top: r.top + window.scrollY - base, height: r.height }
  })
  cacheTop = base
  cacheVh = window.innerHeight
  cacheWidth = window.innerWidth
  return true
}

/**
 * Computes strictly non-overlapping DOM copy opacity + Y offset for scene `i`.
 * - Scene 01 (i=0): opacity 1 at 0.00..0.52, exits 0.52..0.70 -> 0
 * - Scene 02 (i=1): enters 0.22..0.32, holds 0.32..0.62, exits 0.62..0.72 -> 0
 * - Scene 07 (i=6): enters 0.14..0.24, holds 0.24..0.86, exits 0.86..0.94 -> 0
 * - Scene 08 (i=7): enters 0.12..0.20, holds 0.20..0.72, exits 0.72..0.82 -> 0
 * - Scene 09 (i=8): enters 0.04..0.16, holds 0.16..0.84, exits 0.84..0.94 -> 0
 * - Scene 10 (i=9): enters 0.14..0.28, holds 1.00 through local 1.00 (hides via inShop)
 * - Other scenes (i>=2): enters 0.14..0.28, holds 0.28..0.72, exits 0.72..0.84 -> 0
 */
function computeCopyTransform(i: number, activeIndex: number, local: number) {
  if (i !== activeIndex) {
    return { opacity: 0, y: i < activeIndex ? -10 : 10 }
  }

  if (i === 0) {
    if (local <= 0.52) return { opacity: 1, y: 0 }
    if (local < 0.7) {
      const k = easeText((local - 0.52) / 0.18)
      return { opacity: 1 - k, y: -10 * k }
    }
    return { opacity: 0, y: -10 }
  }

  if (i === 8 && stageStore.get().focus !== null && local < 0.96) {
    return { opacity: 1, y: 0 }
  }

  if (i === 9) {
    if (local < 0.14) return { opacity: 0, y: 10 }
    if (local < 0.28) {
      const k = easeText((local - 0.14) / 0.14)
      return { opacity: k, y: 10 * (1 - k) }
    }
    return { opacity: 1, y: 0 }
  }

  const enterStart = i === 1 ? 0.22 : i === 7 ? 0.12 : i === 8 ? 0.04 : 0.14
  const enterEnd =
    i === 1 ? 0.32 : i === 6 ? 0.24 : i === 7 ? 0.2 : i === 8 ? 0.16 : 0.28
  const exitStart = i === 1 ? 0.62 : i === 6 ? 0.86 : i === 8 ? 0.84 : 0.72
  const exitEnd =
    i === 1 ? 0.72 : i === 6 ? 0.94 : i === 7 ? 0.82 : i === 8 ? 0.94 : 0.84

  if (local < enterStart) return { opacity: 0, y: 10 }
  if (local < enterEnd) {
    const k = easeText((local - enterStart) / (enterEnd - enterStart))
    return { opacity: k, y: 10 * (1 - k) }
  }
  if (local <= exitStart) return { opacity: 1, y: 0 }
  if (local < exitEnd) {
    const k = easeText((local - exitStart) / (exitEnd - exitStart))
    return { opacity: 1 - k, y: -10 * k }
  }
  return { opacity: 0, y: -10 }
}

function applyCopyTransforms(activeIndex: number, local: number, _progress: number) {
  if (hudEl) {
    hudEl.style.opacity = '1'
    hudEl.style.visibility = 'inherit'
  }
  for (let i = 0; i < copyNodes.length; i++) {
    const node = copyNodes[i]
    if (!node) continue
    const { opacity, y } = computeCopyTransform(i, activeIndex, local)
    const visible = opacity > 0.001
    node.style.opacity = visible ? opacity.toFixed(4) : '0'
    node.style.visibility = visible ? 'inherit' : 'hidden'
    node.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`
  }
}

export type EverDebug = {
  index: number
  local: number
  progress: number
  sceneId: string
  scrollY: number
  sceneTops: number[]
  scrollToSceneProgress: (sceneIndex: number, localProgress: number) => EverDebug
  getShowroomState: () => {
    showroomState: ShowroomState
    hover: string | null
    selected: string | null
    color: number
    size: string
    focus: string | null
    hoverScreen: ScreenCoord | null
  }
  getGarmentScreenCoords: () => Record<string, GarmentScreenCoord>
}

declare global {
  interface Window {
    __EVER_DEBUG__?: EverDebug
  }
}

function getShowroomDebugState() {
  const s = stageStore.get()
  return {
    showroomState: s.showroomState,
    hover: s.hover,
    selected: s.selected,
    color: s.color,
    size: s.size,
    focus: s.focus,
    hoverScreen: s.hoverScreen ? { ...s.hoverScreen } : null,
  }
}

function syncDebug(scrollY: number) {
  if (typeof window === 'undefined') return
  const sceneTops = boxes.map((b) => Math.round(cacheTop + b.top))
  const sceneId = SCENES[view.index]?.id ?? 'opening'

  if (!window.__EVER_DEBUG__) {
    window.__EVER_DEBUG__ = {
      index: view.index,
      local: view.local,
      progress: view.progress,
      sceneId,
      scrollY,
      sceneTops,
      scrollToSceneProgress,
      getShowroomState: getShowroomDebugState,
      getGarmentScreenCoords,
    }
  } else {
    window.__EVER_DEBUG__.index = view.index
    window.__EVER_DEBUG__.local = view.local
    window.__EVER_DEBUG__.progress = view.progress
    window.__EVER_DEBUG__.sceneId = sceneId
    window.__EVER_DEBUG__.scrollY = scrollY
    window.__EVER_DEBUG__.sceneTops = sceneTops
  }
}

export function readScroll() {
  if (
    boxes.length !== CINEMATIC_COUNT ||
    cacheVh !== window.innerHeight ||
    cacheWidth !== window.innerWidth ||
    !sections[0]?.isConnected
  ) {
    if (!measureLayout()) return
  }

  const vh = cacheVh
  const lastBox = boxes[boxes.length - 1]
  const maxCinematicY = lastBox.top + Math.max(1, lastBox.height - vh)
  const y = Math.min(Math.max(window.scrollY - cacheTop, 0), maxCinematicY)

  let index = 0
  let local = 0
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i]
    if (i < boxes.length - 1) {
      const nextTop = boxes[i + 1].top
      if (y < nextTop) {
        index = i
        local = clamp01((y - b.top) / Math.max(1, nextTop - b.top))
        break
      }
    } else {
      index = i
      const span = Math.max(1, b.height - vh)
      local = clamp01((y - b.top) / span)
    }
  }

  const progress = index + local
  const t = clamp01(progress / CINEMATIC_COUNT)

  view.velocity = t - view.t
  view.t = t
  view.index = index
  view.local = local
  view.progress = progress
  view.sweep = t * 6

  const bar = progressEl ?? (progressEl = document.querySelector('[data-progress]'))
  const progressBarVal = Math.round(t * 1000) / 1000
  if (bar && progressBarVal !== lastProgressBar) {
    lastProgressBar = progressBarVal
    bar.style.setProperty('--evear-progress', String(progressBarVal))
  }

  applyCopyTransforms(index, local, progress)
  syncDebug(window.scrollY)

  const memoryReady = progress >= 8.98
  if (index !== lastIndex || memoryReady !== lastMemoryReady) {
    lastIndex = index
    lastMemoryReady = memoryReady
    uiStore.set({ index, memoryReady })
  }
}

export function scrollToSceneProgress(sceneIndex: number, localProgress: number): EverDebug {
  if (boxes.length !== CINEMATIC_COUNT || !sections[0]?.isConnected) {
    measureLayout()
  }
  const si = Math.min(Math.max(Math.floor(sceneIndex), 0), CINEMATIC_COUNT - 1)
  const lp = clamp01(localProgress)
  const b = boxes[si]
  if (b) {
    const span =
      si < CINEMATIC_COUNT - 1
        ? Math.max(1, boxes[si + 1].top - b.top)
        : Math.max(1, b.height - (cacheVh || window.innerHeight))
    const targetY = cacheTop + b.top + lp * span
    scrollToImmediate(targetY)
  }
  readScroll()
  return window.__EVER_DEBUG__!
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
