import assert from 'node:assert/strict'
import { test } from 'node:test'
import plan from '../src/lib/shop-plan.json' with { type: 'json' }
import { fitPoint } from '../src/lib/fit.ts'
import { PRODUCTS } from '../src/lib/products.ts'
import { along, canStand, gait, nearest, plotWalk, route } from '../src/lib/walk.ts'

const stands = [
  ...plan.places.map((p) => p.stand),
  plan.fitting.stand,
  ...plan.fitting.x.map((x) => [x, plan.fitting.z + plan.fitting.near]),
  [0, 4.6],
].map(([x, z]) => ({ x, z }))

test('every place can be stood at, and every garment has one', () => {
  for (const s of stands) assert.ok(canStand(s), JSON.stringify(s))
  assert.deepEqual(plan.places.map((p) => p.slug).sort(), PRODUCTS.map((p) => p.slug).sort())
})

test('no walk between places passes through furniture', () => {
  for (const a of stands)
    for (const b of stands) {
      const walk = plotWalk(route(a, b))
      for (let d = 0; d <= walk.length; d += 0.05) {
        const p = along(walk, d)
        const q = nearest(p)
        assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.16, `${JSON.stringify([a, b, p])}`)
      }
      const end = along(walk, walk.length)
      assert.ok(Math.hypot(end.x - b.x, end.z - b.z) < 1e-6)
    }
})

test('a walk starts and stops gently and never runs backwards', () => {
  let last = 0
  for (let u = 0; u <= 1; u += 0.01) {
    assert.ok(gait(u) >= last - 1e-9)
    last = gait(u)
  }
  assert.equal(gait(1), 1)
  assert.ok(gait(0.03) < 0.001 && 1 - gait(0.97) < 0.001)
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
