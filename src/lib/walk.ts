// Walking the shop floor: where a person can stand, the route there, and how they move. No DOM or three here.
import plan from './shop-plan.json' with { type: 'json' }

export type Spot = { x: number; z: number }
type Rect = { x0: number; x1: number; z0: number; z1: number }

const BODY = 0.34 // half a person, kept clear of everything
const CELL = 0.2
const PACE = 1.3 // metres per second, an easy walk

const around = ([x, z]: number[], w: number, d: number): Rect => ({
  x0: x - w / 2 - BODY,
  x1: x + w / 2 + BODY,
  z0: z - d / 2 - BODY,
  z1: z + d / 2 + BODY,
})

// what each fixture takes up along its wall, and out from it
const SIZE: Record<string, [number, number]> = { bay: [2.97, 0.95], shelf: [2.6, 0.7], plinth: [1.44, 1.44], stand: [1.4, 0.5] }

const { room, fitting, table, counter, bench, places, props } = plan
const solids: Rect[] = [
  around(table.at, table.size[0], table.size[1]),
  around(counter.at, counter.size[0], counter.size[1]),
  around(bench.at, bench.size[0], bench.size[1]),
  ...props.map((p) => around(p.at, p.size[0], p.size[1])),
  { x0: -room.x, x1: fitting.x[3] + 0.6 + BODY, z0: -room.z, z1: fitting.z + 0.75 + BODY },
  ...places
    .filter((p) => p.kind !== 'table') // the table is above
    .map((p) => {
      const [w, d] = SIZE[p.kind]
      return p.face % 180 === 0 ? around(p.at, w, d) : around(p.at, d, w)
    }),
]

export const canStand = ({ x, z }: Spot) =>
  Math.abs(x) < room.x - BODY &&
  Math.abs(z) < room.z - BODY &&
  !solids.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)

const clearLine = (a: Spot, b: Spot) => {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.08)
  for (let i = 1; i < n; i++)
    if (!canStand({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n })) return false
  return true
}

const cols = Math.round((room.x * 2) / CELL)
const rows = Math.round((room.z * 2) / CELL)
const spotOf = (i: number): Spot => ({
  x: -room.x + ((i % cols) + 0.5) * CELL,
  z: -room.z + (Math.floor(i / cols) + 0.5) * CELL,
})
const free = Array.from({ length: cols * rows }, (_, i) => canStand(spotOf(i)))

/** The closest place a person can stand. */
export function nearest(s: Spot): Spot {
  if (canStand(s)) return s
  let best = 0
  let least = Infinity
  free.forEach((ok, i) => {
    if (!ok) return
    const p = spotOf(i)
    const d = Math.hypot(p.x - s.x, p.z - s.z)
    if (d < least) [least, best] = [d, i]
  })
  return spotOf(best)
}

const cellOf = (s: Spot) => {
  const p = canStand(s) ? s : nearest(s)
  const at = (v: number, half: number, n: number) =>
    Math.min(n - 1, Math.max(0, Math.floor((v + half) / CELL)))
  const i = at(p.z, room.z, rows) * cols + at(p.x, room.x, cols)
  if (free[i]) return i
  let best = -1
  let least = Infinity
  free.forEach((ok, k) => {
    const q = spotOf(k)
    const d = Math.hypot(q.x - p.x, q.z - p.z)
    if (ok && d < least) [least, best] = [d, k]
  })
  return best
}

/** Shortest walk between two points, corners taken in a curve. */
export function route(from: Spot, to: Spot): Spot[] {
  const a = cellOf(from)
  const b = cellOf(to)
  const cost = new Float32Array(free.length).fill(Infinity)
  const prev = new Int32Array(free.length).fill(-1)
  const open = new Set([a])
  const goal = spotOf(b)
  cost[a] = 0
  while (open.size) {
    let cur = -1
    let least = Infinity
    for (const i of open) {
      const p = spotOf(i)
      const f = cost[i] + Math.hypot(p.x - goal.x, p.z - goal.z)
      if (f < least) [least, cur] = [f, i]
    }
    if (cur === b) break
    open.delete(cur)
    const cx = cur % cols
    const cz = Math.floor(cur / cols)
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx
        const nz = cz + dz
        if ((!dx && !dz) || nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue
        const n = nz * cols + nx
        // no squeezing diagonally past a corner
        if (!free[n] || !free[cz * cols + nx] || !free[nz * cols + cx]) continue
        const c = cost[cur] + Math.hypot(dx, dz) * CELL
        if (c < cost[n]) {
          cost[n] = c
          prev[n] = cur
          open.add(n)
        }
      }
  }
  const cells: Spot[] = []
  for (let i = b; i !== -1; i = prev[i]) cells.unshift(spotOf(i))
  const points = [from, ...cells, to]

  // pull the string tight, then round the corners
  let line = [points[0]]
  for (let i = 0; i < points.length - 1; ) {
    let j = points.length - 1
    while (j > i + 1 && !clearLine(points[i], points[j])) j--
    line.push(points[j])
    i = j
  }
  for (let pass = 0; pass < 3; pass++) {
    const cut = [line[0]]
    for (let i = 0; i < line.length - 1; i++) {
      const p = line[i]
      const q = line[i + 1]
      const mix = (t: number) => ({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t })
      // a quarter of the way in, but never a wide swing into the furniture
      const t = Math.min(0.25, 0.2 / (Math.hypot(q.x - p.x, q.z - p.z) || 1))
      if (i > 0) cut.push(mix(t))
      if (i < line.length - 2) cut.push(mix(1 - t))
    }
    cut.push(line[line.length - 1])
    line = cut
  }
  return line
}

export type Walk = { points: Spot[]; at: number[]; length: number }

export function plotWalk(points: Spot[]): Walk {
  const at = [0]
  for (let i = 1; i < points.length; i++)
    at.push(at[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z))
  const length = at[at.length - 1]
  return { points, at, length }
}

/** Speed a moment later, with `left` metres to go: picks up over a step or two, brakes early, settles. */
export function pace(speed: number, left: number, dt: number): number {
  if (left <= 0) return 0
  // long crossings are walked more briskly
  const top = PACE + Math.min(0.7, Math.max(0, left - 3) * 0.14)
  // a person gathers speed at about 1.7 m/s² and stops at about 1.2
  return Math.min(top, speed + 1.7 * dt, Math.sqrt(2.4 * left), left * 3 + 0.02)
}

/** Position at a distance along the walk. */
export function along(walk: Walk, distance: number) {
  const { points, at } = walk
  let i = 1
  while (i < at.length - 1 && at[i] < distance) i++
  const p = points[i - 1]
  const q = points[i] ?? p
  const span = at[i] - at[i - 1] || 1
  const t = Math.min(1, Math.max(0, (distance - at[i - 1]) / span))
  return { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t }
}
