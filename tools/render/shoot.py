# Photographs the store. args: work_folder job...
#   pano:<n> view:<n>          what a person sees from stop n, all round and straight ahead (linear light, npy)
#   light:<slug>[,<slug>]      the light on a displayed piece, laid out flat like its pattern, plus its shape
#   depth                      the simplified room the photographs are projected on
#   look:<x,y,z>:<x,y,z>:<file> a quick test picture
import bpy, sys, math, json, os, time
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

A = sys.argv[sys.argv.index('--') + 1:]; W, JOBS = A[0], A[1:]
OUT = W + '/store/out'; os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=W + '/store/store.blend'); sc = bpy.context.scene
for o in bpy.data.objects: o.modifiers.clear()
PLAN = json.load(open(W + '/store/plan_out.json')); EYE = 1.58
P = lambda x, y, z: Vector((x, -z, y))
STOPS = [dict(at=[0, 7.5], look=[-.5, 1.25, -7]), dict(at=[-.35, 5.9], look=[-.5, 1.25, -7])]
STOPS += [dict(at=p['stand'], look=[p['at'][0], 1.36, p['at'][1]]) for p in PLAN['places']]
ft = PLAN['fitting']; STOPS += [dict(at=ft['stand'], look=[ft['stand'][0], 1.08, ft['z']]), dict(at=[-1.6, -1.9], look=[-3.6, 1.2, -6.5])]
json.dump(STOPS, open(W + '/store/stops.json', 'w'))

sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.max_bounces = 6; cy.diffuse_bounces = 5; cy.glossy_bounces = 3; cy.caustics_reflective = cy.caustics_refractive = False; cy.sample_clamp_indirect = 6
cy.use_adaptive_sampling = True; cy.adaptive_threshold = .03; cy.use_denoising = True; cy.denoising_prefilter = 'ACCURATE'; cy.use_auto_tile = False
r = sc.render; r.resolution_percentage = 100; r.use_persistent_data = len(JOBS) > 1
wearing = [o for o in bpy.data.objects if o.name.startswith(('fig_', 'trs_', 'tee_'))]; fronts = [o for o in bpy.data.objects if o.name.startswith('front_')]
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; cam.clip_start = .02; cam.sensor_width = 36



def resew():
    """the store was fitted out before the cloth was finished: put the finished pieces on show"""
    sys.path.insert(0, W + '/sew'); from cloth import garment, beanie
    for o in fronts:
        s = o.name[6:]; m = o.data.materials[0]; at = next(q for p in PLAN['places'] for q in p['pieces'] if q['slug'] == s); table = s == 'plain-word'
        n = beanie(m)[0] if s == 'quiet-crown' else garment(f"{W}/sew/{'f' if table else 'h'}", s, m)[0]; n.modifiers.clear(); o.data = n.data; bpy.data.objects.remove(n); o.data.validate()
        if table: v = np.array([q.co for q in o.data.vertices]); a, b = v.min(0), v.max(0); o.location = P(at['at'][0], at['y'], at['at'][1]) - Vector(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]))


if any(j.split(':')[0] in ('light', 'film') for j in JOBS): resew()


def surfaces():
    """the store's surfaces, dressed with the photographs the site already uses"""
    A_ = os.environ['SHOP']
    def tex(m, file, scale, space='sRGB', to=None, tint=None):
        nt = m.node_tree; b = nt.nodes['Principled BSDF']; i = nt.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f'{A_}/{file}', check_existing=True); i.image.colorspace_settings.name = space
        uv = nt.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'UVMap'; mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scale,) * 3; nt.links.new(uv.outputs[0], mp.inputs[0]); nt.links.new(mp.outputs[0], i.inputs[0])
        out = i.outputs[0]
        if to == 'Normal':
            n = nt.nodes.new('ShaderNodeNormalMap'); n.inputs['Strength'].default_value = tint; nt.links.new(out, n.inputs['Color']); nt.links.new(n.outputs[0], b.inputs['Normal']); return
        if to == 'Base Color':
            x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs[7].default_value = (*tint, 1); nt.links.new(out, x.inputs[6]); out = x.outputs[2]
        if to == 'Roughness':
            x = nt.nodes.new('ShaderNodeMath'); x.operation = 'MULTIPLY'; x.inputs[1].default_value = tint; nt.links.new(out, x.inputs[0]); out = x.outputs[0]
        nt.links.new(out, b.inputs[to])
    for m in bpy.data.materials:
        if not m.node_tree or m.get('dressed') or 'Principled BSDF' not in m.node_tree.nodes: continue
        m['dressed'] = 1; n = m.name.split('.')[0]; base = tuple(m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value)[:3]
        if n == 'floor': tex(m, 'parquet.jpg', .55, to='Base Color', tint=(1.02, 1.12, 1.32)); tex(m, 'parquet-rough.jpg', .55, 'Non-Color', 'Roughness', .95); tex(m, 'parquet-normal.jpg', .55, 'Non-Color', 'Normal', .35)
        elif n == 'oak': tex(m, 'oak.jpg', .9, to='Base Color', tint=(1.35, 1.38, 1.42)); tex(m, 'oak-rough.jpg', .9, 'Non-Color', 'Roughness', .85)
        elif n in ('plaster', 'stone') or n.startswith('panel'): tex(m, 'plaster.jpg', .3, to='Base Color', tint=tuple(v * 1.12 for v in base)); tex(m, 'plaster-normal.jpg', .3, 'Non-Color', 'Normal', .5)
        elif n in ('rug', 'cushion'): tex(m, 'jersey-normal.jpg', 5, 'Non-Color', 'Normal', 1.2)
        elif n == 'glow': m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 14


surfaces()


def shoot(file, w, h, spp):
    r.resolution_x, r.resolution_y = w, h; cy.samples = spp; s = r.image_settings; s.file_format = 'OPEN_EXR'; s.color_depth = '16'; s.color_mode = 'RGB'; r.filepath = f'{OUT}/{file}.exr'
    t = time.time(); bpy.ops.render.render(write_still=True); im = bpy.data.images.load(r.filepath); im.colorspace_settings.name = 'Non-Color'; v = np.empty(w * h * im.channels, np.float32); im.pixels.foreach_get(v); v = v.reshape(h, w, -1)[::-1, :, :3]
    np.save(f'{OUT}/{file}.npy', v.astype(np.float16)); bpy.data.images.remove(im); os.remove(r.filepath); print('SHOT', file, round(time.time() - t), 's mean', v.mean((0, 1)).round(3), flush=True)


def aim(at, look, eye=EYE):
    co.location = P(at[0], eye, at[1]); co.rotation_euler = (P(*look) - co.location).to_track_quat('-Z', 'Y').to_euler()


def alone(on):
    """the pieces on show and the people are drawn live, so the photographs only keep their shadows"""
    for o in wearing + fronts: o.visible_camera = not on
    for o in wearing: o.visible_glossy = not on


def pack(boxes, pad=.012):
    """pattern pieces laid out on one square sheet; returns offsets and the sheet's side in metres"""
    order = sorted(range(len(boxes)), key=lambda i: -boxes[i][1]); side = math.sqrt(sum((w + pad) * (h + pad) for w, h in boxes)) * 1.02
    while True:
        x = y = pad; row = 0; at = [None] * len(boxes)
        for i in order:
            w, h = boxes[i]
            if x + w + pad > side: x = pad; y += row + pad; row = 0
            at[i] = (x, y); x += w + pad; row = max(row, h)
            if x > side: y = 1e9
        if y + row + pad <= side: return at, side
        side *= 1.03


def flat_light(slug, res=1024, spp=64):
    """bakes the light a displayed piece receives, laid out like its cut, and writes its shape for the site"""
    o = bpy.data.objects['front_' + slug]; o.data = o.data.copy(); me = o.data
    while o.modifiers: o.modifiers.remove(o.modifiers[0])
    n = len(me.loops); cut = np.empty(n * 3, np.float32); me.attributes['cut'].data.foreach_get('vector', cut); cut = cut.reshape(-1, 3)[:, :2]
    lv = np.empty(n, np.int32); me.loops.foreach_get('vertex_index', lv); V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
    # pattern pieces: faces that share both a point and its place on the pattern
    key = np.round(np.c_[lv, cut * 1e4]).astype(np.int64); _, corner = np.unique(key, axis=0, return_inverse=True); corner = corner.ravel(); k = corner.max() + 1
    st = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_start', st); tot = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_total', tot)
    root = np.arange(k)
    def find(i):
        while root[i] != i: root[i] = root[root[i]]; i = root[i]
        return i
    for s, t in zip(st, tot):
        a = find(corner[s])
        for j in range(1, t): root[find(corner[s + j])] = a
    R = np.array([find(i) for i in range(k)]); ids, part = np.unique(R, return_inverse=True); part = part.ravel(); lp = part[corner]
    if slug == 'quiet-crown': cut = cut * [1, 1]
    lo = np.array([cut[lp == i].min(0) for i in range(len(ids))]); hi = np.array([cut[lp == i].max(0) for i in range(len(ids))]); at, side = pack([tuple(q) for q in hi - lo])
    uv = (cut - lo[lp] + np.array(at)[lp]) / side
    # which side of each pattern piece faces out: the side from which less of the garment is in the way
    tree = BVHTree.FromPolygons([tuple(v) for v in V], [tuple(p.vertices) for p in me.polygons]); g = np.random.default_rng(1); fp = lp[st]; flip = np.zeros(len(ids), bool)
    for i in range(len(ids)):
        F = np.flatnonzero(fp == i); inside = [0, 0]
        for f in g.choice(F, min(160, len(F)), replace=False):
            p = me.polygons[int(f)]; c, nn = p.center, p.normal
            for q, s in enumerate((1, -1)): inside[q] += tree.ray_cast(c + nn * s * .004, nn * s, .6)[0] is not None
        flip[i] = inside[0] > inside[1]
    l = me.uv_layers.new(name='Sheet'); l.data.foreach_set('uv', uv.astype(np.float32).ravel()); me.uv_layers.active = l
    if flip.any():
        me.polygons.foreach_set('select', flip[fp].tolist()); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        import bmesh
        bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.reverse_faces(bm, faces=[bm.faces[int(i)] for i in np.flatnonzero(flip[fp])]); bm.to_mesh(me); bm.free()
    im = bpy.data.images.new('sheet', res, res, float_buffer=True, alpha=False)
    m = me.materials[0]; nt = m.node_tree; nd = nt.nodes.new('ShaderNodeTexImage'); nd.image = im; nt.nodes.active = nd
    bk = r.bake; bk.use_pass_direct = bk.use_pass_indirect = True; bk.use_pass_color = False; bk.margin = 10; cy.samples = spp; cy.max_bounces = 4; cy.diffuse_bounces = 3; cy.use_denoising = False
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; t = time.time(); bpy.ops.object.bake(type='DIFFUSE', uv_layer='Sheet'); nt.nodes.remove(nd); cy.use_denoising = True
    a = np.empty(res * res * 4, np.float32); im.pixels.foreach_get(a); np.save(f'{OUT}/light_{slug}.npy', a.reshape(res, res, 4)[::-1, :, :3].astype(np.float16))
    # shape: triangles with position, pattern coordinates in metres, place on the sheet, and the stitched edges closed
    me.calc_loop_triangles(); T = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', T); n = len(me.loops)
    lv = np.empty(n, np.int32); me.loops.foreach_get('vertex_index', lv); uv = np.empty(n * 2, np.float32); me.uv_layers['Sheet'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); nrm = np.zeros_like(V)
    tri = lv[T].reshape(-1, 3); fn = np.cross(V[tri[:, 1]] - V[tri[:, 0]], V[tri[:, 2]] - V[tri[:, 0]])
    for q in range(3): np.add.at(nrm, tri[:, q], fn)
    nrm /= np.linalg.norm(nrm, axis=1)[:, None] + 1e-12
    key = np.round(np.c_[lv[T], uv[T] * 16384]).astype(np.int64); _, first, ix = np.unique(key, axis=0, return_index=True, return_inverse=True); L = T[first]
    M = np.array(o.matrix_world); pos = V @ M[:3, :3].T + M[:3, 3]; nrm = nrm @ M[:3, :3].T
    np.savez(f'{OUT}/shape_{slug}.npz', pos=pos[lv[L]], nrm=nrm[lv[L]], sheet=uv[L], idx=ix.ravel(), side=side); print('LIGHT', slug, len(L), 'points', len(tri), 'faces', round(time.time() - t), 's pieces', len(ids), 'turned', int(flip.sum()), flush=True)


def people(spp=48):
    """light on the figures and what they wear, point by point, and their shapes"""
    bk = r.bake; bk.target = 'VERTEX_COLORS'; bk.use_pass_direct = bk.use_pass_indirect = True; bk.use_pass_color = False; cy.samples = spp; cy.use_denoising = False; out = {}
    for o in wearing:
        n = o.name; me = o.data; t0 = time.time()
        while me.color_attributes: me.color_attributes.remove(me.color_attributes[0])
        ca = me.color_attributes.new('Light', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = ca; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='DIFFUSE')
        v = np.empty(len(ca.data) * 4, np.float32); ca.data.foreach_get('color', v); v = v.reshape(-1, 4)[:, :3]; co_ = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co_); co_ = co_.reshape(-1, 3)
        # points at one place share their light; then a soft pass along the edges takes the grain out
        _, ix = np.unique(np.round(co_, 4), axis=0, return_inverse=True); ix = ix.ravel(); k = ix.max() + 1; e = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', e); e = ix[e.reshape(-1, 2)]; s = np.zeros((k, 3)); np.add.at(s, ix, v); s /= np.bincount(ix, minlength=k)[:, None]
        for _ in range(4 if n.startswith('trs') else 2):
            l = s.sum(1); j = e[l[e].min(1) > .2 * l[e].max(1)]; t = s * 2; w = np.full((k, 1), 2.); np.add.at(t, j[:, 0], s[j[:, 1]]); np.add.at(t, j[:, 1], s[j[:, 0]]); np.add.at(w, j.ravel(), 1.); s = t / w
        out[n + '.light'] = s[ix].astype(np.float32); print('PERSON', n, round(time.time() - t0), out[n + '.light'].mean().round(3), flush=True)
        if n.startswith('tee'): continue
        me.calc_loop_triangles(); f = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', f); q = np.empty(len(me.vertices) * 3, np.float32); me.vertex_normals.foreach_get('vector', q); out[n + '.pos'], out[n + '.nrm'], out[n + '.idx'] = co_, q.reshape(-1, 3), f
    np.savez(f'{OUT}/people.npz', **out)


def proxy():
    """everything a photograph shows, as few triangles as keep its outline"""
    dg = bpy.context.evaluated_depsgraph_get(); Vs, Fs, n = [], [], 0; kept = {}
    for o in bpy.data.objects:
        if o.type != 'MESH' or o.name.startswith(('fig_', 'trs_', 'tee_', 'front_', 'hangers', 'hw', 'hk')) or o.hide_render: continue
        kind = o.name.split('.')[0]; key = o.data.name
        if key not in kept:
            t = bpy.data.objects.new('t', o.data); sc.collection.objects.link(t); want = {'run': 700, 'pile': 90}.get(kind, 12000 if kind.startswith('prop') else 0)
            if want and len(o.data.polygons) > want: d = t.modifiers.new('d', 'DECIMATE'); d.ratio = want / len(o.data.polygons)
            bpy.context.view_layer.update(); me = t.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles()
            v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); f = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', f); kept[key] = v.reshape(-1, 3), f; t.to_mesh_clear(); bpy.data.objects.remove(t)
        v, f = kept[key]; M = np.array(o.matrix_world); w = v @ M[:3, :3].T + M[:3, 3]; Vs.append(w[:, [0, 2, 1]] * [1, 1, -1]); Fs.append(f + n); n += len(v)
    V, F = np.concatenate(Vs), np.concatenate(Fs); np.savez(f'{OUT}/depth.npz', pos=V.astype(np.float32), idx=F.astype(np.int32)); print('DEPTH', len(V), 'points', len(F) // 3, 'faces', flush=True)


def film(a, b, step, wide, spp):
    """last chapters of the film: round the finished shirt, then back through the shop to where the visitor walks in"""
    p = PLAN['places'][0]; x = p['pieces'][0]; f = math.radians(p['face']); home = P(x['at'][0], x['y'] - (.083 + .021 - .0135), x['at'][1])
    def near(q): return home + Vector((q[0] * math.cos(f) - q[1] * math.sin(f), q[0] * math.sin(f) + q[1] * math.cos(f), q[2]))
    end, look = P(0, EYE, 7.5), P(*STOPS[0]['look']); far = end + (look - end).normalized() * 6
    K = {180: (near((-.34, -1.62, -.18)), near((0, 0, -.31)), 44, 5.6), 191: (near((-.12, -1.72, -.27)), near((0, 0, -.33)), 44, 5.6), 206: (near((.42, -1.42, -.12)), near((.02, 0, -.24)), 42, 5.6), 222: (P(2.35, 1.52, 5.45), P(4.6, 1.30, 2.6), 31, 9.), 239: (end, far, 36 / 2 / (math.tan(math.radians(22)) * 16 / 9), 16.)}
    ks = sorted(K); M = np.array([[*K[k][0], *K[k][1], K[k][2], K[k][3]] for k in ks]); alone(False); cam.type = 'PERSP'; cam.dof.use_dof = True; r.resolution_x, r.resolution_y = wide, round(wide * (16 / 9 if os.environ.get('TALL') else 9 / 16)); cy.samples = spp; cy.max_bounces = 5; cy.diffuse_bounces = 4; i_ = r.image_settings; i_.file_format = 'PNG'
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = float(os.environ.get('EV', 0)); os.makedirs(W + '/film/shop', exist_ok=True)
    x = PLAN['fitting']['x']; me = bpy.data.meshes.new('mirror'); w_ = (x[3] - x[0] + 1.05) / 2; z_ = -PLAN['room']['z'] + .045
    me.from_pydata([P((x[0] + x[3]) / 2 + i * w_, 1.45 + j * 1.18, z_) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [], [(0, 1, 2, 3)]); g = bpy.data.materials.new('mirror'); g.use_nodes = True; bs = g.node_tree.nodes['Principled BSDF']; bs.inputs['Metallic'].default_value = 1; bs.inputs['Roughness'].default_value = 0; bs.inputs['Base Color'].default_value = (.48, .49, .47, 1); me.materials.append(g); sc.collection.objects.link(bpy.data.objects.new('mirror', me))
    for f_ in range(a, b + 1, step):
        file = f'{W}/film/shop/{f_:04d}.png'
        if os.path.exists(file) and os.path.getsize(file) > 1000: continue
        i = int(np.clip(np.searchsorted(ks, f_, 'right') - 1, 0, len(ks) - 2)); h = ks[i + 1] - ks[i]; t = (f_ - ks[i]) / h; d = lambda j: np.zeros(8) if j in (0, len(ks) - 1) else (M[j + 1] - M[j - 1]) / (ks[j + 1] - ks[j - 1])
        q = (2*t**3 - 3*t**2 + 1) * M[i] + (t**3 - 2*t**2 + t) * h * d(i) + (3*t**2 - 2*t**3) * M[i + 1] + (t**3 - t**2) * h * d(i + 1); co.location = q[:3]; v = Vector(q[3:6]); co.rotation_euler = (v - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.sensor_width = 36; cam.lens = q[6]; z = min(1, max(0, (f_ - 186) / 48)); cam.sensor_fit = 'VERTICAL' if os.environ.get('TALL') else 'AUTO'; cam.sensor_height = 20.25 * (1.7 - .7 * z * z * (3 - 2 * z)) if os.environ.get('TALL') else 24; cam.dof.aperture_fstop = q[7]; cam.dof.focus_distance = (v - co.location).length; r.filepath = file; t0 = time.time(); bpy.ops.render.render(write_still=True); print('FILM', f_, round(time.time() - t0), 's', flush=True)


for j in JOBS:
    kind, _, arg = j.partition(':')
    if kind in ('pano', 'view'):
        i = int(arg); s = STOPS[i]; name = f'{kind}_{i:02d}'
        if os.path.exists(f'{OUT}/{name}.npy'): continue
        alone(True)
        if kind == 'pano': cam.type = 'PANO'; cam.panorama_type = 'EQUIRECTANGULAR'; co.location = P(s['at'][0], EYE, s['at'][1]); co.rotation_euler = (math.pi / 2, 0, 0); shoot(name, 3072, 1536, int(os.environ.get('SPP', 24)))
        else: cam.type = 'PERSP'; cam.angle = math.radians(80); aim(s['at'], s['look']); shoot(name, 1760, 1120, int(os.environ.get('SPP', 24)) + 12)
    elif kind == 'light':
        for s in arg.split(','):
            if not os.path.exists(f'{OUT}/shape_{s}.npz'): flat_light(s)
    elif kind == 'depth': proxy()
    elif kind == 'people': people()
    elif kind == 'film': film(*map(int, arg.split(',')))
    elif kind == 'look':
        a, b, f = arg.split(':'); a, b = [list(map(float, q.split(','))) for q in (a, b)]; alone(False); cam.type = 'PERSP'; cam.angle = math.radians(68); aim([a[0], a[2]], b, a[1]); r.resolution_x, r.resolution_y = 960, 540; cy.samples = int(os.environ.get('SPP', 10)); s = r.image_settings; s.file_format = 'PNG'
        sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = float(os.environ.get('EV', 0)); r.filepath = f'{OUT}/{f}.png'; t = time.time(); bpy.ops.render.render(write_still=True); print('LOOK', f, round(time.time() - t), 's', flush=True)
