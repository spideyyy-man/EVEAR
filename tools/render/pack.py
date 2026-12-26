"""Packs what shoot.py made for the site. python pack.py work_folder assets_folder plan.json [stops|fronts|depth|people|plan ...]"""
import gzip, io, json, os, sys
import numpy as np
from PIL import Image

W, OUT, PLAN, *WHAT = sys.argv[1:]
RANGE = 6.0  # must match src/three/shop/light.ts
BALANCE = np.array(json.load(open(W + '/lab/balance.json')))
SRC = W + '/store/out/'
yup = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
plan = json.load(open(PLAN)); stops = json.load(open(W + '/store/stops.json')) if os.path.exists(W + '/store/stops.json') else []


def picture(light, file, q):
    v = np.clip(light.astype(np.float32) * BALANCE / RANGE, 0, 1); v = np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055)
    v = v * 255 + np.random.default_rng(0).random(v.shape[:2] + (1,)) - .5  # a hair of grain, so dark walls do not band
    os.makedirs(os.path.dirname(file), exist_ok=True); Image.fromarray(np.clip(np.round(v), 0, 255).astype(np.uint8)).save(file, 'WEBP', quality=q, method=4); print(os.path.basename(file), os.path.getsize(file) // 1024, 'KB')


def pack(arrays, file):
    head = json.dumps([[n, k, int(a.size)] for n, k, a in arrays]).encode(); body = bytearray(len(head).to_bytes(4, 'little') + head)
    for n, k, a in arrays:
        body += b'\0' * (-len(body) % 4); body += np.ascontiguousarray(a).astype('<' + k).tobytes()
    os.makedirs(os.path.dirname(file), exist_ok=True); open(file, 'wb').write(gzip.compress(bytes(body), 9, mtime=0)); print(os.path.basename(file), os.path.getsize(file) // 1024, 'KB')


def mend(light, pos, idx, rings):
    """where a body presses against cloth the tracer finds no light, or light from the wrong side: small spots take the light around them"""
    _, w = np.unique(np.round(pos, 4), axis=0, return_inverse=True); w = w.ravel(); n = w.max() + 1; f = w[idx.reshape(-1, 3)]; e = np.r_[f[:, :2], f[:, 1:], f[:, [2, 0]]]
    v = np.zeros((n, 3)); np.add.at(v, w, light); v /= np.bincount(w, minlength=n)[:, None]; l = v.sum(1)
    def spread(a, op):
        for _ in range(rings): t = a.copy(); op.at(t, e[:, 0], a[e[:, 1]]); op.at(t, e[:, 1], a[e[:, 0]]); a = t
        return a
    bad = (l < .45 * spread(spread(l, np.maximum), np.minimum)) | (l > 2.5 * spread(spread(l, np.minimum), np.maximum) + .05)
    raw = int(bad.sum()); t = bad.copy(); t[e[bad[e[:, 0]], 1]] = True; t[e[bad[e[:, 1]], 0]] = True; bad = t; v[bad] = 0; known = (~bad).astype(float)
    e = e[bad[e].any(1)]; i, j = np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]]; into = bad[i]; i, j = i[into], j[into]
    for _ in range(60):
        c = np.bincount(i, known[j], n); k = bad & (c > 0)
        v[k] = np.stack([np.bincount(i, v[j, q] * known[j], n) for q in range(3)], 1)[k] / c[k, None]; known[k] = 1
    print('mended', raw, int(bad.sum()), 'of', n); return v[w]


def glb(file):
    b = open(file, 'rb').read(); n = int.from_bytes(b[12:16], 'little'); j = json.loads(b[20:20 + n]); p = j['meshes'][0]['primitives'][0]; out = []
    for i in (p['attributes']['POSITION'], p['indices']):
        a = j['accessors'][i]; q = j['bufferViews'][a['bufferView']]; out.append(np.frombuffer(b, {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']], a['count'] * (3 if a['type'] == 'VEC3' else 1), 28 + n + q.get('byteOffset', 0) + a.get('byteOffset', 0)))
    return out[0].reshape(-1, 3), out[1].astype(int)


def pieces(d):
    F = d['idx'].reshape(-1, 3); root = np.arange(len(d['pos']))
    while True:
        t = root.copy(); np.minimum.at(t, F.ravel(), root[F].min(1).repeat(3)); t = t[t]
        if (t == root).all(): return root
        root = t


def small_pieces(d):
    root = pieces(d); return [root == i for i in np.unique(root) if np.ptp(d['pos'][root == i, 2]) < .2]


def pockets(d):
    """a patch pocket sits on the shirt, not in it"""
    pos = d['pos'].copy(); mid = pos[:, :2].mean(0)
    for q in small_pieces(d):
        n = d['nrm'][q].mean(0)
        if np.linalg.norm(n) > .8 and pos[q, 2].max() < pos[:, 2].max() - .12: n = n * np.sign(((pos[q, :2].mean(0) - mid) * n[:2]).sum()); pos[q] += n / np.linalg.norm(n) * .009; print('pocket')
    return pos


def tailored(v, d):
    """the light on a piece as a close look shows it: folds with body, seams that sink, two rows of stitching along the hems"""
    from scipy import ndimage as nd
    from PIL import ImageDraw
    n = len(v); px = float(d['side']) / n; uv = np.c_[d['sheet'][:, 0], 1 - d['sheet'][:, 1]] * n; F = d['idx'].reshape(-1, 3); y = d['pos'][:, 2]
    im = Image.new('L', (n, n)); dr = ImageDraw.Draw(im); [dr.polygon([tuple(p) for p in uv[t]], fill=255, outline=255) for t in F]; on = np.array(im) > 0
    l = v.mean(2); c = nd.grey_closing(l, 9); hole = on & (l < .55 * c)  # pinholes where two layers touch
    near = nd.gaussian_filter(l * on, .03 / px) / np.maximum(nd.gaussian_filter(on.astype(float), .03 / px), 1e-3); q, c = nd.label(on & (l < .6 * near)); size = np.bincount(q.ravel()); hole |= nd.binary_dilation((size[q] < 1600) & (q > 0), iterations=3) & on
    if hole.any(): i = nd.distance_transform_edt(hole | ~on, return_distances=False, return_indices=True); v = np.where(hole[..., None], v[i[0], i[1]], v)
    # small pieces such as collars turn over, and show the side that was not lit
    for q in small_pieces(d): im = Image.new('L', (n, n)); dr = ImageDraw.Draw(im); [dr.polygon([tuple(p) for p in uv[t]], fill=255, outline=255) for t in F[q[F[:, 0]]]]; a = np.array(im) > 0; top = np.percentile(v[on].mean(1), 85) * .7; t = v.mean(2); w = np.maximum(1, top / np.maximum(t, 1e-3)); v = np.where((a & (t < top))[..., None], np.where((t > .02)[..., None], v * w[..., None], top), v)
    # no cloth in a lit room is black: what the tracer lost between layers still gets the light that wanders about
    t = nd.gaussian_filter(v.mean(2), 2); f = np.percentile(t[on], 88) * .26; v = v + np.clip(np.sqrt(t * t + f * f) - t, 0, f)[..., None]
    wide = lambda a, r: nd.gaussian_filter(a * on, r) / np.maximum(nd.gaussian_filter(on.astype(float), r), 1e-3)
    l = np.maximum(wide(v.mean(2), 1.2), 1e-5); m = np.maximum(wide(l, .045 / px), 1e-5); k = np.clip((l / m) ** 1.1, .45, 1.5)
    # a reflector to one side: the folds the cloth really has, seen as the studio photographs show them
    p = d['pos']; fn = np.cross(p[F[:, 1]] - p[F[:, 0]], p[F[:, 2]] - p[F[:, 0]]); g = np.zeros_like(p); [np.add.at(g, F[:, q], fn) for q in range(3)]; g /= np.linalg.norm(g, axis=1)[:, None] + 1e-12
    flat = np.linalg.svd(p[:, :2] - p[:, :2].mean(0), full_matrices=False)[2][0]; g = g[:, :2] @ flat; im = Image.new('F', (n, n)); dr = ImageDraw.Draw(im); [dr.polygon([tuple(q) for q in uv[t]], fill=float(g[t].mean()), outline=float(g[t].mean())) for t in F]
    g = np.array(im); k *= np.clip(1 + 1.6 * (wide(g, 3) - wide(g, .06 / px)), .45, 1.25); v = np.stack([wide(v[..., q], 1.5) for q in range(3)], -1)
    # pattern pieces, their cut edges, and which of those hang lowest
    e = np.sort(np.r_[F[:, :2], F[:, 1:], F[:, [2, 0]]], 1); e, c = np.unique(e, axis=0, return_counts=True); rim = e[c == 1]; root = pieces(d)
    lo, hi = np.full(len(uv), 9.), np.full(len(uv), -9.); np.minimum.at(lo, root, y); np.maximum.at(hi, root, y); lo, hi = lo[root], hi[root]
    line = lambda q: (lambda im: ([ImageDraw.Draw(im).line([tuple(uv[a]), tuple(uv[b])], fill=0) for a, b in q], nd.distance_transform_edt(np.array(im)) * px)[1])(Image.new('L', (n, n), 255))
    k *= 1 - .3 * np.exp(-(line(rim) / .0022) ** 2)
    hem = rim[((y[rim] < lo[rim] + .035) & (hi[rim] - lo[rim] > .3)).all(1)]
    if len(hem): h = line(hem); k *= 1 - .2 * np.exp(-((h - .0185) / .0011) ** 2) - .2 * np.exp(-((h - .0245) / .0011) ** 2)
    return v * k[..., None]


short = lambda a, reach: np.clip(np.round(a / reach * 32767), -32767, 32767)
index = lambda n, ix, count: (n, 'u2' if count < 65536 else 'u4', ix)
if 'plan' in WHAT: json.dump({**plan, 'stops': stops}, open(PLAN.replace('plan.json', 'plan_site.json'), 'w'), indent=1)
if 'stops' in WHAT:
    for i in range(len(stops)):
        for kind, q in (('pano', 91), ('view', 94)):
            f = f'{SRC}{kind}_{i:02d}.npy'
            if os.path.exists(f): picture(np.load(f), f'{OUT}/stops/{kind}-{i:02d}.webp', q)
if 'depth' in WHAT:
    d = np.load(SRC + 'depth.npz'); pack([('pos', 'i2', short(d['pos'], 32)), index('idx', d['idx'], len(d['pos']))], OUT + '/depth.bin')
if 'people' in WHAT:
    d = np.load(SRC + 'people.npz'); enc = lambda v: np.round(np.sqrt(np.clip(v * BALANCE / RANGE, 0, 1)) * 255); a = [('creases', 'i2', short(yup(np.load(W + '/lab/worn.npy')), 1.6))]
    tee = glb(OUT + '/../tee.glb')
    for k in 'abcd':
        a.append((f'tee_{k}', 'u1', enc(mend(d[f'tee_{k}.light'], *tee, 3))))
        for p in ('fig', 'trs'): n = f'{p}_{k}.'; a += [(n + 'pos', 'i2', short(yup(d[n + 'pos']), 2.2)), (n + 'nrm', 'i1', np.round(yup(d[n + 'nrm']) * 127)), (n + 'light', 'u1', enc(mend(d[n + 'light'], d[n + 'pos'], d[n + 'idx'], 3 if p == 'trs' else 2))), index(n + 'idx', d[n + 'idx'], len(d[n + 'pos']))]
    pack(a, OUT + '/people.bin')
if 'fronts' in WHAT:
    for p in plan['places']:
        for x in p['pieces']:
            f = f"{SRC}shape_{x['slug']}.npz"
            if not os.path.exists(f): continue
            d = np.load(f); at = np.array([x['at'][0], x['y'], x['at'][1]]); pos = yup(pockets(d)) - at; assert np.abs(pos).max() < 1.6, x['slug']
            pack([('pos', 'i2', short(pos, 1.6)), ('nrm', 'i1', np.round(yup(d['nrm']) * 127)), ('sheet', 'u2', np.round(np.clip(d['sheet'] * [1, -1] + [0, 1], 0, 1) * 65535)), index('idx', d['idx'], len(pos))], f"{OUT}/fronts/{x['slug']}.bin")
            v = np.load(f"{SRC}light_{x['slug']}.npy").astype(np.float32); k = np.array([1, 4, 6, 4, 1], np.float32) / 16  # takes the grain out; the light on cloth is softer than this
            for ax in (0, 1) * 4: v = sum(w * np.roll(v, i - 2, ax) for i, w in enumerate(k))
            if x['slug'] not in ('plain-word', 'quiet-crown', 'carry', 'loose-end'): v = tailored(v, d)
            picture(v, f"{OUT}/fronts/{x['slug']}.webp", 90)
