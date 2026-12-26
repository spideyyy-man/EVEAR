# Film chapters 2 and 3: the weave becomes a length of cloth, the cut pieces come free and thread draws them into a shirt.
# args: sew_folder plaster.jpg out_folder first last step samples width
# Metres. The cloth hangs in the plane y = 0, the visitor stands at negative y.
import bpy, sys, math, json, os, time
import numpy as np
from mathutils import Vector
SEW, PLASTER, OUT, A, B, STEP, SPP, WIDE = sys.argv[-8], sys.argv[-7], sys.argv[-6], *map(int, sys.argv[-5:])
sys.path.insert(0, SEW)
bpy.ops.wm.read_factory_settings(use_empty=True)
from cloth import cloth_material, lin, obj, plain, tube, load
sc = bpy.context.scene; T0 = 96; CUT = 122; SEWN = 180
sm = lambda x: (lambda t: t * t * t * (t * (6 * t - 15) + 10))(np.clip(x, 0, 1))
slug = 'the-quiet-one'; mat = cloth_material(slug); mat.node_tree.nodes['dye'].outputs[0].default_value = (*[v * .92 for v in lin('#e9e3d6')], 1)


def woven(m, pitch=.0017, k=16, px=96):
    """the threads the loom has just laid, photographed from above by thread.py, repeated without a seam"""
    im = bpy.data.images.load(os.environ['SWATCH']); im.colorspace_settings.name = 'sRGB'; n_ = im.size[0]; a = np.empty(n_ * n_ * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(n_, n_, 4)[..., :3].mean(-1); a = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
    assert n_ == 18 * px, n_
    cells = a.reshape(9, 2 * px, 9, 2 * px).mean((1, 3)); g = (np.arange(n_) + .5) / (2 * px) - .5; low = np.stack([np.interp(g, np.arange(9), q) for q in cells]); low = np.stack([np.interp(g, np.arange(9), q) for q in low.T], 1); a = a / low
    w = np.linspace(0, 1, 2 * px); a[:2 * px] = a[:2 * px] * w[:, None] + a[-2 * px:] * (1 - w[:, None]); a[:, :2 * px] = a[:, :2 * px] * w + a[:, -2 * px:] * (1 - w); a = a[:-2 * px, :-2 * px]; N_ = k * px
    img = bpy.data.images.new('weave', N_, N_, float_buffer=True, is_data=True); h = np.clip(a, 0, 1.3) / 1.3; img.pixels.foreach_set(np.stack([a * .97, h, h, np.ones_like(h)], -1).astype(np.float32).ravel())
    nt = m.node_tree; L = nt.links; bs = nt.nodes['Principled BSDF']; at = nt.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'cut'; mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = [1 / (pitch * k)] * 3; im = nt.nodes.new('ShaderNodeTexImage'); im.image = img; im.interpolation = 'Cubic'; sp = nt.nodes.new('ShaderNodeSeparateColor')
    L.new(at.outputs['Vector'], mp.inputs[0]); L.new(mp.outputs[0], im.inputs[0]); L.new(im.outputs[0], sp.inputs[0])
    b = nt.nodes.new('ShaderNodeBump'); b.name = 'laid'; b.inputs['Distance'].default_value = .00035; L.new(sp.outputs[1], b.inputs['Height']); L.new(bs.inputs['Normal'].links[0].from_socket, b.inputs['Normal']); L.new(b.outputs[0], bs.inputs['Normal'])
    mx = nt.nodes.new('ShaderNodeMix'); mx.name = 'tone'; mx.data_type = 'FLOAT'; mx.inputs[2].default_value = 1; L.new(sp.outputs[0], mx.inputs[3]); v = nt.nodes.new('ShaderNodeVectorMath'); v.operation = 'SCALE'; src = bs.inputs['Base Color'].links[0].from_socket; to = [l.to_socket for l in src.links]; L.new(src, v.inputs[0]); L.new(mx.outputs[0], v.inputs['Scale'])
    for s_ in to: L.new(v.outputs[0], s_)


if A < CUT: woven(mat)
info = json.load(open(SEW + '/film/shirt.json')); n = info['n']; raw = np.fromfile(SEW + '/film/shirt.pts', '<f4'); uv = raw[:2 * n].reshape(n, 2).astype(float); first = raw[2 * n:].reshape(n, 3).astype(float)
run = np.fromfile(SEW + '/film/shirt.f32', '<f4').reshape(-1, n, 3).astype(float); tri = np.array(info['tri']).reshape(-1, 3); names = info['names']; panel = np.zeros(n, int)
for k, (a, b) in enumerate(names.values()): panel[a:b + 1] = k
import shutil
for e in ('json', 'pts'): pass
# the final, welded look uses the same loader as the studio; stitched seams and hems come from it
I2, V2, T2, F2, uv2, rib, dh, ds, _, _ = load(SEW + '/film', 'shirt')

# where each piece lies on the cloth before it is cut
AT = {'front': (-.31, 0), 'back': (.31, 0), 'sleeveR': (.83, -.05), 'sleeveL': (-.83, -.05), 'band': (-.212, .10)}
flat = np.zeros((n, 3))
for k, (a, b) in names.items(): flat[a:b + 1, 0] = uv[a:b + 1, 0] + AT[k][0]; flat[a:b + 1, 2] = uv[a:b + 1, 1] + AT[k][1]


def dress(o, co, uvw, r=None, h=None, s=None):
    me = o.data; a = me.attributes.new('cut', 'FLOAT_VECTOR', 'CORNER'); a.data.foreach_set('vector', np.c_[uvw[co], np.zeros(len(co))].astype(np.float32).ravel())
    for k, d in (('rib', r), ('dhem', h), ('dseam', s)): me.attributes.new(k, 'FLOAT', 'CORNER').data.foreach_set('value', (np.full(len(co), 0. if k == 'rib' else 9.) if d is None else d[co]).astype(np.float32))


# the pieces, still separate; the weave carries on across the cloth, so nothing shows until they are cut
pieces = obj('pieces', flat, tri, mat); dress(pieces, tri.ravel(), flat[:, [0, 2]], rib, dh, ds)
m = pieces.modifiers.new('t', 'SOLIDIFY'); m.thickness = .0016; m.offset = 0
# the cloth around them
cell = .006; gx = np.arange(-1.45, 1.4501, cell); gz = np.arange(-1.02, .62, cell); GX, GZ = np.meshgrid(gx, gz, indexing='ij'); W_, H_ = GX.shape; sheet = np.c_[GX.ravel(), np.zeros(W_ * H_), GZ.ravel()]
inside = np.zeros((W_, H_), bool)
for f in tri:
    p = flat[f][:, [0, 2]]
    for a, b in ((.34, .33), (.6, .2), (.2, .6), (.2, .2), (1, 0), (0, 1), (0, 0)):
        q = p[0] * a + p[1] * b + p[2] * (1 - a - b); inside[int((q[0] - gx[0]) / cell), int((q[1] - gz[0]) / cell)] = True
quads = [(i * H_ + j, (i + 1) * H_ + j, (i + 1) * H_ + j + 1, i * H_ + j + 1) for i in range(W_ - 1) for j in range(H_ - 1) if not inside[i, j]]
whole = [(i * H_ + j, (i + 1) * H_ + j, (i + 1) * H_ + j + 1, i * H_ + j + 1) for i in range(0, W_ - 1) for j in range(H_ - 1)]
rest = obj('rest', sheet, quads, mat); dress(rest, np.array(quads).ravel(), sheet[:, [0, 2]]); m = rest.modifiers.new('t', 'SOLIDIFY'); m.thickness = .0014; m.offset = 0
uncut = obj('uncut', sheet, whole, mat); dress(uncut, np.array(whole).ravel(), sheet[:, [0, 2]])


# the outline of every piece, so that cut edges run clean on both sides of the scissors
es = np.sort(np.r_[tri[:, :2], tri[:, 1:], tri[:, [2, 0]]], 1); eu, ec = np.unique(es, axis=0, return_counts=True); rim = eu[ec == 1]; rd = np.bincount(rim.ravel(), minlength=n); on = rd == 2
def trim(p):
    for _ in range(4):
        t = np.zeros_like(p); np.add.at(t, rim[:, 0], p[rim[:, 1]]); np.add.at(t, rim[:, 1], p[rim[:, 0]]); p = p.copy(); p[on] = .5 * p[on] + .25 * t[on]
    return p
flat = trim(flat); from mathutils.kdtree import KDTree
line = np.concatenate([flat[rim[:, 0]] * (1 - t) + flat[rim[:, 1]] * t for t in np.linspace(0, 1, 7)[:-1]]); kd = KDTree(len(line)); [kd.insert(q, i) for i, q in enumerate(line)]; kd.balance()
q4 = np.array(quads); use = np.bincount(q4.ravel(), minlength=len(sheet)); near = np.zeros(W_ * H_, bool); near[np.flatnonzero((use > 0) & (use < 4))] = True
cutsheet = sheet.copy()
for i in np.flatnonzero(near):
    c_, _, d_ = kd.find(sheet[i])
    if d_ < .0125: cutsheet[i] = c_


def wave(x, z, t, calm):
    """air moving down a hanging length of cloth"""
    slack = np.clip((.62 - z) / 1.6, 0, 1)
    calm = calm * float(sm((t - 98) / 20))  # still while the lens is a hand's width away
    return calm * slack * (.030 * np.sin(x * 3.1 + t * .11 + 1.2 * z) + .016 * np.sin(x * 7.3 - t * .16 + 2.1 * z + 1) + .006 * np.sin(x * 15 + t * .2 - 3 * z))


# wall, roller and light: the same clay plaster and window as the display it will hang in
wall = plain('wall', (.3, .3, .3), .93); nt = wall.node_tree; bs = nt.nodes['Principled BSDF']; tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (.3, .3, .3); im = nt.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(PLASTER)
nt.links.new(tc.outputs['Object'], mp.inputs[0]); nt.links.new(mp.outputs[0], im.inputs[0]); mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; mx.inputs[7].default_value = (*[v * 1.12 for v in lin('#8c4a35')], 1); nt.links.new(im.outputs[0], mx.inputs[6]); nt.links.new(mx.outputs[2], bs.inputs['Base Color'])
bpy.ops.mesh.primitive_plane_add(size=14, location=(0, .74, 0), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(wall)
roller = tube('roller', np.array([(-1.6, .022, .62), (1.6, .022, .62)]), .024, plain('beam', (.40, .26, .15), .5))


def area(loc, look, size, e, col):
    l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = size; l.energy = e; l.color = col; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o


area((-2.6, -1.1, .8), (0, 0, -.3), (.8, 1.9), 125, (1, .90, .76)); area((2.8, -2.6, .3), (0, 0, -.3), (2.6, 2.6), 11, (.72, .82, 1)); area((-.3, -.5, 2.2), (0, 0, -.2), (.6, .6), 18, (1, .86, .68))
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.5, .58, .72, 1); sc.world.node_tree.nodes['Background'].inputs[1].default_value = .12

# seams: one thread per few stitches, taut between the two edges until they meet
sew = np.array(info['sew']); order = np.arange(len(sew)); pick = sew[order % 2 == 0]
threads = bpy.data.curves.new('threads', 'CURVE'); threads.dimensions = '3D'; threads.bevel_depth = .00042; threads.bevel_resolution = 1; threads.materials.append(plain('thread', (.78, .66, .48), .6)); sc.collection.objects.link(bpy.data.objects.new('threads', threads))

# the finished shirt, seams closed, once every edge has met
done = obj('done', V2[np.unique(F2)], np.searchsorted(np.unique(F2), F2), mat); used = np.unique(F2); dress(done, T2.ravel(), uv2 + np.c_[panel * .37, panel * .26], rib, dh, ds); s_ = done.modifiers.new('s', 'SUBSURF'); s_.levels = s_.render_levels = 1; s_ = done.modifiers.new('t', 'SOLIDIFY'); s_.thickness = .0018; s_.offset = 0
root = np.arange(n)
def find(i):
    while root[i] != i: root[i] = root[root[i]]; i = root[i]
    return i
for i, j in info['sew']: root[find(i)] = find(j)
R = np.array([find(i) for i in range(n)])
def closed(V): S = np.zeros_like(V); C = np.zeros(n); np.add.at(S, R, V); np.add.at(C, R, 1); return S[R] / C[R][:, None]

nickel = plain('nickel', (.62, .58, .52), .28, 1.); oak = plain('oak', (.42, .27, .15), .45); nw, sh, slope = info['shoulder']; half = sh - .036
bar = tube('hanger', np.array([(x, 0, -.022 - (slope * .96 + .006) * max(0, abs(x) - nw * .35) / (sh - nw * .35)) for x in np.linspace(-half, half, 41)]), .0085, oak)
an = np.linspace(-.5 * math.pi, 1.02 * math.pi, 30); hook = tube('hook', np.r_[[(0, 0, -.02), (0, 0, .058)], np.c_[.021 * np.cos(an), np.zeros(30), .083 + .021 * np.sin(an)]], .0021, nickel)

# tailor's chalk: the pattern is drawn on the cloth before the scissors follow it
nxt = {}; [nxt.setdefault(a, []).append(b) or nxt.setdefault(b, []).append(a) for a, b in rim.tolist()]; loops = []; seen = set()
for a in nxt:
    if a in seen: continue
    way = [a]; seen.add(a)
    while True:
        b = next((q for q in nxt[way[-1]] if q not in seen), None)
        if b is None: break
        way.append(b); seen.add(b)
    if len(way) > 20: loops.append(flat[way + way[:1]])
chalk = bpy.data.curves.new('chalk', 'CURVE'); chalk.dimensions = '3D'; chalk.bevel_depth = .0011; chalk.bevel_resolution = 0; chalk.materials.append(plain('chalk', (.10, .20, .42), .95)); sc.collection.objects.link(bpy.data.objects.new('chalk', chalk))


def draw_chalk(f):
    chalk.splines.clear()
    if f >= CUT: return
    for q, way in enumerate(loops):
        k = float(sm((f - 106 - q * .8) / 11)); m = int(k * len(way))
        if m < 2: continue
        p = way[:m].copy(); p[:, 1] = wave(p[:, 0], p[:, 2], f, 1.) + .0008; w = 1.02 + .16 * np.sin(np.arange(m) * 1.7) * np.sin(np.arange(m) * .37 + q)
        s_ = chalk.splines.new('POLY'); s_.points.add(m - 1); s_.points.foreach_set('co', np.c_[p, np.ones(m)].astype(np.float32).ravel()); s_.points.foreach_set('radius', w.astype(np.float32))


cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; cam.sensor_width = 36; cam.clip_start = .002; cam.dof.use_dof = True
# position, look, lens, f-stop. It leaves the weave where the loom chapter ends and arrives where the shop begins.
CAM = {96: (0, -.052, -.016, 0, 0, .001, 46, 9.), 104: (.05, -.26, -.06, .02, 0, .0, 46, 5.6), 118: (.34, -1.55, -.30, .05, 0, -.18, 40, 4.), 132: (.10, -2.35, -.34, 0, 0, -.26, 38, 5.6), 150: (-.95, -1.55, -.10, -.02, 0, -.24, 40, 4.), 166: (-.62, -1.25, .02, .02, 0, -.22, 42, 4.), 180: (-.34, -1.62, -.18, 0, 0, -.31, 44, 5.6), 191: (-.12, -1.72, -.27, 0, 0, -.33, 44, 5.6)}


def spline(f):
    ks = sorted(CAM); K = np.array([CAM[k] for k in ks], float); K[:, 1] = np.log(-K[:, 1])  # pulling back feels even when distance grows by proportion
    i = int(np.clip(np.searchsorted(ks, f, 'right') - 1, 0, len(ks) - 2)); h = ks[i + 1] - ks[i]; t = np.clip((f - ks[i]) / h, 0, 1)
    d = lambda j: np.zeros(K.shape[1]) if j in (0, len(ks) - 1) else (K[j + 1] - K[j - 1]) / (ks[j + 1] - ks[j - 1])
    q = (2*t**3 - 3*t**2 + 1) * K[i] + (t**3 - 2*t**2 + t) * h * d(i) + (3*t**2 - 2*t**3) * K[i + 1] + (t**3 - t**2) * h * d(i + 1); q[1] = -math.exp(q[1]); return q


def build(f):
    cut = f >= CUT; sh_ = cutsheet if cut else sheet; air = wave(sh_[:, 0], sh_[:, 2], f, 1.); uncut.hide_render = cut; rest.hide_render = not cut or f > CUT + 16
    v = sh_.copy(); v[:, 1] = air
    if cut:
        # what is left of the cloth lets go of the roller and falls, its top edge folding over
        t = max(0, f - CUT - 1) / 24; g = np.clip((v[:, 2] + 1.02) / 1.64, 0, 1); v[:, 2] -= 4.905 * t * t * (1.05 - .25 * g); v[:, 1] += t * (.10 + .9 * g * g * t) + .05 * t * np.sin(v[:, 0] * 9 + f * .5); rest.data.vertices.foreach_set('co', v.astype(np.float32).ravel()); rest.data.update()
    else: uncut.data.vertices.foreach_set('co', v.astype(np.float32).ravel()); uncut.data.update()
    # pieces: with the cloth, then through the air to where the sewing starts, then the sewing itself
    p = flat.copy(); p[:, 1] = wave(flat[:, 0], flat[:, 2], f, 1.) - .0004
    go = np.array([{'front': 0, 'back': 3, 'sleeveR': 5, 'sleeveL': 4, 'band': 7}[k] for k in names])[panel]; a = sm((f - CUT - 2 - go) / 20)[:, None]
    start = run[0] if len(run) else first; p = p * (1 - a) + start * a; p[:, 1] -= np.sin(math.pi * a[:, 0]) * np.array([.16, -.12, .10, .10, .22])[panel]
    p[:, 2] += np.sin(math.pi * a[:, 0]) * .035 * np.sin(uv[:, 0] * 6 + panel)
    k = np.clip((f - (CUT + 25)) / (SEWN - CUT - 25), 0, 1); is_done = f >= SEWN
    if k > 0: j = (1 - (1 - k) ** 1.5) * (len(run) - 1); i = min(int(j), len(run) - 2); w = j - i; p = run[i] * (1 - w) + run[i + 1] * w
    p = trim(p)
    pieces.hide_render = is_done or f < CUT; done.hide_render = not is_done
    if is_done: done.data.vertices.foreach_set('co', closed(run[-1])[used].astype(np.float32).ravel()); done.data.update()
    else: pieces.data.vertices.foreach_set('co', p.astype(np.float32).ravel()); pieces.data.update()
    draw_chalk(f); threads.splines.clear(); reach = sm((f - (CUT + 14)) / 14)
    if 0 < reach and not is_done:
        for q, (i, j) in enumerate(pick):
            if sm((f - (CUT + 14) - (q % 23) * .35) / 6) <= 0: continue
            e, d = p[i], p[j]; gap = np.linalg.norm(d - e)
            if gap < .0025: continue
            grow = sm((f - (CUT + 14) - (q % 23) * .35) / 6); t = np.linspace(0, grow, 7)[:, None]; pts = e + (d - e) * t; pts[:, 2] -= .10 * gap * (4 * t * (1 - t))[:, 0] * (1 - k)
            s = threads.splines.new('POLY'); s.points.add(6); s.points.foreach_set('co', np.c_[pts, np.ones(7)].astype(np.float32).ravel())
    up = sm((f - (CUT + 16)) / 20)
    for o in (bar, hook): o.location = (0, 0, .5 * (1 - up)); o.hide_render = bool(up <= 0)
    roller.location.z = .9 * sm((f - CUT - 6) / 22)
    # from across the room the threads close up into plain cloth
    if f < CUT and A < CUT: k_ = 1 - sm((f - 104) / 16); mat.node_tree.nodes['laid'].inputs['Strength'].default_value = .9 * k_; mat.node_tree.nodes['tone'].inputs[0].default_value = k_
    if os.environ.get('TALL'): cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 20.25 * (1.3 + .9 * float(sm((f - 100) / 24)) - .5 * float(sm((f - 150) / 30)))  # a phone stands further back
    q = spline(f); co.location = q[:3]; look = Vector(q[3:6]); co.rotation_euler = (look - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.lens = q[6]; cam.dof.aperture_fstop = q[7] * (1 if f > 110 else 1); cam.dof.focus_distance = max(.02, (look - co.location).length - (.02 if f > 150 else 0)) if f > 118 else max(.02, (look - co.location).length + float(wave(np.array(q[3]), np.array(q[5]), f, 1.)))


r = sc.render; r.engine = 'CYCLES'; c = sc.cycles; c.samples = SPP; c.adaptive_threshold = .04; c.use_denoising = True; c.max_bounces = 4; c.caustics_reflective = c.caustics_refractive = False
r.resolution_x, r.resolution_y = WIDE, round(WIDE * (16 / 9 if os.environ.get('TALL') else 9 / 16)); sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .25
for f in range(A, B + 1, STEP):
    p = f'{OUT}/{f:04d}.png'
    if os.path.exists(p) and os.path.getsize(p) > 1000: continue
    t = time.time(); build(f)
    if os.environ.get('DRY'): print('LOOPS', f, len(loops), [len(q) for q in loops], len(chalk.splines), round(cam.dof.focus_distance, 3), flush=True); continue
    r.filepath = p; bpy.ops.render.render(write_still=True); print('SHOT', f, round(time.time() - t, 1), flush=True)
