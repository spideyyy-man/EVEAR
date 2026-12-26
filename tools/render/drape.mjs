// Sews and hangs a cut garment: extended position based dynamics with many small steps.
// node drape.mjs in_prefix out.f32 [frames=150] [key=value ...]   keep=1 writes every 2nd frame
import fs from 'node:fs'
const [src, out, frames = '150', ...rest] = process.argv.slice(2)
const opt = { bend: 6e-7, sub: 14, thick: 0, mass: 0.25, keep: 0, grip: 0.55, close: 45, seconds: 0, stretch: 2e-9, ribs: 0.78, ...Object.fromEntries(rest.map((r) => r.split('=')).map(([k, v]) => [k, +v])) }
const info = JSON.parse(fs.readFileSync(src + '.json', 'utf8'))
const raw = fs.readFileSync(src + '.pts')
const all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length))
const n = info.n
const cell = info.cell
const uv = all.subarray(0, n * 2)
const x = Float64Array.from(all.subarray(n * 2))
const p = new Float64Array(x)
const v = new Float64Array(n * 3)
const tri = Uint32Array.from(info.tri)
const part = info.part
const thick = opt.thick || Math.min(0.0055, cell * 0.62)

// ---- constraints: edges, folds, stitches
const seen = new Map()
const key = (a, b) => (a < b ? a * n + b : b * n + a)
const E = []
const B = []
const flat = (a, b) => { const c = uv[a * 2] - uv[b * 2], d = uv[a * 2 + 1] - uv[b * 2 + 1]; return Math.sqrt(c * c + d * d) }
for (let t = 0; t < tri.length; t += 3)
  for (let k = 0; k < 3; k++) {
    const a = tri[t + k], b = tri[t + ((k + 1) % 3)], c = tri[t + ((k + 2) % 3)]
    const other = seen.get(key(a, b))
    if (other === undefined) {
      seen.set(key(a, b), c)
      // a rib pulls in across its columns, not along them
      const horizontal = Math.abs(uv[a * 2] - uv[b * 2]) / (flat(a, b) + 1e-12)
      const rib = part[a] === 1 && part[b] === 1 && !info.names.band ? 1 : part[a] === 1 && part[b] === 1 && a < (info.names.band?.[0] ?? n) ? 1 : 0
      const f = rib ? 1 - (1 - opt.ribs) * horizontal * horizontal : 1
      E.push([a, b, flat(a, b) * f, opt.stretch])
    } else {
      const stiff = (part[a] ? 0.35 : 1) * (part[b] ? 0.5 : 1)
      B.push([c, other, flat(c, other), opt.bend * stiff])
    }
  }
const shuffle = (list) => { let s = 7; for (let i = list.length - 1; i > 0; i--) { s = (s * 48271) % 2147483647; const j = s % (i + 1); [list[i], list[j]] = [list[j], list[i]] } return list }
const pack = (list) => ({ m: list.length, i: Uint32Array.from(list.flatMap((c) => [c[0], c[1]])), r: Float64Array.from(list, (c) => c[2]), k: Float64Array.from(list, (c) => c[3] ?? 0) })
const edges = pack(shuffle(E)), folds = pack(shuffle(B))
const S = pack(info.sew.map(([a, b]) => [a, b, Math.hypot(x[a * 3] - x[b * 3], x[a * 3 + 1] - x[b * 3 + 1], x[a * 3 + 2] - x[b * 3 + 2]), 0]))
const start = Float64Array.from(S.r)
const w = new Float64Array(n).fill(1)
// a stitched neighbourhood should not push itself apart
const seamed = new Int32Array(n).fill(-1)
{ const root = (i) => { while (seamed[i] >= 0) i = seamed[i]; return i }; for (const [a, b] of info.sew) { const [ra, rb] = [root(a), root(b)]; if (ra !== rb) seamed[ra] = rb } for (let i = 0; i < n; i++) { const r = root(i); if (r !== i) seamed[i] = r } }
const group = Int32Array.from({ length: n }, (_, i) => { while (seamed[i] >= 0) i = seamed[i]; return i })

// ---- what it hangs on
const table = info.pose === 'fold'
const kind = table ? 'table' : info.kind
function hang(i) {
  const X = p[i * 3], Y = p[i * 3 + 1], Z = p[i * 3 + 2]
  let d = 9, nx = 0, ny = 0, nz = 0
  if (kind === 'top') {
    // broad wooden shoulders following the garment's own slope
    const [nw, sh, slope] = info.shoulder
    const half = sh - 0.022
    const cx = Math.max(-half, Math.min(half, X)), u = Math.abs(cx) / half
    const cy = 0.012 * u * u, cz = -0.02 - (slope * 0.96 + 0.006) * Math.max(0, Math.abs(cx) - nw * 0.35) / (sh - nw * 0.35) - 0.01 * u * u * u
    const r = 0.011 + 0.010 * u * u
    const dx = X - cx, dy = (Y - cy) , dz = Z - cz
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9
    d = l - r; nx = dx / l; ny = dy / l; nz = dz / l
  } else if (kind === 'table') {
    d = Z; nz = 1
  } else if (kind === 'bar') {
    const l = Math.hypot(Y, Z + 0.022) || 1e-9
    d = l - 0.018; ny = Y / l; nz = (Z + 0.022) / l
  } else if (kind === 'tote') {
    const zz = Z - 0.160, l = Math.hypot(X, zz) || 1e-9
    d = l - 0.058; nx = X / l; nz = zz / l
  }
  const skin = 0.0018
  if (d < skin) {
    const push = skin - d
    p[i * 3] += nx * push; p[i * 3 + 1] += ny * push; p[i * 3 + 2] += nz * push
    // wood grips cloth
    const mx = p[i * 3] - x[i * 3], my = p[i * 3 + 1] - x[i * 3 + 1], mz = p[i * 3 + 2] - x[i * 3 + 2]
    const dn = mx * nx + my * ny + mz * nz
    const grip = opt.grip
    p[i * 3] -= (mx - dn * nx) * grip; p[i * 3 + 1] -= (my - dn * ny) * grip; p[i * 3 + 2] -= (mz - dn * nz) * grip
  }
}
// trousers hang from two clips
const clips = []
if (kind === 'legs') for (let i = 0; i < n; i++) if (uv[i * 2 + 1] > -0.028 && Math.abs(Math.abs(x[i * 3]) - (info.waist * 0.72)) < 0.02) clips.push([i, x[i * 3], x[i * 3 + 2]])

// the handles rest on their peg by their middle
if (kind === 'tote') for (let i = 0; i < n; i++) if (x[i * 3 + 2] > 0.2 && Math.abs(x[i * 3]) < 0.009) clips.push([i, x[i * 3], x[i * 3 + 2]])
// tissue inside holds the mouth of the bag open, a little lower at its corners
if (kind === 'tote') for (let i = 0; i < n; i++) if (Math.abs(x[i * 3]) > 0.192 && x[i * 3 + 2] > -0.12) clips.push([i, x[i * 3] * 0.965, x[i * 3 + 2] - 0.012])

function solve(c, h, shrink = 0) {
  const { m, i: id, r, k } = c
  for (let q = 0; q < m; q++) {
    const a = id[q * 2] * 3, b = id[q * 2 + 1] * 3
    const dx = p[a] - p[b], dy = p[a + 1] - p[b + 1], dz = p[a + 2] - p[b + 2]
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (l < 1e-9) continue
    const s = (l - r[q]) / (l * (2 + k[q] / (h * h) * (1 / pm)))
    p[a] -= dx * s; p[a + 1] -= dy * s; p[a + 2] -= dz * s
    p[b] += dx * s; p[b + 1] += dy * s; p[b + 2] += dz * s
  }
}
// particle mass from cloth weight
let area = 0
for (let t = 0; t < tri.length; t += 3) { const [a, b, c] = [tri[t], tri[t + 1], tri[t + 2]]; area += Math.abs((uv[b * 2] - uv[a * 2]) * (uv[c * 2 + 1] - uv[a * 2 + 1]) - (uv[b * 2 + 1] - uv[a * 2 + 1]) * (uv[c * 2] - uv[a * 2])) / 2 }
const pm = 1 / ((area * opt.mass) / n)

// ---- cloth against itself
const same = panelOf()
const H = thick * 1.0001 * 2, size = 1 << 17
const head = new Int32Array(size), next = new Int32Array(n)
const g = new Int32Array(n * 3)
let pairs = new Int32Array(n * 24), np = 0
const hash = (a, b, c) => ((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) & (size - 1)
function findPairs() {
  head.fill(-1); np = 0
  for (let i = 0; i < n; i++) {
    const a = Math.floor(x[i * 3] / H), b = Math.floor(x[i * 3 + 1] / H), c = Math.floor(x[i * 3 + 2] / H)
    g[i * 3] = a; g[i * 3 + 1] = b; g[i * 3 + 2] = c
    const h = hash(a, b, c)
    next[i] = head[h]; head[h] = i
  }
  const far = (thick * 1.9) ** 2
  for (let i = 0; i < n; i++)
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++)
      for (let j = head[hash(g[i * 3] + a, g[i * 3 + 1] + b, g[i * 3 + 2] + c)]; j >= 0; j = next[j]) {
        if (j <= i) continue
        const dx = x[i * 3] - x[j * 3], dy = x[i * 3 + 1] - x[j * 3 + 1], dz = x[i * 3 + 2] - x[j * 3 + 2]
        if (dx * dx + dy * dy + dz * dz > far) continue
        if (group[i] === group[j]) continue
        if (same[i] === same[j] && flat(i, j) < thick * 2.4) continue // the weave already keeps neighbours apart
        if (np * 2 + 2 > pairs.length) { const big = new Int32Array(pairs.length * 2); big.set(pairs); pairs = big }
        pairs[np * 2] = i; pairs[np * 2 + 1] = j; np++
      }
}
function panelOf() { const o = new Int32Array(n); let k = 0; for (const [a, b] of Object.values(info.names)) { o.fill(k++, a, b + 1) } return o }
function selfCollide(open) {
  for (let q = 0; q < np; q++) {
    const i = pairs[q * 2], j = pairs[q * 2 + 1], a = i * 3, b = j * 3
    const dx = p[a] - p[b], dy = p[a + 1] - p[b + 1], dz = p[a + 2] - p[b + 2]
    const l2 = dx * dx + dy * dy + dz * dz
    let min = thick
    if (same[i] === same[j]) min = Math.min(thick, flat(i, j) * 0.8)
    else if (nearSeam[i] && nearSeam[j]) min = thick * 0.35
    if (l2 >= min * min || l2 < 1e-14) continue
    const l = Math.sqrt(l2), s = (0.5 * (min - l)) / l
    p[a] += dx * s; p[a + 1] += dy * s; p[a + 2] += dz * s
    p[b] -= dx * s; p[b + 1] -= dy * s; p[b + 2] -= dz * s
    // layers rub
    for (let k = 0; k < 3; k++) { const ma = p[a + k] - x[a + k], mb = p[b + k] - x[b + k], av = (ma + mb) / 2; p[a + k] += (av - ma) * 0.15; p[b + k] += (av - mb) * 0.15 }
  }
}
const nearSeam = new Uint8Array(n)
{ let ring = new Set(info.sew.flat()); for (const i of ring) nearSeam[i] = 1; for (let k = 0; k < 2; k++) for (const [a, b] of E) if (nearSeam[a] === k + 1 && !nearSeam[b]) nearSeam[b] = k + 2; else if (nearSeam[b] === k + 1 && !nearSeam[a]) nearSeam[a] = k + 2 }

const total = +frames
const record = []
const t0 = Date.now()
const dt = 1 / 60, h = dt / opt.sub
let slow = 0
for (let f = 0; f < total; f++) {
  const sewn = Math.min(1, f / opt.close), ease = 1 - sewn * sewn * (3 - 2 * sewn)
  for (let q = 0; q < S.m; q++) S.r[q] = start[q] * ease
  const g = table ? -9.8 * Math.min(1, 0.15 + f / 20) : -9.8 * Math.min(1, Math.max(0.06, (f - opt.close * 0.8) / 14))
  // settle: early steps are heavily damped so pieces glide together
  const settle = f > total - 40 ? 0.985 : 0.9985
  const drag = table ? (f < 12 ? 0.93 : 0.985) : f < opt.close ? 0.975 : settle
  for (let s = 0; s < opt.sub; s++) {
    if (s % 5 === 0) findPairs()
    for (let i = 0; i < n; i++) {
      const a = i * 3
      v[a + 2] += g * h
      for (let k = 0; k < 3; k++) { v[a + k] *= drag; const m = Math.max(-0.004, Math.min(0.004, v[a + k] * h)); p[a + k] = x[a + k] + m }
    }
    solve(edges, h); solve(folds, h); solve(S, h)
    selfCollide()
    for (let i = 0; i < n; i++) hang(i)
    for (const [i, cx, cz] of clips) { p[i * 3] += (cx - p[i * 3]) * 0.5; p[i * 3 + 2] += (cz - p[i * 3 + 2]) * 0.5; p[i * 3 + 1] *= 0.9 }
    let e = 0
    for (let a = 0; a < n * 3; a++) { v[a] = (p[a] - x[a]) / h; x[a] = p[a]; e += v[a] * v[a] }
    slow = Math.sqrt(e / n)
  }
  if (opt.keep && f % 2 === 0) record.push(Float32Array.from(x))
  if (f % 25 === 24) console.log('frame', f + 1, ((Date.now() - t0) / 1000).toFixed(1) + 's', 'speed', slow.toFixed(4), 'pairs', np)
  if (opt.seconds && Date.now() - t0 > opt.seconds * 1000) { console.log('time up at', f); break }
}
// seams meet exactly
let worst = 0, mean = 0
for (const [a, b] of info.sew) { const d = Math.hypot(x[a * 3] - x[b * 3], x[a * 3 + 1] - x[b * 3 + 1], x[a * 3 + 2] - x[b * 3 + 2]); worst = Math.max(worst, d); mean += d / info.sew.length }
let st = 0, sm = 0
for (let q = 0; q < edges.m; q++) { const a = edges.i[q * 2] * 3, b = edges.i[q * 2 + 1] * 3; const l = Math.hypot(x[a] - x[b], x[a + 1] - x[b + 1], x[a + 2] - x[b + 2]) / edges.r[q]; st += l / edges.m; sm = Math.max(sm, l) }
console.log('seam gap mm', (mean * 1000).toFixed(2), 'worst', (worst * 1000).toFixed(1), 'stretch mean', st.toFixed(3), 'max', sm.toFixed(2), 'took', ((Date.now() - t0) / 1000).toFixed(1))
record.push(Float32Array.from(x))
fs.writeFileSync(out, Buffer.concat(record.map((r) => Buffer.from(r.buffer))))
