# The photo studio: real cloth, a hanger, a plaster wall and one tall window.
# args: hung|fold in_folder out_folder products.json samples width slug[:colour] ...
import bpy, sys, math, json, os, time
import numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cloth import CLOTH, beanie, cloth_material, garment, lin, obj, plain, tube

MODE, IN, OUT, PRODUCTS, SPP, WIDE, *JOBS = sys.argv[sys.argv.index('--') + 1:]
SHOP = os.environ['SHOP']  # src/assets/shop, for the plaster
PROD = {p['slug']: p for p in json.load(open(PRODUCTS, encoding='utf8'))}
WALL = {'the-quiet-one': '#8f4f38', 'paper-thread': '#56634a', 'the-negative-space': '#b9a27c', 'second-skin': '#4c6772', 'field-study': '#80683a', 'the-symbol': '#6d4251', 'first-light': '#7d8c92', 'plain-word': '#a08f78',
        'undertone': '#6b5a66', 'low-voice': '#5d6a5c', 'open-letter': '#9c7f5c', 'margin': '#a7624a', 'long-line': '#5f6f7a', 'second-draft': '#8d7b66', 'half-measure': '#4f6b66', 'carry': '#93664b', 'loose-end': '#4e5648', 'quiet-crown': '#7a6f86'}
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


def fuzz(o, slug, seed=1):
    """loose fibres: they soften every outline, as real cloth does"""
    _, L, dens, *_ = CLOTH[slug]
    if not dens: return None
    late = [m for m in o.modifiers if m.name.startswith('sub2')]
    for m in late: m.show_viewport = False  # fibres are planted before the last smoothing: same look, a tenth of the time
    dg = bpy.context.evaluated_depsgraph_get(); me = o.evaluated_get(dg).to_mesh(); me.calc_loop_triangles(); g = np.random.default_rng(seed)
    n = len(me.vertices); P = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
    t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', t); t = t.reshape(-1, 3)
    a, b, c = P[t[:, 0]], P[t[:, 1]], P[t[:, 2]]; N = np.cross(b - a, c - a); A = np.linalg.norm(N, axis=1) / 2; k = int(min(130000, A.sum() * dens)); i = g.choice(len(t), k, p=A / A.sum())
    r1, r2 = np.sqrt(g.random(k)), g.random(k); p = a[i] * (1 - r1)[:, None] + b[i] * (r1 * (1 - r2))[:, None] + c[i] * (r1 * r2)[:, None]
    nn = N[i] / (2 * A[i][:, None] + 1e-12); d = nn * .55 + g.normal(0, .6, (k, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; l = L * g.lognormal(0, .45, k)[:, None]
    q = np.stack([p, p + d * l * .5, p + d * l * .85 + g.normal(0, .35, (k, 3)) * l * .5 - [0, 0, 0]], 1).astype(np.float32)
    h = bpy.data.hair_curves.new('fuzz'); h.add_curves([3] * k); h.attributes['position'].data.foreach_set('vector', q.ravel())
    ra = h.attributes.get('radius') or h.attributes.new('radius', 'FLOAT', 'POINT'); ra.data.foreach_set('value', np.tile(np.array([1, .8, .3], np.float32) * (.000034 if L < .002 else .00005), k))
    f = bpy.data.objects.new('fuzz', h); sc.collection.objects.link(f)
    m = bpy.data.materials.new('fibre'); m.use_nodes = True; h.materials.append(m); o.evaluated_get(dg).to_mesh_clear()
    for x in late: x.show_viewport = True
    return m


def mark(slug, tree, V):
    p = PROD[slug]
    if p['kind'] in ('trousers', 'shorts') or slug in ('loose-end', 'open-letter'): return None
    x, z, size = (.092, -.165, .017) if MODE == 'hung' else (.078, -.155, .017)
    if slug == 'carry': x, z, size = (0, -.20 if MODE == 'hung' else -.15, .045)
    if slug == 'quiet-crown': x, z, size = 0, .036, .014
    c = bpy.data.curves.new('mark', 'FONT'); c.body = p['symbol']; c.size = size * 1.4; c.align_x = c.align_y = 'CENTER'; c.extrude = .00008; c.resolution_u = 3
    o = bpy.data.objects.new('mark', c); sc.collection.objects.link(o)
    ray = ((x, -1, z), (0, 1, 0)) if MODE == 'hung' else ((x, z, 1), (0, 0, -1))
    hit, nrm, *_ = tree.ray_cast(Vector(ray[0]), Vector(ray[1]))
    if hit is None: bpy.data.objects.remove(o); return None
    if nrm.dot(Vector(ray[1])) > 0: nrm = -nrm
    up = Vector((0, 0, 1)) if MODE == 'hung' else Vector((0, 1, 0)); right = up.cross(nrm).normalized(); up = nrm.cross(right)
    from mathutils import Matrix
    M = Matrix((right, up, nrm)).transposed().to_4x4(); M.translation = hit; me = bpy.data.meshes.new_from_object(o); bpy.data.objects.remove(o); o = bpy.data.objects.new('mark', me); sc.collection.objects.link(o)
    # printed: every corner of the letter lies on the cloth itself
    top = .225 * {'fleece': .0042, 'wool': .0036, 'canvas': .0022}.get(CLOTH[slug][0], .0017) + .0003
    for v in me.vertices:
        q = M @ Vector((v.co.x, v.co.y, 0)); h, *_ = tree.ray_cast(q + nrm * .03, -nrm); v.co = (h if h is not None else q) + nrm * (top + max(0, v.co.z))
    m = plain('mark', (0, 0, 0), .7); me.materials.clear(); me.materials.append(m); return m


def stage(slug, info, V):
    nickel = plain('nickel', (.62, .58, .52), .28, 1.); wood = plain('wood', (.42, .27, .15), .45)
    im = wood.node_tree.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(SHOP + '/oak.jpg', check_existing=True); tc = wood.node_tree.nodes.new('ShaderNodeTexCoord'); mp = wood.node_tree.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (3, 3, 3)
    im.projection = 'BOX'; wood.node_tree.links.new(tc.outputs['Object'], mp.inputs[0]); wood.node_tree.links.new(mp.outputs[0], im.inputs[0]); wood.node_tree.links.new(im.outputs[0], wood.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    lo, hi = V.min(0), V.max(0)
    if info['kind'] == 'top':
        nw, sh, slope = info['shoulder']; half = sh - .024; pts = []; ring = 14
        xs = np.linspace(-half, half, 61)
        for x in xs:
            u = abs(x) / half; cz = -.02 - (slope * .96 + .006) * max(0, abs(x) - nw * .35) / (sh - nw * .35) - .01 * u ** 3; r = .010 + .009 * u * u
            pts += [(x, .012 * u * u + r * math.cos(t), cz + r * .9 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, ring, endpoint=False)]
        F = [(i * ring + k, i * ring + (k + 1) % ring, (i + 1) * ring + (k + 1) % ring, (i + 1) * ring + k) for i in range(60) for k in range(ring)] + [tuple(range(ring)), tuple(range(60 * ring, 61 * ring))]
        obj('hanger', pts, F, wood)
        a = np.linspace(-.5 * math.pi, 1.02 * math.pi, 40); hook = np.c_[.021 * np.cos(a), np.zeros(40), .083 + .021 * np.sin(a)]
        tube('hook', np.r_[[(0, 0, -.02), (0, 0, .03), (0, 0, .058)], hook], .0021, nickel); rail = .083 + .021 - .0135
    elif info['kind'] == 'legs':
        w = info['waist'] * .72; tube('bar', np.array([(-w - .03, 0, .034), (w + .03, 0, .034)]), .004, nickel)
        for s in (-1, 1):
            y = V[(np.abs(V[:, 0] - s * w) < .02) & (V[:, 2] > -.03), 1]; y0, y1 = (y.min(), y.max()) if len(y) else (-.01, .01)
            for yy in (y0 - .004, y1 + .004):
                b = bpy.ops.mesh.primitive_cube_add(size=1, location=(s * w, yy, -.004)); q = bpy.context.object; q.scale = (.034, .005, .046); q.data.materials.append(nickel); bv = q.modifiers.new('b', 'BEVEL'); bv.width = .08; bv.segments = 3
            bpy.ops.mesh.primitive_cube_add(size=1, location=(s * w, (y0 + y1) / 2, .024)); q = bpy.context.object; q.scale = (.03, y1 - y0 + .016, .012); q.data.materials.append(nickel)
        a = np.linspace(-.5 * math.pi, 1.02 * math.pi, 40); tube('hook', np.r_[[(0, 0, .034), (0, 0, .058)], np.c_[.021 * np.cos(a), np.zeros(40), .083 + .021 * np.sin(a)]], .0021, nickel); rail = .083 + .021 - .0135
    else: rail = {'tote': .18, 'bar': -.022, 'cap': None}[info['kind']]
    if info['kind'] == 'cap':
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.082, segments=48, ring_count=24, location=(0, 0, .085)); q = bpy.context.object; q.scale = (1, .78, 1.12); q.data.materials.append(plain('linen', (.55, .5, .43), .95)); bpy.ops.object.shade_smooth()
        tube('stand', np.array([(0, 0, -.5), (0, 0, .05)]), .012, wood)
    elif info['kind'] == 'tote':
        tube('peg', np.array([(0, .12, .160), (0, -.03, .160)]), .012, wood); tube('knob', np.array([(0, .055, .160), (0, -.055, .160)]), .055, wood).data.use_fill_caps = True
    elif info['kind'] == 'bar': tube('rail', np.array([(-2, 0, rail), (2, 0, rail)]), .0175, wood)
    else: tube('rail', np.array([(-2, 0, rail), (2, 0, rail)]), .0115, nickel)
    # plaster
    wall = bpy.data.materials.new('wall'); wall.use_nodes = True; t = wall.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .93; b.inputs['Specular IOR Level'].default_value = .2
    tc = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (.7, .7, .7); t.links.new(tc.outputs['Object'], mp.inputs[0])
    tone = t.nodes.new('ShaderNodeTexImage'); tone.image = bpy.data.images.load(SHOP + '/plaster.jpg', check_existing=True); tone.image.colorspace_settings.name = 'Non-Color'; t.links.new(mp.outputs[0], tone.inputs[0])
    n1 = t.nodes.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 2.4; n1.inputs['Detail'].default_value = 8; n1.inputs['Roughness'].default_value = .62; t.links.new(tc.outputs['Object'], n1.inputs['Vector'])
    c = lin(WALL[slug]); grey = sum(c) / 3; c = tuple(v * .34 + (grey * .5 + .19 * t) * .66 for v, t in zip(c, (1.06, 1, .92))); rp = t.nodes.new('ShaderNodeValToRGB'); rp.color_ramp.elements[0].position = .3; rp.color_ramp.elements[1].position = .72; rp.color_ramp.elements[0].color = (*[v * .74 for v in c], 1); rp.color_ramp.elements[1].color = (*[min(1, v * 1.28 + .012) for v in c], 1); t.links.new(n1.outputs[0], rp.inputs[0])
    mx = t.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = .5; t.links.new(rp.outputs[0], mx.inputs[6]); t.links.new(tone.outputs[0], mx.inputs[7]); t.links.new(mx.outputs[2], b.inputs['Base Color'])
    bp = t.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .35; bp.inputs['Distance'].default_value = .004; n2 = t.nodes.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 9; n2.inputs['Detail'].default_value = 9; t.links.new(tc.outputs['Object'], n2.inputs['Vector']); t.links.new(n2.outputs[0], bp.inputs['Height']); t.links.new(bp.outputs[0], b.inputs['Normal'])
    back = max(.13, V[:, 1].max() + .03)
    bpy.ops.mesh.primitive_plane_add(size=8, location=(0, back, 0), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(wall)
    if slug != 'loose-end' and info['kind'] in ('top', 'legs'):  # brackets hold the rail to the wall
        pass
    return lo, hi, rail


def light(loc, look, size, e, col):
    l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = size; l.energy = e; l.color = col; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o


T0 = time.time(); step = lambda n: print('STEP', n, round(time.time() - T0, 1), flush=True)
slug = JOBS[0].split(':')[0]; mat = cloth_material(slug)
if slug == 'quiet-crown': piece, info, V, F = beanie(mat)
else: piece, info, V, F = garment(IN, slug, mat)
step('sewn'); fibre = fuzz(piece, slug); step('fuzz'); tree = BVHTree.FromPolygons([tuple(v) for v in V], [tuple(int(i) for i in f) for f in F]); mk = mark(slug, tree, V)
if info.get('buttons'):
    horn = plain('horn', (.16, .10, .06) if slug == 'open-letter' else (.82, .80, .74), .25)
    N = np.zeros_like(V); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    for k in range(3): np.add.at(N, F[:, k], fn)
    want = Vector((0, -1, 0)) if MODE == 'hung' else Vector((0, 0, 1))
    for i in info['buttons']:
        nr = Vector(N[i]).normalized() if np.linalg.norm(N[i]) else want
        if nr.dot(want) < 0: nr = -nr
        ps = []; prof = [(0, .0008), (.0022, .0008), (.0040, .0014), (.0052, .0014), (.0056, .0006), (.0054, -.0004)]
        for r, z in prof: ps += [(r * math.cos(a), r * math.sin(a), z) for a in np.linspace(0, 2 * math.pi, 28, endpoint=False)]
        fs = [(j * 28 + k, j * 28 + (k + 1) % 28, (j + 1) * 28 + (k + 1) % 28, (j + 1) * 28 + k) for j in range(5) for k in range(28)]
        o = obj('button', ps, fs, horn); o.rotation_euler = nr.to_track_quat('Z', 'Y').to_euler(); o.location = Vector(V[i]) + nr * .0024
if slug == 'loose-end':  # knotted fringe
    ends = [info['edges']['cloth.u0'], info['edges']['cloth.u1']]; g = np.random.default_rng(2); yarn = bpy.data.materials.new('yarn'); yarn.use_nodes = True
    for e in ends:
        P = V[e]
        inner = P.mean(0) - V.mean(0)
        for s in np.arange(0, 1, 1 / 44):
            p = P[int(s * (len(P) - 1))]; L = .075 * g.uniform(.9, 1.08); d = np.array([0, 0, -1.]) if MODE == 'hung' else np.array([0, -1., 0]); w = g.normal(0, .07, 3) * ([1, 1, 0] if MODE == 'hung' else [1, 0, 0])
            t = np.linspace(0, 1, 9)[:, None]; tube('f', p + (d + w * t) * L * t + np.array([.0012, 0, 0]) * np.sin(t * 9 + s * 50), .0011, yarn)
    fringe = yarn
else: fringe = None

cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; r = sc.render
if MODE == 'hung':
    lo, hi, rail = stage(slug, info, V)
    top_z = max(hi[2], (rail or hi[2]) + .035); low = lo[2] - (.09 if slug == 'loose-end' else 0); tall = max(top_z - low, (hi[0] - lo[0]) * 1.25) * 1.2; mid = (top_z + low) / 2
    if info['kind'] == 'cap': tall = .46; mid = .085
    dist = 3.4; cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 24; cam.lens = 24 * dist / tall; co.location = (.0, -dist, mid + .05); co.rotation_euler = (Vector((0, 0, mid)) - co.location).to_track_quat('-Z', 'Y').to_euler()
    light((-2.35, -.85, mid + .7), (0, 0, mid), (.7, 1.7), 105, (1, .93, .82)); light((2.6, -2.2, mid + .3), (0, 0, mid), (2.4, 2.4), 7, (.80, .88, 1)); light((-.2, -.6, mid + 2.3), (0, 0, mid), (.5, .5), 14, (1, .86, .68))
    r.resolution_x, r.resolution_y = int(WIDE), round(int(WIDE) * 1.25); bg = .13
else:
    c = (V.min(0) + V.max(0)) / 2; hgt = V[:, 2].max(); size = .34 if slug == 'quiet-crown' else max(.47, float(max((V.max(0) - V.min(0))[:2])) * 1.16)
    if slug == 'quiet-crown': piece.rotation_euler = (math.radians(-90), 0, 0); piece.location.z = .085; fz = bpy.data.objects['fuzz']; fz.rotation_euler, fz.location = piece.rotation_euler, piece.location; c = np.array([0, .09, 0])
    bpy.ops.mesh.primitive_plane_add(size=4); q = bpy.context.object; q.is_shadow_catcher = True; r.film_transparent = True
    cam.sensor_width = 24; cam.lens = 24 * 2.4 / size; co.location = (c[0], c[1], 2.4); co.rotation_euler = (0, 0, 0)
    light((c[0] - 1.3, c[1] + 1.25, 1.35), (c[0], c[1], 0), (.8, 1.1), 46, (1, .94, .85)); light((c[0] + 1.5, c[1] - 1, 1.6), (c[0], c[1], 0), (2, 2), 9, (.82, .89, 1))
    r.resolution_x = r.resolution_y = int(WIDE); bg = .30; r.image_settings.color_mode = 'RGBA'
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; w = sc.world.node_tree.nodes['Background']; w.inputs[0].default_value = (.80, .86, 1, 1); w.inputs[1].default_value = bg
r.engine = 'CYCLES'; k = sc.cycles; k.samples = int(SPP); k.adaptive_threshold = .025; k.use_denoising = True; k.denoising_prefilter = 'ACCURATE'; k.max_bounces = 4; k.caustics_reflective = k.caustics_refractive = False; r.use_persistent_data = len(JOBS) > 1
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .35
bpy.context.view_layer.update(); step('stage')
for j in JOBS:
    i = int(j.split(':')[1]); p = f'{OUT}/{slug}-{i}.png'
    if os.path.exists(p): continue
    c = lin(PROD[slug]['colours'][i]['hex']); t = time.time(); dark = sum(c) < .5
    mat.node_tree.nodes['dye'].outputs[0].default_value = (*[max(.012, v * .92) for v in c], 1)
    if fibre: fibre.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*[min(.9, v * 1.12 + .012) for v in c], 1); fibre.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .9
    if fringe: fringe.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*c, 1); fringe.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .95
    if mk: mk.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*([.62, .56, .46] if dark else [.022, .021, .022]), 1)
    r.filepath = p; bpy.ops.render.render(write_still=True); print('PHOTO', slug, i, round(time.time() - t, 1), flush=True)
