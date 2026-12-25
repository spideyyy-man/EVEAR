import test from 'node:test'
import assert from 'node:assert/strict'
import { CLOTH_H, CLOTH_W, COLS, ROWS, createClothSim } from '../src/lib/clothSim.ts'
import { FABRICS } from '../src/lib/fabrics.ts'

const run = (sim: ReturnType<typeof createClothSim>, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) sim.advance(1 / 60)
}
const hem = (sim: ReturnType<typeof createClothSim>) => sim.pos[((ROWS - 1) * COLS + COLS / 2) * 3 + 1]

for (const [slug, fabric] of Object.entries(FABRICS)) {
  test(`${slug} hangs, survives a violent pull and comes back`, () => {
    const sim = createClothSim(fabric)
    run(sim, 3)
    const settled = hem(sim)
    assert.ok(settled < -CLOTH_H * 0.8 && settled > -CLOTH_H * 1.5, `hem at ${settled}`)

    sim.grab({ x: 0, y: -1.2, z: 0 }, 0.4)
    assert.ok(sim.holding)
    for (let i = 0; i < 60; i++) {
      sim.moveHand({ x: i % 2 ? 8 : -8, y: 5, z: 6 })
      sim.advance(1 / 60)
    }
    sim.release()
    run(sim, 5)
    assert.ok(sim.pos.every(Number.isFinite))
    assert.ok(Math.abs(hem(sim) - settled) < 0.35, `hem ${hem(sim)} vs ${settled}`)
    assert.ok(sim.pos.every((v) => Math.abs(v) < CLOTH_W * 1.2))
  })
}

test('knit gives more than twill under the same pull', () => {
  const pull = (slug: string) => {
    const sim = createClothSim(FABRICS[slug])
    run(sim, 1)
    sim.grab({ x: 0, y: -2, z: 0 }, 0.3)
    sim.moveHand({ x: 0, y: -3.4, z: 0 })
    run(sim, 1)
    return -hem(sim)
  }
  assert.ok(pull('second-skin') > pull('field-study') + 0.1)
})

test('dropped cloth falls away and can be hung again', () => {
  const sim = createClothSim(FABRICS['the-symbol'])
  sim.drop()
  run(sim, 1.5)
  assert.ok(hem(sim) < -CLOTH_H * 1.8)
  sim.hang()
  assert.ok(sim.hung && hem(sim) > -CLOTH_H * 1.01)
})
