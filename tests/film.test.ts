import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import film from '../src/assets/film/film.json' with { type: 'json' }
import { FilmReader, chapterAt, frameAt, glide, lineRise, nearestFrame } from '../src/lib/film.ts'

/** A tiny film whose picture `f` is `f + 1` bytes of the value `f`. */
function fake(frames: number[], patch: object = {}) {
  const sizes = frames.map((f) => f + 1)
  const head = new TextEncoder().encode(JSON.stringify({ width: 16, height: 9, frames, sizes, ...patch }))
  const bytes = [new Uint8Array(4), head, ...frames.map((f) => new Uint8Array(f + 1).fill(f))]
  new DataView(bytes[0].buffer).setUint32(0, head.length, true)
  return new Uint8Array(Buffer.concat(bytes))
}

const ORDER = [0, 4, 6, 2, 1, 3, 5]

test('pictures come out whole and in order, however the download is cut', () => {
  const file = fake(ORDER)
  for (const cut of [1, 2, 3, 5, 7, 31, 100, file.length]) {
    const reader = new FilmReader(7)
    const got = []
    for (let i = 0; i < file.length; i += cut) got.push(...reader.push(file.slice(i, i + cut)))
    assert.deepEqual(got.map((g) => g.frame), ORDER, `pieces of ${cut}`)
    for (const { frame, data } of got) assert.deepEqual([...data], new Array(frame + 1).fill(frame))
  }
})

test('the coarse pictures are ready before the file is', () => {
  const file = fake(ORDER)
  const got = new FilmReader(7).push(file.slice(0, file.length - 10))
  assert.deepEqual(got.map((g) => g.frame), [0, 4, 6, 2, 1])
})

test('a file that is not this film is refused', () => {
  const file = fake(ORDER)
  assert.throws(() => new FilmReader(8).push(file), /match/)
  assert.throws(() => new FilmReader(7).push(fake(ORDER, { sizes: [1, 2, 3, 4, 5, 6, -7] })), /match/)
  assert.throws(() => new FilmReader(7).push(fake([0, 4, 6, 2, 1, 3, 3])), /match/)
  assert.throws(() => new FilmReader(7).push(new TextEncoder().encode('<!doctype html>')), /Not a film/)
  const reader = new FilmReader(7)
  reader.push(file)
  assert.throws(() => reader.push(new Uint8Array(1)), /longer/)
})

test('the packed films match film.json and start coarse, with both ends first', () => {
  for (const name of ['wide', 'tall']) {
    const reader = new FilmReader(film.count)
    const got = reader.push(new Uint8Array(readFileSync(new URL(`../src/assets/film/${name}.bin`, import.meta.url))))
    assert.equal(got.length, film.count)
    assert.deepEqual([reader.header!.width, reader.header!.height], film[name as 'wide' | 'tall'])
    const first = got.slice(0, Math.ceil(film.count / 16) + 1).map((g) => g.frame)
    assert.ok(first.includes(0) && first.includes(film.count - 1))
    for (let f = 0; f < film.count; f++) assert.ok(Math.abs(nearestFrame((i) => first.includes(i), f, film.count) - f) <= 8)
    for (const { data } of got) assert.equal(new TextDecoder().decode(data.subarray(8, 12)), 'WEBP')
  }
})

test('the nearest picture stands in for a missing one', () => {
  const has = (f: number) => [0, 8, 16].includes(f)
  assert.equal(nearestFrame(has, 3, 20), 0)
  assert.equal(nearestFrame(has, 4.2, 20), 8)
  assert.equal(nearestFrame(has, 3.8, 20), 0)
  assert.equal(nearestFrame(has, 99, 20), 16)
  assert.equal(nearestFrame(() => false, 3, 20), -1)
})

test('scroll maps onto whole frames and stops at both ends', () => {
  assert.equal(frameAt(-50, 1000, 240), 0)
  assert.equal(frameAt(0, 1000, 240), 0)
  assert.equal(frameAt(500, 1000, 241), 120)
  assert.equal(frameAt(5000, 1000, 240), 239)
  assert.equal(frameAt(10, 0, 240), 0)
  assert.deepEqual([0, 39, 40, 239].map((f) => chapterAt(f, [0, 40, 80])), [0, 0, 1, 2])
})

test('the glide settles without overshoot, at any frame rate', () => {
  for (const dt of [1 / 144, 1 / 60, 1 / 10, 1]) {
    const s = { at: 0, speed: 0 }
    for (let t = 0; t < 1; t += dt) {
      glide(s, 100, dt)
      assert.ok(s.at <= 100 && s.at >= 0)
    }
    assert.ok(100 - s.at < 0.01, `${dt}: ${s.at}`)
  }
})

test('copy is in place mid-chapter, away at the cuts, and gone before the shop', () => {
  const { starts, count } = film
  assert.equal(lineRise(0, 0, 0, starts, count), 0)
  starts.forEach((start, c) => {
    const end = starts[c + 1] ?? count
    assert.equal(lineRise((start + end) / 2, c, 0, starts, count), 0)
    if (c) assert.equal(lineRise(start, c, 0, starts, count), 1)
    assert.equal(lineRise(end, c, 1, starts, count), -1)
  })
  assert.equal(lineRise(count - 6, starts.length - 1, 1, starts, count), -1)
})
