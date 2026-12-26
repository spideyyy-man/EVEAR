"""Cloth for the photographs, the film and the shop: how each product is woven, and the sewn pieces themselves."""
import bpy, math, json
import numpy as np
from mathutils import Vector, noise

CLOTH = {  # weave, fibre length m, fibres per m2, roughness, sheen, bump
    'the-quiet-one': ('jersey', .0011, 90e3, .92, .18, .5), 'paper-thread': ('slub', .0016, 60e3, .95, .1, 1.), 'the-negative-space': ('poplin', .0008, 30e3, .82, .12, .5),
    'second-skin': ('jersey', .0008, 60e3, .88, .2, .4), 'field-study': ('twill', .0012, 60e3, .95, .1, 1.), 'the-symbol': ('satin', .0005, 0, .42, .35, .25),
    'first-light': ('jersey', .0010, 80e3, .92, .18, .5), 'plain-word': ('jersey', .0014, 110e3, .95, .15, .8), 'undertone': ('jersey', .0016, 160e3, .96, .3, .8),
    'low-voice': ('fleece', .0024, 260e3, .97, .45, .7), 'open-letter': ('canvas', .0013, 60e3, .95, .1, 1.), 'margin': ('oxford', .0009, 40e3, .88, .12, .7),
    'long-line': ('twill', .0009, 40e3, .9, .1, .6), 'second-draft': ('jersey', .0018, 170e3, .96, .3, .8), 'half-measure': ('twill', .0010, 50e3, .92, .1, .8),
    'carry': ('canvas', .0016, 50e3, .95, .08, 1.6), 'loose-end': ('wool', .0045, 420e3, .97, .5, 1.2), 'quiet-crown': ('knit', .0022, 260e3, .97, .4, 1.),
}
lin = lambda h: tuple(((c / 255 + .055) / 1.055) ** 2.4 if c / 255 > .04045 else c / 255 / 12.92 for c in (int(h[i:i + 2], 16) for i in (1, 3, 5)))


class G:
    """small expressions as shader nodes"""
    def __init__(s, m): s.t = m.node_tree
    def n(s, kind, **kw):
        x = s.t.nodes.new(kind)
        for k, v in kw.items(): setattr(x, k, v)
        return x
    def op(s, o, a, b=0., c=None):
        x = s.n('ShaderNodeMath', operation=o)
        for i, v in enumerate((a, b) if c is None else (a, b, c)):
            if isinstance(v, (int, float)): x.inputs[i].default_value = v
            else: s.t.links.new(v, x.inputs[i])
        return x.outputs[0]
    def link(s, a, b): s.t.links.new(a, b)


def cloth_material(slug, per_object=False):
    """per_object: the dye comes from each object's own colour"""
    kind, _, _, rough, sheen, bump = CLOTH[slug]
    m = bpy.data.materials.new('cloth'); m.use_nodes = True; g = G(m); bs = m.node_tree.nodes['Principled BSDF']
    uv = g.n('ShaderNodeAttribute', attribute_name='cut').outputs['Vector']; sep = g.n('ShaderNodeSeparateXYZ'); g.link(uv, sep.inputs[0]); u, v = sep.outputs[0], sep.outputs[1]
    at = lambda name: g.n('ShaderNodeAttribute', attribute_name=name).outputs['Fac']
    wob = g.n('ShaderNodeTexNoise'); wob.inputs['Scale'].default_value = 260; wob.inputs['Detail'].default_value = 2; g.link(uv, wob.inputs['Vector']); w = wob.outputs[0]
    S = lambda x, pitch, amp=0.: g.op('SINE', g.op('ADD', g.op('MULTIPLY', x, 2 * math.pi / pitch), g.op('MULTIPLY', w, amp)))
    A = lambda a, b: g.op('ADD', a, b); M = lambda a, b: g.op('MULTIPLY', a, b)
    P = {'jersey': .0011, 'fleece': .0014, 'poplin': .0008, 'slub': .0013, 'twill': .0014, 'canvas': .0015, 'oxford': .0014, 'satin': .0006, 'wool': .0035, 'knit': .004}[kind]
    if kind in ('jersey', 'fleece'): h = A(g.op('ABSOLUTE', S(u, P * 2)), M(S(A(v, M(g.op('ABSOLUTE', S(u, P * 2)), P * .3)), P * 1.1), .45))
    elif kind == 'twill': h = A(S(A(u, v), P, 1.2), M(S(g.op('SUBTRACT', u, v), P * .5), .3))
    elif kind in ('wool', 'knit'): h = A(S(u, P, 1.), M(S(v, P * .7, 2.), .4))
    elif kind == 'satin': h = S(A(u, M(v, .25)), P, 1.)
    else: h = A(M(S(u, P, 1.5), S(v, P, 1.5)), M(S(A(u, v), P), .12))
    if kind == 'slub':
        str1 = g.n('ShaderNodeTexNoise'); mp = g.n('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (22, 900, 1); g.link(uv, mp.inputs[0]); g.link(mp.outputs[0], str1.inputs['Vector']); str1.inputs['Scale'].default_value = 1
        h = A(h, M(g.op('GREATER_THAN', str1.outputs[0], .62), 1.4))
    rib = at('rib'); hr = M(S(u, .0036), 2.4)
    h = A(M(h, g.op('SUBTRACT', 1, rib)), M(hr, rib))
    # stitching: two needle rows beside every hem, one groove along every seam
    dh, ds = at('dhem'), at('dseam')
    row = lambda d, x, wd: g.op('LESS_THAN', g.op('ABSOLUTE', g.op('SUBTRACT', d, x)), wd)
    dash = g.op('GREATER_THAN', S(u, .0032), -.55)
    st = A(row(dh, .0185, .0006), row(dh, .0245, .0006))
    if kind in ('twill', 'canvas', 'oxford'): st = A(st, row(ds, .0055, .0005)); dash = 1. if False else g.op('GREATER_THAN', S(A(u, v), .0032), -.5)
    thread = M(st, dash)
    groove = g.op('EXPONENT', M(M(ds, ds), -1 / .0016 ** 2))
    fine = g.n('ShaderNodeBump'); fine.inputs['Strength'].default_value = min(1, .55 * bump); fine.inputs['Distance'].default_value = .00025 * bump; g.link(h, fine.inputs['Height'])
    big = g.n('ShaderNodeBump'); big.inputs['Strength'].default_value = .8; big.inputs['Distance'].default_value = .0011
    lum = g.n('ShaderNodeTexNoise'); lum.inputs['Scale'].default_value = 38; lum.inputs['Detail'].default_value = 5; g.link(uv, lum.inputs['Vector'])
    g.link(A(g.op('SUBTRACT', M(lum.outputs[0], .9), M(groove, 1.2)), g.op('SUBTRACT', M(thread, .35), M(st, .5))), big.inputs['Height']); g.link(fine.outputs[0], big.inputs['Normal']); g.link(big.outputs[0], bs.inputs['Normal'])
    col = g.n('ShaderNodeObjectInfo') if per_object else g.n('ShaderNodeRGB'); col.name = 'dye'
    # dye: a little uneven, paler where seams and hems rub, darker in the valleys of the weave
    big_n = g.n('ShaderNodeTexNoise'); big_n.inputs['Scale'].default_value = 7; big_n.inputs['Detail'].default_value = 3; g.link(uv, big_n.inputs['Vector'])
    val = A(A(.90, M(big_n.outputs[0], .14)), A(M(h, .045 * bump), g.op('SUBTRACT', M(thread, .10), M(groove, .22))))
    if slug == 'field-study': val = A(val, M(g.op('EXPONENT', M(g.op('MINIMUM', ds, dh), -160)), .16))
    fib = g.n('ShaderNodeTexNoise'); mp = g.n('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (900, 90, 1); g.link(uv, mp.inputs[0]); g.link(mp.outputs[0], fib.inputs['Vector']); fib.inputs['Scale'].default_value = 1
    val = A(val, M(g.op('SUBTRACT', fib.outputs[0], .5), .28 if kind in ('fleece', 'wool', 'slub', 'jersey', 'knit') else .14))
    mx = g.n('ShaderNodeVectorMath', operation='SCALE'); g.link(col.outputs['Color'], mx.inputs[0]); g.link(val, mx.inputs['Scale']); g.link(mx.outputs[0], bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value = rough; bs.inputs['Sheen Weight'].default_value = sheen; bs.inputs['Sheen Roughness'].default_value = .45; bs.inputs['Specular IOR Level'].default_value = .5 if kind == 'satin' else .22
    if kind == 'satin': bs.inputs['Anisotropic'].default_value = .55
    # thin cloth lets some light through
    if kind in ('jersey', 'poplin', 'oxford', 'slub', 'satin') and slug not in ('plain-word', 'undertone', 'second-draft'):
        tr = g.n('ShaderNodeBsdfTranslucent'); g.link(mx.outputs[0], tr.inputs[0]); mix = g.n('ShaderNodeMixShader'); mix.inputs[0].default_value = .14
        g.link(bs.outputs[0], mix.inputs[1]); g.link(tr.outputs[0], mix.inputs[2]); g.link(mix.outputs[0], m.node_tree.nodes['Material Output'].inputs[0])
    return m


def plain(name, col, rough=.6, metal=0., spec=.5):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Specular IOR Level'].default_value = spec
    return m


def obj(name, V, F, mat, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(int(i) for i in f) for f in F]); me.materials.append(mat)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def tube(name, pts, r, mat):
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 5; s = c.splines.new('POLY'); s.points.add(len(pts) - 1)
    s.points.foreach_set('co', np.c_[pts, np.ones(len(pts))].astype(np.float32).ravel()); c.materials.append(mat); s.use_smooth = True
    o = bpy.data.objects.new(name, c); bpy.context.scene.collection.objects.link(o); return o


def clear(V, F, panel, names, gap=.0028, cell=.004):
    """a folded piece is seen from above: lift every layer clear of the ones that lie under it"""
    rank = np.array([1 if k.startswith('front') else 2 if k.startswith(('pocket', 'placket')) else 3 if k.startswith(('band', 'hood', 'collar', 'stand', 'neck')) else 0 for k in names])[panel]
    if not rank.any(): return V
    # the front wraps round to the back of the fold: what faces down there lies under everything
    N = np.zeros_like(V); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    for j in range(3): np.add.at(N, F[:, j], fn)
    nz, E = N[:, 2], np.r_[F[:, :2], F[:, 1:], F[:, [2, 0]]]
    for _ in range(12): t = nz.copy(); np.add.at(t, E[:, 0], nz[E[:, 1]]); np.add.at(t, E[:, 1], nz[E[:, 0]]); nz = t / (1 + np.bincount(E.ravel(), minlength=len(V)))
    # folded twice, the lower flaps face up again deep inside: only the one sheet joined to the very top is the front
    w = np.flatnonzero(rank == 1); top = w[V[w, 2] > np.quantile(V[w, 2], .7)]; nz *= np.sign(nz[top].sum()); size = np.median(nz[top][nz[top] > 0]); full = (rank == 1) & (nz > .4 * size); ef = E[full[E].all(1)]; sheet = np.arange(len(V))
    while True:
        t = sheet.copy(); np.minimum.at(t, ef[:, 0], sheet[ef[:, 1]]); np.minimum.at(t, ef[:, 1], sheet[ef[:, 0]]); t = t[t]
        if (t == sheet).all(): break
        sheet = t
    ids = np.unique(sheet[top[full[top]]]); face = full & (sheet == max(ids, key=lambda i: V[full & (sheet == i), 2].sum()))
    for _ in range(4): t = face.copy(); t[E[face[E[:, 0]], 1]] = True; t[E[face[E[:, 1]], 0]] = True; face = t & (rank == 1) & (nz > 0)
    # a pinch that turned over inside the sheet still belongs to it: close holes up to three stitches wide
    grown = face.copy()
    for _ in range(3): t = grown.copy(); t[E[grown[E[:, 0]], 1]] = True; t[E[grown[E[:, 1]], 0]] = True; grown = t & (rank == 1)
    for _ in range(3): t = grown.copy(); t[E[~grown[E[:, 0]], 1]] = False; t[E[~grown[E[:, 1]], 0]] = False; grown = t
    face |= grown
    rank[(rank == 1) & ~face] = 0
    V = V.copy(); lo = V[:, :2].min(0) - .03; nx, ny = np.ceil((V[:, :2].max(0) + .03 - lo) / cell).astype(int)
    own = np.zeros(len(V), int); np.maximum.at(own, F.ravel(), rank[F].min(1).repeat(3)); H = np.full((nx, ny), -9.)
    e = np.r_[F[:, :2], F[:, 1:], F[:, [2, 0]]]
    for k in range(4):
        f = F[rank[F].min(1) == k]
        if len(f) == 0: continue
        me = np.unique(f)
        if k:
            q = ((V[me, :2] - lo) / cell).astype(int); up = np.zeros(len(V)); up[me] = np.maximum(0, H[q[:, 0], q[:, 1]] + gap - V[me, 2]); up[up > .05] = 0; need = up.copy()
            for _ in range(14):  # the lift spreads softly, as cloth over a bump
                t = up.copy(); c = np.ones(len(V)); np.add.at(t, e[:, 0], up[e[:, 1]]); np.add.at(t, e[:, 1], up[e[:, 0]]); np.add.at(c, e.ravel(), 1); up = np.maximum(t / c, need)
            mask = np.zeros(len(V), bool); mask[me] = True; V[mask, 2] += up[mask]
            # a pressed face bridges what lies under it: long soft slopes, a fifth of its own small creases, never below the layer beneath
            if k == 1:
                m = np.zeros(len(V), bool); m[np.unique(F[rank[F].min(1) == 1])] = True; ee = e[m[e].all(1)]; z = V[:, 2].copy(); at = ((V[me, :2] - lo) / cell).astype(int); floor = np.full(len(V), -9.); floor[me] = H[at[:, 0], at[:, 1]] + gap
                inner = m & (V[:, 0] > V[me, 0].min() + .012) & (V[:, 0] < V[me, 0].max() - .012) & (V[:, 1] > V[me, 1].min() + .012) & (V[:, 1] < V[me, 1].max() - .012); deg = np.bincount(ee.ravel(), minlength=len(V)) + 1.
                for _ in range(160):
                    t = z.copy(); np.add.at(t, ee[:, 0], z[ee[:, 1]]); np.add.at(t, ee[:, 1], z[ee[:, 0]]); t /= deg; z[inner] = np.maximum(t, floor)[inner]
                for _ in range(10): t = z.copy(); np.add.at(t, ee[:, 0], z[ee[:, 1]]); np.add.at(t, ee[:, 1], z[ee[:, 0]]); z[inner] = (t / deg)[inner]
                V[inner, 2] = z[inner] + .2 * np.clip(V[inner, 2] - z[inner], -.004, .004) + .0006
                # nothing underneath may poke through it
                roof = np.full((nx, ny), 9.); cf = V[f]
                for a, b in ((1, 0), (0, 1), (0, 0), (.5, .5), (.5, 0), (0, .5), (.33, .33)): p = cf[:, 0] * a + cf[:, 1] * b + cf[:, 2] * (1 - a - b); q = ((p[:, :2] - lo) / cell).astype(int); np.minimum.at(roof, (q[:, 0], q[:, 1]), p[:, 2])
                lie = np.flatnonzero(rank == 0); q = ((V[lie, :2] - lo) / cell).astype(int); V[lie, 2] = np.minimum(V[lie, 2], roof[q[:, 0], q[:, 1]] - .0025)
        # height of this layer, sampled across every face
        for a, b in ((1, 0), (0, 1), (0, 0), (.5, .5), (.5, 0), (0, .5), (.33, .33)):
            p = V[f[:, 0]] * a + V[f[:, 1]] * b + V[f[:, 2]] * (1 - a - b); q = ((p[:, :2] - lo) / cell).astype(int); np.maximum.at(H, (q[:, 0], q[:, 1]), p[:, 2])
        G = H.copy()
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1): G = np.maximum(G, np.roll(np.roll(H, dx, 0), dy, 1))
        H = G
    return V


def load(IN, slug):
    """the sewn piece, stitches closed, with cut coordinates, hem and seam distances"""
    info = json.load(open(f'{IN}/{slug}.json')); n = info['n']
    V = np.fromfile(f'{IN}/{slug}.f32', '<f4').reshape(-1, n, 3)[-1].astype(float); uv = np.fromfile(f'{IN}/{slug}.pts', '<f4')[:2 * n].reshape(n, 2).astype(float)
    T = np.array(info['tri']).reshape(-1, 3); part = np.array(info['part'])
    root = np.arange(n)
    def find(i):
        while root[i] != i: root[i] = root[root[i]]; i = root[i]
        return i
    for i, j in info['sew']:
        a, b = find(i), find(j)
        if a != b: root[a] = b
    R = np.array([find(i) for i in range(n)]); S = np.zeros_like(V); C = np.zeros(n); np.add.at(S, R, V); np.add.at(C, R, 1); V = S[R] / C[R][:, None]
    panel = np.zeros(n, int)
    for k, (a, b) in enumerate(info['names'].values()): panel[a:b + 1] = k
    names = list(info['names'])
    F = R[T]; ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])
    if IN.replace('\\', '/').rstrip('/').endswith('/f'): V = clear(V, F[ok], panel, names)
    # hems run even: the cut edge is relaxed along itself
    es, ec = np.unique(np.sort(np.r_[F[ok][:, :2], F[ok][:, 1:], F[ok][:, [2, 0]]], 1), axis=0, return_counts=True); rim = es[ec == 1]; on = np.bincount(rim.ravel(), minlength=n) == 2
    for _ in range(8): t = np.zeros_like(V); np.add.at(t, rim[:, 0], V[rim[:, 1]]); np.add.at(t, rim[:, 1], V[rim[:, 0]]); V[on] = .5 * V[on] + .25 * t[on]
    if slug == 'half-measure' and IN.replace('\\', '/').rstrip('/').endswith('/f'):  # the crotch corner is tucked under
        xl = np.where(V[:, 1] < -.11, -.262, -.262 + (V[:, 1] + .11) * .75); w = V[:, 0] < xl; V[w, 0] = xl[w] + .6 * (xl[w] - V[w, 0]); V[w, 2] = np.minimum(V[w, 2], .02)
    def dist(ids):
        d = np.full(n, 9.)
        ids = np.array(sorted(set(ids)), int)
        for k in range(len(names)):
            I, J = np.flatnonzero(panel == k), ids[panel[ids] == k] if len(ids) else []
            if len(J) == 0: continue
            for s in range(0, len(I), 1500): d[I[s:s + 1500]] = np.sqrt(((uv[I[s:s + 1500], None] - uv[None, J]) ** 2).sum(-1)).min(1)
        return d
    hems = [i for k, v in info['edges'].items() if k.split('.')[1].startswith(('hem', 'cuff', 'waist', 'top', 'face')) for i in v if not k.startswith(('band', 'collar', 'pocket', 'strap'))]
    rib = (part == 1).astype(float)
    dh = np.where(rib > 0, 9, dist(hems)); ds = dist([i for p in info['sew'] for i in p])
    return info, V, T[ok], F[ok], uv, rib, dh, ds, panel, names


def garment(IN, slug, mat):
    info, V, T, F, uv, rib, dh, ds, panel, names = load(IN, slug)
    used = np.unique(F); idx = np.zeros(len(V), int); idx[used] = np.arange(len(used))
    o = obj('piece', V[used], idx[F], mat); me = o.data
    co = T.ravel()
    a = me.attributes.new('cut', 'FLOAT_VECTOR', 'CORNER'); off = panel * .37
    a.data.foreach_set('vector', np.c_[uv[co] + np.c_[off[co], off[co] * .7], np.zeros(len(co))].astype(np.float32).ravel())
    for k, d in (('rib', rib), ('dhem', dh), ('dseam', ds)):
        a = me.attributes.new(k, 'FLOAT', 'CORNER'); a.data.foreach_set('value', d[co].astype(np.float32))
    # hems and collars are turned over, so they are twice as thick
    g = o.vertex_groups.new(name='thick'); w = np.where(dh < .026, 1, .45); w = np.where(rib > 0, 1, w)
    for i in range(len(used)): g.add([i], float(w[used[i]]), 'REPLACE')
    me.validate()  # welded seams can leave doubled faces, which crash the solidify modifier
    s = o.modifiers.new('sub', 'SUBSURF'); s.levels = s.render_levels = 1
    s = o.modifiers.new('thick', 'SOLIDIFY'); s.thickness = {'fleece': .0042, 'wool': .0036, 'canvas': .0022}.get(CLOTH[slug][0], .0017); s.offset = 0; s.vertex_group = 'thick'
    return o, info, V, F


def beanie(mat):
    nu, nv = 384, 48; V = []
    for j in range(nv):
        t = j / (nv - 1)
        # outer wall down from the crown, then the turned-up fold
        if t < .72: s = t / .72; r = .098 * math.sin(min(1, s * 1.25) * math.pi / 2) ** .62 * (1 - .05 * s); z = .172 * (1 - s ** 1.7); fold = 0
        else: s = (t - .72) / .28; r = .0985 + .008 * math.sin(math.pi * min(1, s * 1.4) / 2); z = .072 * s; fold = 1
        for i in range(nu):
            a = 2 * math.pi * i / nu; k = noise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, z * 14)))
            rr = r * (1 + .05 * k) + .0011 * math.cos(a * 96) * (1 if r > .03 else 0)
            V.append((rr * math.cos(a), rr * math.sin(a) * .8, z + .006 * noise.noise(Vector((math.cos(a) * 1.5, math.sin(a) * 1.5, 7)))))
    F = [(j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i) for j in range(nv - 1) for i in range(nu)]
    o = obj('piece', V, F, mat); me = o.data; n = len(me.loops)
    # opened flat along the back; the turned-up fold is a piece of its own, as it faces the other way
    J, I = np.divmod(np.arange(len(F)), nu); U = np.stack([np.c_[(I + i) * 2 * math.pi / nu * .09, (J + j) / (nv - 1) * .3 + .05 * (J / (nv - 1) >= .72)] for j, i in ((0, 0), (0, 1), (1, 1), (1, 0))], 1).reshape(-1, 2)
    a = me.attributes.new('cut', 'FLOAT_VECTOR', 'CORNER'); a.data.foreach_set('vector', np.c_[U, np.zeros(n)].astype(np.float32).ravel())
    for k, v in (('rib', .0), ('dhem', 9.), ('dseam', 9.)): me.attributes.new(k, 'FLOAT', 'CORNER').data.foreach_set('value', np.full(n, v, np.float32))
    s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = .004
    return o, {'kind': 'cap'}, np.array(V), np.array([f[:3] for f in F])


