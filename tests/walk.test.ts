import assert from 'node:assert/strict'
import { test } from 'node:test'
import plan from '../src/lib/shop-plan.json' with { type: 'json' }
import { fitPoint } from '../src/lib/fit.ts'
import { PRODUCTS } from '../src/lib/products.ts'
import { along, canStand, pace, plotWalk, route } from '../src/lib/walk.ts'

const stands = [
  ...plan.places.map((p) => p.stand),
  plan.fitting.stand,
  ...plan.fitting.x.map((x) => [x, plan.fitting.z + plan.fitting.near]),
  ...plan.stops.map((s) => s.at),
].map(([x, z]) => ({ x, z }))

test('every place can be stood at, and every garment has one', () => {
  for (const s of stands) assert.ok(canStand(s), JSON.stringify(s))
  assert.deepEqual(plan.places.flatMap((p) => p.pieces.map((x) => x.slug)).sort(), PRODUCTS.map((p) => p.slug).sort())
})

// a rounded corner may dip into the space kept around furniture, by less than half of it
const ring = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8)

test('no walk between places passes through furniture', () => {
  for (const a of stands)
    for (const b of stands) {
      const walk = plotWalk(route(a, b))
      for (let d = 0; d <= walk.length; d += 0.05) {
        const p = along(walk, d)
        assert.ok(canStand(p) || ring.some((r) => canStand({ x: p.x + Math.cos(r) * 0.16, z: p.z + Math.sin(r) * 0.16 })), JSON.stringify([a, b, p]))
      }
      const end = along(walk, walk.length)
      assert.ok(Math.hypot(end.x - b.x, end.z - b.z) < 1e-6)
    }
})

test('a walk starts and stops gently, at any frame rate, and gets there', () => {
  for (const dt of [1 / 120, 1 / 30, 1 / 20])
    for (const length of [0.5, 3, 11]) {
      let speed = 0
      let done = 0
      let time = 0
      let top = 0
      while (length - done > 0.01) {
        const next = pace(speed, length - done, dt)
        assert.ok(next >= 0 && next - speed < 2 * dt, 'no lurch forward')
        speed = next
        done += speed * dt
        time += dt
        top = Math.max(top, speed)
        assert.ok(time < 9.5, `${length} m took too long`)
      }
      assert.ok(done <= length + 1e-6 && speed < 0.1 && top < 2.1)
    }
})

test('a bigger size hangs wider and longer, the cuff stays at the wrist, the hem clears the hip', () => {
  const wearer = { size: 2, hip: 0.24 }
  for (const { silhouette } of PRODUCTS) {
    const at = (p: [number, number, number], size: number) => fitPoint(p, silhouette, size, wearer)
    assert.ok(at([0.25, 0.1, 0], 5)[0] >= at([0.25, 0.1, 0], 0)[0])
    assert.ok(at([0, 0, 0.2], 5)[1] < at([0, 0, 0.2], 0)[1])
    for (let size = 0; size < 6; size++) {
      assert.ok(Math.abs(at([0.4545, 0, 0], size)[0] - 0.4545) < 1e-9)
      assert.ok(at([0.256, 0.02, 0], size)[0] > wearer.hip)
    }
  }
})
