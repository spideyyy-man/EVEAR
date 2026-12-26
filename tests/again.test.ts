import test from 'node:test'
import assert from 'node:assert/strict'
import { again } from '../src/lib/again.ts'

test('a download is tried four times, then fails', async () => {
  let n = 0
  assert.equal(await again(async () => (++n < 3 ? Promise.reject(new Error('reset')) : 'got it'), undefined, 0), 'got it')
  n = 0
  await assert.rejects(again(async () => Promise.reject(new Error(`${++n}`)), undefined, 0), /4/)
  n = 0
  await assert.rejects(again(async () => Promise.reject(new Error(`${++n}`)), () => true, 0), /1/)
})
