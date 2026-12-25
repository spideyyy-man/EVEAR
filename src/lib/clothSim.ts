import type { Fabric } from './fabrics.ts'

export const COLS = 46
export const ROWS = 36
export const CLOTH_W = 3
export const CLOTH_H = 2.3
/** the rail is narrower than the cloth, so the spare width falls into folds */
const GATHER = 0.8
const PIN_EVERY = 5
const STEP = 1 / 120

export type Vec3 = { x: number; y: number; z: number }

/**
 * Verlet cloth hanging from a rail. y = 0 is the rail, the hem hangs below.
 * Typed arrays and no allocation per step: this runs twice a frame on phones.
 */
export function createClothSim(fabric: Fabric) {
  const n = COLS * ROWS
  const pos = new Float32Array(n * 3)
  const prev = new Float32Array(n * 3)
  const pinned = new Uint8Array(n)
  const a: number[] = []
  const b: number[] = []
  const rest: number[] = []
  const kind: number[] = [] // 0 thread, 1 shear, 2 bend

  const dx = CLOTH_W / (COLS - 1)
  const dy = CLOTH_H / (ROWS - 1)
  const at = (c: number, r: number) => r * COLS + c
  const link = (p: number, q: number, len: number, k: number) => {
    a.push(p)
    b.push(q)
    rest.push(len)
    kind.push(k)
  }
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      if (c + 1 < COLS) link(at(c, r), at(c + 1, r), dx, 0)
      if (r + 1 < ROWS) link(at(c, r), at(c, r + 1), dy, 0)
      if (c + 1 < COLS && r + 1 < ROWS) {
        link(at(c, r), at(c + 1, r + 1), Math.hypot(dx, dy), 1)
        link(at(c + 1, r), at(c, r + 1), Math.hypot(dx, dy), 1)
      }
      if (c + 2 < COLS) link(at(c, r), at(c + 2, r), dx * 2, 2)
      if (r + 2 < ROWS) link(at(c, r), at(c, r + 2), dy * 2, 2)
    }

  const from = Uint16Array.from(a)
  const to = Uint16Array.from(b)
  const length = Float32Array.from(rest)
  const type = Uint8Array.from(kind)

  let f = fabric
  let hung = true
  let left = 0
  let time = 0
  let gust = 0
  const held: { i: number; ox: number; oy: number; oz: number }[] = []
  const hand: Vec3 = { x: 0, y: 0, z: 0 }
  // how far from the rail this pinch may travel before the cloth is taut
  let reach = Infinity
  let anchorX = 0

  const setHand = (p: Vec3) => {
    const x = p.x - anchorX
    const k = Math.min(1, reach / (Math.hypot(x, p.y, p.z) || 1))
    hand.x = anchorX + x * k
    hand.y = p.y * k
    hand.z = p.z * k
  }

  const hang = () => {
    hung = true
    held.length = 0
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const i = at(c, r) * 3
        const u = c / (COLS - 1)
        pos[i] = (u - 0.5) * CLOTH_W * GATHER
        pos[i + 1] = -r * dy
        pos[i + 2] = Math.sin(u * Math.PI * 9) * 0.11 * (0.7 + 0.3 * Math.sin(u * 17))
        pinned[at(c, r)] = r === 0 && c % PIN_EVERY === 0 ? 1 : 0
      }
    prev.set(pos)
  }
  hang()

  const step = () => {
    time += STEP
    const g = -5.2 * f.weight * STEP * STEP
    const drag = Math.sqrt(f.drag) // drag is quoted per 1/60 s
    gust *= 0.985
    for (let p = 0; p < n; p++) {
      if (pinned[p]) continue
      const i = p * 3
      const x = pos[i]
      const y = pos[i + 1]
      const z = pos[i + 2]
      // lighter cloth answers the air more
      const air =
        gust * Math.sin(time * 3.1 + x * 1.7 + y * 1.1) * (STEP * STEP) * (2.6 / f.weight)
      pos[i] += (x - prev[i]) * drag
      pos[i + 1] += (y - prev[i + 1]) * drag + g
      pos[i + 2] += (z - prev[i + 2]) * drag + air
      prev[i] = x
      prev[i + 1] = y
      prev[i + 2] = z
    }

    const thread = 1 - f.stretch * 0.8
    const shear = 0.45 * (1 - f.stretch)
    const bend = 0.02 + f.bend * f.bend * 0.32
    for (let it = 0; it < 4; it++) {
      for (let s = 0; s < from.length; s++) {
        const wp = 1 - pinned[from[s]]
        const wq = 1 - pinned[to[s]]
        if (wp + wq === 0) continue
        const p = from[s] * 3
        const q = to[s] * 3
        const ex = pos[q] - pos[p]
        const ey = pos[q + 1] - pos[p + 1]
        const ez = pos[q + 2] - pos[p + 2]
        const d = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1e-6
        const k = type[s] === 0 ? thread : type[s] === 1 ? shear : bend
        const m = (((d - length[s]) / d) * k) / (wp + wq)
        pos[p] += ex * m * wp
        pos[p + 1] += ey * m * wp
        pos[p + 2] += ez * m * wp
        pos[q] -= ex * m * wq
        pos[q + 1] -= ey * m * wq
        pos[q + 2] -= ez * m * wq
      }
      for (const h of held) {
        const i = h.i * 3
        pos[i] += (hand.x + h.ox - pos[i]) * 0.5
        pos[i + 1] += (hand.y + h.oy - pos[i + 1]) * 0.5
        pos[i + 2] += (hand.z + h.oz - pos[i + 2]) * 0.5
      }
    }
    // speed limit: a wild throw may not tear the solver apart
    for (let i = 0; i < pos.length; i++) {
      const v = pos[i] - prev[i]
      if (v > 0.09) prev[i] = pos[i] - 0.09
      else if (v < -0.09) prev[i] = pos[i] + 0.09
    }
  }

  return {
    pos,
    get hung() {
      return hung
    },
    get holding() {
      return held.length > 0
    },
    setFabric(next: Fabric) {
      f = next
    },
    hang,
    drop() {
      hung = false
      held.length = 0
      pinned.fill(0)
    },
    blow(power: number) {
      gust = Math.max(gust, power)
    },
    /** Advance real time in fixed steps, dropping time a slow device cannot catch up on. */
    advance(dt: number) {
      left = Math.min(left + dt, STEP * 5)
      while (left >= STEP) {
        step()
        left -= STEP
      }
    },
    /** Take the cloth between two fingers at `at`. */
    grab(point: Vec3, radius = 0.2) {
      held.length = 0
      let nearest = Infinity
      for (let p = 0; p < n; p++) {
        const ox = pos[p * 3] - point.x
        const oy = pos[p * 3 + 1] - point.y
        const oz = pos[p * 3 + 2] - point.z
        const d2 = ox * ox + oy * oy + oz * oz
        if (pinned[p] || d2 >= radius * radius) continue
        // the pinch gathers what it holds
        held.push({ i: p, ox: ox * 0.6, oy: oy * 0.6, oz: oz * 0.6 })
        if (d2 < nearest) {
          nearest = d2
          const c = p % COLS
          anchorX = (c / (COLS - 1) - 0.5) * CLOTH_W * GATHER
          reach = hung ? (Math.floor(p / COLS) + 1) * dy * (1.04 + f.stretch * 0.6) : Infinity
        }
      }
      setHand(point)
    },
    moveHand(point: Vec3) {
      setHand(point)
    },
    release() {
      held.length = 0
    },
    /** A palm passing over the surface: pushes in, and drags the cloth along by friction. */
    stroke(point: Vec3, vx: number, vy: number, radius = 0.42) {
      const press = 0.02 * (1.15 - f.bend * 0.6)
      for (let p = 0; p < n; p++) {
        if (pinned[p]) continue
        const i = p * 3
        const ox = pos[i] - point.x
        const oy = pos[i + 1] - point.y
        const k = 1 - (ox * ox + oy * oy) / (radius * radius)
        if (k <= 0) continue
        const w = k * k
        pos[i] += vx * w * 0.3
        pos[i + 1] += vy * w * 0.3
        pos[i + 2] -= press * w
      }
    },
  }
}

export type ClothSim = ReturnType<typeof createClothSim>
