# Film chapters 0 and 1: a cotton thread in window light, then threads crossing into a weave.
# args: out_folder first last step samples width
# World scale: 1 unit = 1 cm. The cloth plane is z = 0; warp runs along y, weft along x.
import bpy, sys, math
import numpy as np
from mathutils import Vector
OUT, A, B, STEP, SPP, WIDE = sys.argv[-6], *map(int, sys.argv[-5:])
rng = np.random.default_rng(11)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
P = .115                     # distance between threads: the weave is magnified, about 9 threads a centimetre
R = .046                     # thread radius
NX, NY = 74, 58              # warp and weft counts
sm = lambda x: (lambda t: t * t * (3 - 2 * t))(np.clip(x, 0, 1))


def material(name, col, sheen=.6):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = .82
    b.inputs['Sheen Weight'].default_value = sheen; b.inputs['Sheen Roughness'].default_value = .4
    b.inputs['Subsurface Weight'].default_value = .12; b.inputs['Subsurface Radius'].default_value = (.06, .045, .03); b.inputs['Subsurface Scale'].default_value = .5
    return m


raw = material('raw', (.80, .70, .55)); dyed = material('dyed', (.86, .80, .70)); fuzz = material('fuzz', (.95, .88, .76), .2)


def strands(name, mat, r):
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 1; c.resolution_u = 1
    o = bpy.data.objects.new(name, c); c.materials.append(mat); sc.collection.objects.link(o)
    return c


def put(c, lines):
    c.splines.clear()
    for pts in lines:
        s = c.splines.new('POLY'); s.points.add(len(pts) - 1)
        s.points.foreach_set('co', np.c_[pts, np.ones(len(pts))].astype(np.float32).ravel())


def frame(path):
    t = np.gradient(path, axis=0); t /= np.linalg.norm(t, axis=1)[:, None] + 1e-9
    up = np.array([0, 0, 1.]); n = np.cross(t, up); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-9
    return t, n, np.cross(t, n)


def plies(path, r, twist, k=3, phase=0.):
    """the strands a thread is spun from, wound round its path"""
    _, n, b = frame(path)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    out = []
    for j in range(k):
        a = s * twist + 2 * math.pi * j / k + phase
        out.append(path + r * .52 * (np.cos(a)[:, None] * n + np.sin(a)[:, None] * b))
    return out


def hairs(path, r, count, seed):
    """loose fibres standing off the thread"""
    g = np.random.default_rng(seed); t, n, b = frame(path); out = []
    for i in g.integers(1, len(path) - 1, count):
        a = g.uniform(0, 2 * math.pi); d = math.cos(a) * n[i] + math.sin(a) * b[i]
        L = r * min(2.4, g.lognormal(-.15, .5)); w = t[i] * g.choice([-1, 1]) * g.uniform(.6, 1.6) + d * g.uniform(.4, 1.) + g.normal(0, .25, 3)
        u = np.linspace(0, 1, 6)[:, None]
        out.append(path[i] + d * r * .85 + w * L * u + (g.normal(0, .9, 3) * L) * u * u)
    return out


hero_c, warp_c, weft_c = strands('hero', raw, R * .60), strands('warp', raw, R * .60), strands('weft', dyed, R * .60)
hair_c = strands('hair', fuzz, .0006); hair2_c = strands('hair2', fuzz, .0008)

# the bench it lies on, and light from one tall window
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -.32)); g = bpy.context.object
gm = bpy.data.materials.new('bench'); gm.use_nodes = True; nt = gm.node_tree; bs = nt.nodes['Principled BSDF']
import os
OAK = os.environ.get('OAK')
if OAK:
    im = nt.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(OAK); mp = nt.nodes.new('ShaderNodeMapping'); tc = nt.nodes.new('ShaderNodeTexCoord')
    mp.inputs['Scale'].default_value = (2.2, 2.2, 2.2); nt.links.new(tc.outputs['UV'], mp.inputs[0]); nt.links.new(mp.outputs[0], im.inputs[0])
    hs = nt.nodes.new('ShaderNodeHueSaturation'); hs.inputs['Value'].default_value = .30; hs.inputs['Saturation'].default_value = .9; nt.links.new(im.outputs[0], hs.inputs['Color']); nt.links.new(hs.outputs[0], bs.inputs['Base Color'])
bs.inputs['Roughness'].default_value = .5; g.data.materials.append(gm)


def area(loc, look, size, e, col):
    l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = size; l.energy = e; l.color = col
    o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()


area((-9, 5, 5.2), (0, 0, 0), (3.2, 6), 2300, (1, .86, .68))
area((8, -6, 6), (0, 0, 0), (7, 7), 420, (.62, .76, 1))
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.30, .36, .46, 1); sc.world.node_tree.nodes['Background'].inputs[1].default_value = .10

cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
cam.dof.use_dof = True; cam.clip_start = .01; cam.sensor_width = 36


def spline(keys, f):
    """smooth camera path through keys {frame: values}"""
    ks = sorted(keys); K = np.array([keys[k] for k in ks], float)
    i = int(np.clip(np.searchsorted(ks, f, 'right') - 1, 0, len(ks) - 2)); h = ks[i + 1] - ks[i]; t = np.clip((f - ks[i]) / h, 0, 1)
    def d(j):
        if j in (0, len(ks) - 1): return np.zeros(K.shape[1])
        return (K[j + 1] - K[j - 1]) / (ks[j + 1] - ks[j - 1])
    return (2*t**3-3*t**2+1)*K[i] + (t**3-2*t**2+t)*h*d(i) + (-2*t**3+3*t**2)*K[i+1] + (t**3-t**2)*h*d(i+1)


# position, look-at, lens, focus nudge, f-stop
CAM = {0: (-2.7, -1.9, .72, -.25, .1, .02, 62, 0, .42), 26: (-1.3, -1.75, .62, .55, .1, .0, 62, 0, .38), 48: (.0, -2.6, 1.35, .75, .2, .0, 54, 0, .32),
       72: (.5, -2.9, 1.9, .55, .3, .0, 50, 0, .30), 95: (0, -1.7, 3.1, 0, .12, 0, 46, 0, .5)}


def weave_z(i, j): return R * .95 * (1 if (i + j) % 2 else -1)


def build(f):
    hero, hh, warp, weft, wh = [], [], [], [], []
    # ---- the one thread: comes off a loose curl and is drawn straight
    draw = sm(f / 44)
    x = np.linspace(-NX * P / 2 - 1.5, NX * P / 2 + 1.5, 900)
    loose = (1 - draw)
    y = .1 + loose * (.34 * np.sin(x * .9 + .6 + f * .012) + .16 * np.sin(x * 2.3 + f * .02)) * np.exp(-((x + .5) / 4.5) ** 2)
    z = -.32 + R + (.32 - R) * draw + loose * .10 * (1 + np.sin(x * 1.7 + 1.))
    interlace = sm((f - 60) / 20)
    row0 = NY // 2
    y0 = (row0 - NY / 2 + .5) * P
    y = y * (1 - interlace) + y0 * interlace
    k = x / P + NX / 2 - .5
    z = z * (1 - interlace) + interlace * R * .95 * np.cos(math.pi * (k + row0))
    path = np.c_[x, y, z]
    hero += plies(path, R * (1.0), 30); hh += hairs(path, R, 4200, 1)
    # ---- warp: threads slide in from beyond the frame and settle side by side
    for i in range(NX):
        d = abs(i - NX / 2) / (NX / 2)
        a = sm((f - 38 - d * 14 - (i * 7 % 5) * .8) / 16)
        if a <= 0: continue
        xi = (i - NX / 2 + .5) * P
        yy = np.linspace(-NY * P / 2 - 1.2, NY * P / 2 + 1.2, 640)
        m = yy / P + NY / 2 - .5
        front = -NY * P / 2 - 1.3 + (NY * P + 2.8) * sm((f - 64) / 30)      # how far the weft has travelled
        woven = sm((front - yy) / .35)
        zz = -R * .95 * np.cos(math.pi * (i + m)) * woven
        lift = (1 - a) * .25; xi += (1 - a) * 4.5 * (1 if i >= NX / 2 else -1)  # in from the sides, never across the lens
        path = np.c_[xi + .012 * np.sin(yy * 1.3 + i) + (1 - a) * .5 * np.sin(yy * .5 + i), yy, zz + lift - .32 * 0]
        warp += plies(path, R, 30 + (i % 3), phase=i)
        if a > .3: wh += hairs(path, R, 26, 100 + i)
    # ---- weft: each thread is pulled across, one after another
    for j in range(NY):
        if j == row0: continue
        yj = (j - NY / 2 + .5) * P
        t0 = 64 + 24 * (j / NY)
        a = sm((f - t0) / 6.5)
        if a <= 0: continue
        full = NX * P + 2.4
        side = 1 if j % 2 else -1
        x = np.linspace(-full / 2, -full / 2 + full * a, max(8, int(860 * a))) * side
        k = x / P + NX / 2 - .5
        z = R * .95 * np.cos(math.pi * (k + j))
        path = np.c_[x, np.full(len(x), yj) + .010 * np.sin(x * 1.1 + j), z]
        weft += plies(path, R, 30 + (j % 3), phase=j)
        wh += hairs(path, R, 24, 400 + j)
    put(hero_c, hero); put(hair_c, hh); put(warp_c, warp); put(weft_c, weft); put(hair2_c, wh)
    q = spline(CAM, f)
    co.location = q[:3]; look = Vector(q[3:6]); co.rotation_euler = (look - co.location).to_track_quat('-Z', 'Y').to_euler()
    cam.lens = q[6]; cam.dof.focus_distance = (look - co.location).length; cam.dof.aperture_fstop = q[8]
    if os.environ.get('TALL'): cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 20.25 * 1.3


r = sc.render; r.engine = 'CYCLES'; c = sc.cycles; c.samples = SPP; c.use_adaptive_sampling = True; c.adaptive_threshold = .04; c.use_denoising = True; c.max_bounces = 4; c.caustics_reflective = c.caustics_refractive = False
r.resolution_x, r.resolution_y = WIDE, round(WIDE * (16 / 9 if os.environ.get('TALL') else 9 / 16)); r.use_persistent_data = False; r.use_motion_blur = False
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .1
import time
if os.environ.get('SWATCH'):  # the finished weave from straight above, 18 threads square: the next chapter's cloth is made of it
    build(95); cam.type = 'ORTHO'; cam.sensor_fit = 'AUTO'; cam.ortho_scale = 18 * P; cam.dof.use_dof = False; co.location = (0, 0, 6); co.rotation_euler = (0, 0, 0); r.resolution_x = r.resolution_y = 1728; c.samples = 48
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'; sc.view_settings.exposure = -1; r.filepath = os.environ['SWATCH']; bpy.ops.render.render(write_still=True); sys.exit(0)
for f in range(A, B + 1, STEP):
    p = f'{OUT}/{f:04d}.png'
    if os.path.exists(p) and os.path.getsize(p) > 1000: continue
    t = time.time(); build(f); r.filepath = p; bpy.ops.render.render(write_still=True); print('SHOT', f, round(time.time() - t, 1), flush=True)
