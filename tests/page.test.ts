import test from 'node:test'
import assert from 'node:assert/strict'
import { pageOf } from '../src/lib/page.ts'

test('only the cloth library and the store have pages of their own', () => {
  assert.equal(pageOf('#shop'), 'shop')
  assert.equal(pageOf('#cloth'), 'cloth')
  for (const other of ['', '#', '#collection', '#top', '#shop/x']) assert.equal(pageOf(other), null)
})
