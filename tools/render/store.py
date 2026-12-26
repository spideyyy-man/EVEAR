import bpy,sys,math,json,bmesh,random
import numpy as np
from mathutils import Vector,Matrix,noise
W, PLAN, SEW, PRODUCTS = sys.argv[-4], json.load(open(sys.argv[-3])), sys.argv[-2], json.load(open(sys.argv[-1], encoding='utf8'))
sys.path.insert(0, SEW); from cloth import beanie, cloth_material, garment, load, plain, tube
PROD = {p['slug']: p for p in PRODUCTS}
random.seed(4)
bpy.ops.wm.open_mainfile(filepath=W+'/lab/figs.blend')
sc=bpy.context.scene; col=sc.collection
X,Z,H=PLAN['room']['x'],PLAN['room']['z'],PLAN['room']['h']
def lin(h):
    c=[int(h[i:i+2],16)/255 for i in (1,3,5)]; return [x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c]
MAT={}
def mat(n,hexc='#ffffff',r=.8,metal=0):
    if n in MAT: return MAT[n]
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*lin(hexc),1); b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=metal; MAT[n]=m; return m
mat('floor','#a08a6e',.45); mat('plaster','#e4dfd6',.95); mat('ceiling','#eeebe5',.95); mat('oak','#b0977a',.6); mat('metal','#b08d57',.35,1); mat('dark','#26221f',.6); mat('stone','#bdb8af',.7); mat('cushion','#a59c8d',.95); mat('mirrorframe','#2a2724',.45,1); mat('steel','#b9b8b4',.32,1); mat('rug','#c9c1b2',1); mat('paper','#efece4',.9)
GLOW=bpy.data.materials.new('glow'); GLOW.use_nodes=True; GLOW.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value=(1,.9,.78,1); GLOW.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=0; MAT['glow']=GLOW
glow=[]; props=[]; rails=[]
def P(x,y,z): return (x,-z,y)
shell=[];stacks=[]
def grain(me,size):
    long=int(np.argmax(size)); l=me.uv_layers.new(name='UVMap').data; ou,ov=random.random()*7,random.random()*7
    for p in me.polygons:
        n=[abs(c) for c in p.normal]; k=n.index(max(n)); ax=[a for a in (0,1,2) if a!=k]
        v=long if long in ax else ax[1]; u=[a for a in ax if a!=v][0]
        for li in p.loop_indices:
            c=me.vertices[me.loops[li].vertex_index].co; l[li].uv=(c[u]+ou,c[v]+ov)
def box(cx,cy,cz,sx,sy,sz,m,bev=0,rot=0,seg=2,to=None,tag=None):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
    for v in bm.verts: v.co=Vector((v.co.x*sx,v.co.y*sz,v.co.z*sy))
    if bev: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=bev,segments=seg,profile=.6,affect='EDGES')
    me=bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free(); grain(me,(sx,sz,sy)); o=bpy.data.objects.new(tag or 'b',me); o.location=P(cx,cy,cz); o.rotation_euler=(0,0,rot); me.materials.append(mat(m) if isinstance(m,str) else m)
    col.objects.link(o); (shell if to is None else to).append(o); return o
def cyl(cx,cy,cz,r,h,m,axis='y',rot=0,v=20,to=None):
    bpy.ops.mesh.primitive_cylinder_add(radius=r,depth=h,vertices=v,location=P(cx,cy,cz)); o=bpy.context.object
    if axis=='x': o.rotation_euler=(0,math.pi/2,rot)
    if axis=='z': o.rotation_euler=(math.pi/2,0,rot)
    o.data.materials.append(mat(m))
    for p in o.data.polygons: p.use_smooth=len(p.vertices)==4
    (shell if to is None else to).append(o); return o
fl=box(0,-.05,.6,2*X,.1,2*Z+1.2,'floor',to=[])
fl.name='floor'
box(0,H+.05,0,2*X,.1,2*Z,'ceiling')
t=.24
box(0,H/2,-Z-t/2,2*X+.5,H,t,'plaster'); box(X+t/2,H/2,0,t,H,2*Z,'plaster')
# window wall
w=PLAN['windows']; zs=sorted(w['z']); edges=[-Z]+[e for z in zs for e in (z-w['w']/2,z+w['w']/2)]+[Z]
for a,b in zip(edges[::2],edges[1::2]): box(-X-t/2,H/2,(a+b)/2,t,H,b-a,'plaster')
for z in zs:
    box(-X-t/2,w['y0']/2,z,t,w['y0'],w['w'],'plaster'); box(-X-t/2,(H+w['y1'])/2,z,t,H-w['y1'],w['w'],'plaster')
    box(-X-t/2+.05,w['y0']+.02,z,t+.12,.04,w['w']+.08,'oak')
    h=w['y1']-w['y0']
    for k in (-.5,0,.5): box(-X-t/2,w['y0']+h/2,z+k*(w['w']-.05),.05,h,.045,'dark')
    for y in (w['y0']+.05,w['y0']+h*.7,w['y1']-.02): box(-X-t/2,y,z,.05,.045,w['w'],'dark')
# front wall
d=PLAN['door']; s=(2*X-d['w'])/2
for k in (-1,1): box(k*(X-s/2),H/2,Z+t/2,s,H,t,'plaster')
box(0,(H+d['h'])/2,Z+t/2,d['w'],H-d['h'],t,'plaster')
for k in (-1,1): box(k*(d['w']/2-.03),d['h']/2,Z+.1,.06,d['h'],.08,'dark')
box(0,d['h']-.03,Z+.1,d['w'],.06,.08,'dark')
# skirting and beams
box(0,.05,-Z+.01,2*X,.1,.02,'plaster'); box(X-.01,.05,0,.02,.1,2*Z,'plaster')
for z in np.linspace(-6.6,6.6,7): box(0,H-.09,z,2*X,.18,.11,'oak')
def spot(pos,tgt,e,size=46):
    a,b=Vector(P(*pos)),Vector(P(*tgt)); d=(b-a).normalized(); q=d.to_track_quat('-Z','Y').to_euler()
    for r_,h_,off,m_,to in ((.042,.15,0,'dark',shell),(.034,.004,.0775,'glow',glow)):
        bpy.ops.mesh.primitive_cylinder_add(radius=r_,depth=h_,vertices=24,location=a+d*off); o=bpy.context.object; o.rotation_euler=q; o.data.materials.append(MAT[m_]); to.append(o)
        for p in o.data.polygons: p.use_smooth=len(p.vertices)==4
        if m_=='dark':
            o.visible_shadow=True
    box(pos[0],(pos[1]+H)/2+.02,pos[2],.014,H-pos[1]-.04,.014,'dark')
    box(pos[0],H-.012,pos[2],.034,.024,.9 if abs(d.x)>abs(d.y) else .034,'dark') if False else None
    l=bpy.data.lights.new('s','SPOT'); l.energy=e*1.5; l.spot_size=math.radians(size); l.spot_blend=.75; l.shadow_soft_size=.035; l.color=(1,.9,.78)
    o=bpy.data.objects.new('s',l); o.location=a+d*.1; o.rotation_euler=q; col.objects.link(o)
def warm(x,y,z,sx,sz,e,tgt=None,c=(1,.86,.68)):
    l=bpy.data.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size=sx; l.size_y=sz; l.energy=e; l.color=c
    o=bpy.data.objects.new('a',l); o.location=P(x,y,z)
    dr=(Vector(P(*tgt))-Vector(P(x,y,z))) if tgt else Vector((0,0,-1)); o.rotation_euler=dr.to_track_quat('-Z','Y').to_euler(); col.objects.link(o)

# ---- the sewn pieces: one full-detail mesh each, shared by every copy of it
from mathutils import kdtree
WHITE = (1, 1, 1, 1)
def shade(hexc): return (*[max(.012, v * .92) for v in lin(hexc)], 1)
KIT = {}
def piece(slug, pose, light_):
    """mesh of a product, hung or folded; light_ copies keep about a fifth of the faces for the rails and piles"""
    k = (slug, pose, light_)
    if k in KIT: return KIT[k]
    m = MAT.get('cloth:' + slug)
    if not m: m = MAT['cloth:' + slug] = cloth_material(slug, per_object=True)
    o = beanie(m)[0] if slug == 'quiet-crown' else garment(f'{SEW}/{pose}', slug, m)[0]
    while o.modifiers: o.modifiers.remove(o.modifiers[0])
    if light_:
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = .30 if pose == 'h' else .22
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); o = None
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    else: me = o.data; bpy.data.objects.remove(o)
    me.validate(); KIT[k] = me; return me
def hang(name, slug, colour, at, y, yaw, light_=True, squash=1.):
    o = bpy.data.objects.new(name, piece(slug, 'h', light_)); o.location = P(at[0], y - RAIL, at[1]); o.rotation_euler = (0, 0, yaw); o.scale = (1, squash, 1); o.color = shade(PROD[slug]['colours'][colour]['hex']); col.objects.link(o)
    return o
RAIL = .083 + .021 - .0135   # the hook sits this far above the collar's own origin
def hanger(at, y, yaw, slug):
    legs = PROD[slug]['kind'] in ('trousers', 'shorts'); y0 = y - RAIL
    if legs:
        w = json.load(open(f'{SEW}/h/{slug}.json'))['waist'] * .72; parts = [([(-w - .03, 0, .034), (w + .03, 0, .034)], .004, 'metal')] + [([(s * w, 0, .034), (s * w, 0, -.026)], .010, 'metal') for s in (-1, 1)]; stem = .034
    else:
        nw, sh, slope = json.load(open(f'{SEW}/h/{slug}.json'))['shoulder']; half = sh - .03; xs = np.linspace(-half, half, 25)
        parts = [([(x, 0, -.022 - (slope * .96 + .006) * max(0, abs(x) - nw * .35) / (sh - nw * .35)) for x in xs], .009, 'oak')]; stem = -.02
    a = np.linspace(-.5 * math.pi, 1.02 * math.pi, 18); parts.append(([(0, 0, stem), (0, 0, .058)] + [(.021 * math.cos(q), 0, .083 + .021 * math.sin(q)) for q in a], .0021, 'metal'))
    for pts, r, m in parts:
        o = tube('hangers', np.array(pts, float), r, mat(m)); o.data.bevel_resolution = 2; o.location = P(at[0], y0, at[1]); o.rotation_euler = (0, 0, yaw)
def pile(slug, colours, at, y, yaw, scale=1.):
    """folded pieces on top of each other, each pressed by the ones above"""
    me = piece(slug, 'f', True); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); hi = float(np.percentile(co[:, 2], 90)); lo = float(co[:, 2].min()); n = len(colours); mid = (co.min(0) + co.max(0)) / 2
    for i, c in enumerate(colours):
        press = .92 if i == n - 1 else .72; j = random.uniform(-.035, .035)
        o = bpy.data.objects.new('pile', me); r = yaw + j + (math.pi if i % 2 and i < n - 1 else 0); dx, dy = Matrix.Rotation(r, 2) @ Vector((-mid[0] * scale, -mid[1] * scale)); q = P(at[0], y - lo * press, at[1]); o.location = (q[0] + dx + random.uniform(-.005, .005), q[1] + dy + random.uniform(-.005, .005), q[2]); o.rotation_euler = (0, 0, r); o.scale = (scale, scale, press); o.color = shade(PROD[slug]['colours'][c]['hex']); col.objects.link(o)
        y += (hi - lo) * press * .97 + .002
    return y
FOLDS = {'jersey': ('the-quiet-one', 'first-light', 'plain-word'), 'shirting': ('paper-thread', 'margin', 'first-light'), 'heavy': ('second-skin', 'field-study', 'plain-word'), 'sweats': ('undertone', 'low-voice', 'second-draft'), 'trousers': ('long-line', 'second-draft', 'half-measure'), 'poplin': ('the-negative-space', 'half-measure', 'margin')}
for p in PLAN['places']:
    ax, az = p['at']; f = math.radians(p['face']); c_, s_ = math.cos(f), math.sin(f); side = abs(p['face']) == 90
    L = lambda r, o: (ax + r * c_ + o * s_, az - r * s_ + o * c_)
    def lb(r, y, o, sr, sy, so, m, **k):
        x, z = L(r, o); return box(x, y, z, so if side else sr, sy, sr if side else so, m, **k)
    def rod(r, y, o, long, rad, m='metal'):
        x, z = L(r, o); return cyl(x, y, z, rad, long, m, 'z' if side else 'x')
    mat('panel_' + p['id'], p['panel'], .95)
    if p['kind'] == 'bay':
        lb(0, 1.36, -.44, 2.9, 2.72, .05, 'panel_' + p['id'])
        for r in (-1.46, 1.46): lb(r, 1.36, -.42, .05, 2.76, .1, 'oak')
        lb(0, 2.75, -.33, 2.97, .05, .28, 'oak'); lb(0, 2.16, -.22, 2.86, .035, .40, 'oak', bev=.004)
        for q in (-1, 1): rod(q * 1.03, 1.86, 0, .80, .0125); [rod(0, 1.86, 0, 0.001, .001)] if False else None
        for r in (-1.41, -.66, .66, 1.41):
            x, z = L(r, -.21); cyl(x, 1.86, z, .010, .42, 'metal', 'x' if side else 'z')
        legs = PROD[p['pieces'][0]['slug']]['kind'] == 'trousers'; low = .24 if legs else .34
        lb(0, low, -.17, 2.8, .045, .5, 'oak', bev=.004)
        for r in (-1.2, 1.2): lb(r, low / 2 - .01, -.17, .04, low - .02, .44, 'oak')
        a_, b_, c3 = FOLDS[p['id']]
        for i, (r, s, n) in enumerate(((-1.12, a_, 5), (-.72, c3, 4), (.72, b_, 5), (1.12, b_, 3), (-.3, a_, 3), (.3, c3, 5))):
            if not legs or abs(r) > .6: pile(s, [(i + (k // 2)) % 3 for k in range(n)], L(r, -.14), low + .0235, f)
        for i, (r, s, n) in enumerate(((-1.15, b_, 4), (-.75, a_, 5), (-.3, c3, 3), (.32, b_, 5), (.8, c3, 4), (1.18, a_, 4))): pile(s, [(i + 1 + (k // 2)) % 3 for k in range(n)], L(r, -.2), 2.1785, f)
        for q, pc in zip((-1, 1), p['pieces']):
            s = pc['slug']; x, z = L(q * .36, .02); cyl(x, 1.86, z, .0095, .76, 'metal', 'x' if side else 'z'); x, z = L(q * .36, .405); cyl(x, 1.872, z, .012, .012, 'metal', 'x' if side else 'z')
            for k in range(3): at_ = L(q * .36, .30 - .07 * (k + 1)); hang('run', s, 0, at_, 1.86, f + random.uniform(-.03, .03), squash=.62); hanger(at_, 1.86, f, s)
            for k in range(7):
                at_ = L(q * (.735 + .098 * k + random.uniform(-.010, .010)), 0); yaw = f + math.pi / 2 + random.uniform(-.09, .09); hang('run', s, (k // 3 + 1) % 3, at_, 1.86, yaw, squash=.60 + random.random() * .18); hanger(at_, 1.86, yaw, s)
        x, z = L(0, -.2); warm(x, 2.71, z, .06 if side else 2.6, 2.6 if side else .06, 11); x, z = L(0, -.12); warm(x, 2.13, z, .05 if side else 2.6, 2.6 if side else .05, 7)
        for q in (-.95, .0, .95):
            x, z = L(q, 1.75); gx, gz = L(q * .75, 0); spot((x, 3.3, z), (gx, 1.2, gz), 150)
    elif p['kind'] == 'plinth':
        x, z = L(0, 0); bpy.ops.mesh.primitive_cylinder_add(radius=.72, depth=.22, vertices=96, location=P(x, .11, z)); o = bpy.context.object; o.data.materials.append(mat('stone')); shell.append(o)
        for q in o.data.polygons: q.use_smooth = len(q.vertices) == 4
        cyl(x, (1.92 + .22) / 2, z - .05, .011, 1.72, 'metal'); cyl(x, 1.925, z - .025, .011, .07, 'metal', 'z')
        x2, z2 = L(.5, 1.8); spot((x2, 3.3, z2), (x, 1.3, z), 190); x2, z2 = L(-1.3, .9); spot((x2, 3.3, z2), (x, 1.2, z), 110)
    elif p['kind'] == 'stand':
        x, z = L(0, 0)
        for q in (-1, 1): cyl(x + q * .62, .93, z, .012, 1.86, 'metal'); cyl(x + q * .62, .012, z, .16, .024, 'metal', v=48)
        cyl(x, 1.86, z, .012, 1.24, 'metal', 'x')
        for k, q in enumerate((-.53, -.44, -.35, .36, .45, .54)): yaw = f + math.pi / 2 + random.uniform(-.1, .1); hang('run', 'field-study' if k < 3 else 'open-letter', (k + 1) % 3, (x + q, z), 1.86, yaw, squash=.7); hanger((x + q, z), 1.86, yaw, 'field-study')
        spot((x + .5, 3.3, z + 1.8), (x, 1.3, z), 180); spot((x - 1.1, 3.3, z + .9), (x, 1.2, z), 90)
    elif p['kind'] == 'shelf':
        lb(0, 1.36, -.33, 2.5, 2.72, .05, 'panel_' + p['id'])
        for r in (-1.27, 1.27): lb(r, 1.36, -.12, .045, 2.76, .44, 'oak')
        for y in (.34, 2.16): lb(0, y, -.10, 2.5, .04, .42, 'oak', bev=.004)
        lb(.79, 1.2, -.04, .92, .035, .54, 'oak', bev=.004); lb(0, 2.75, -.12, 2.58, .05, .44, 'oak')
        for q, e in ((-1.04, .16), (-.72, .24), (-.40, .16)): x, z = L(q, -.05); cyl(x, 1.86, z, .012, .50, 'oak', 'x' if side else 'z'); x, z = L(q, e); cyl(x, 1.86, z, .055, .11, 'oak', 'x' if side else 'z', v=48)
        rod(0, 1.758, .22, .62, .0175, 'oak'); [cyl(*(lambda t: (t[0], 1.758, t[1]))(L(q, -.05)), .010, .54, 'metal', 'x' if side else 'z') for q in (-.29, .29)]
        for i, (r, s, n) in enumerate(((-.95, 'loose-end', 4), (-.5, 'loose-end', 3), (0, 'carry', 5), (.5, 'loose-end', 4), (.95, 'carry', 4))): pile(s, [(i + k // 2) % 3 for k in range(n)], L(r, -.09), .361, f)
        for i, (r, s, n) in enumerate(((-.9, 'low-voice', 3), (-.35, 'undertone', 4), (.3, 'carry', 4), (.85, 'loose-end', 5))): pile(s, [(i + k // 2) % 3 for k in range(n)], L(r, -.09), 2.181, f)
        for q, c in ((-1.04, 1), (-.40, 2)): at_ = L(q, .16); o = hang('run', 'carry', c, at_, 1.70 + RAIL, f, squash=.8)
        crown = piece('quiet-crown', 'h', False)
        for r, y, c in ((.50, 1.2185, 1), (1.06, 1.2185, 2)):
            o = bpy.data.objects.new('run', crown); o.location = P(*[v for v in (L(r, .05)[0], y, L(r, .05)[1])]); o.rotation_euler = (0, 0, f + r); o.color = shade(PROD['quiet-crown']['colours'][c]['hex']); col.objects.link(o)
        x, z = L(.72, .05 - .04 + .19); cyl(L(.78, .10)[0], 1.262, L(.78, .10)[1], .045, .085, 'oak', v=40)
        for q in (-.8, .8): x, z = L(q, 1.7); gx, gz = L(q * .8, 0); spot((x, 3.3, z), (gx, 1.2, gz), 140)
        x, z = L(0, -.02); warm(x, 2.13, z, .05 if side else 2.3, 2.3 if side else .05, 7)
# ---- the piece each fixture shows: full detail, lit on its own so the site can recolour and move it
fronts = []
for p in PLAN['places']:
    f = math.radians(p['face'])
    for pc in p['pieces']:
        s = pc['slug']
        if s == 'plain-word': pc['y'] = y0 = pile(s, [1, 1, 2, 2, 0], (pc['at'][0], pc['at'][1]), PLAN['table']['h'], 0) if False else PLAN['table']['h']
        if s == 'quiet-crown': o = bpy.data.objects.new('front_' + s, piece(s, 'h', False)); o.location = P(pc['at'][0], pc['y'], pc['at'][1]); o.rotation_euler = (0, 0, f)
        elif p['kind'] == 'table': me = piece(s, 'f', False); lo = min(v.co.z for v in me.vertices); mx = [sum(q) / 2 for q in zip(*[(min(v.co[k] for v in me.vertices), max(v.co[k] for v in me.vertices)) for k in (0, 1)])]; mid = [(min(v.co[k] for v in me.vertices) + max(v.co[k] for v in me.vertices)) / 2 for k in (0, 1)]; o = bpy.data.objects.new('front_' + s, me); q = P(pc['at'][0], pc['y'], pc['at'][1]); o.location = (q[0] - mid[0], q[1] - mid[1], q[2] - lo)
        else:
            lift = {'carry': .0, 'loose-end': .0}.get(s, -RAIL); o = bpy.data.objects.new('front_' + s, piece(s, 'h', False)); o.location = P(pc['at'][0], pc['y'] + lift, pc['at'][1]); o.rotation_euler = (0, 0, f)
            if lift: hanger(pc['at'], pc['y'], f, s)
        o.color = shade(PROD[s]['colours'][0]['hex']); col.objects.link(o); fronts.append(o)
# table
tb=PLAN['table']; tx,tz=tb['at']; a,b=tb['size']
box(tx,tb['h']-.025,tz,a,.05,b,'oak',bev=.006)
for i in (-1,1):
    box(tx+i*(a/2-.12),(tb['h']-.05)/2,tz,.05,tb['h']-.05,b-.12,'oak',bev=.004)
box(tx,.2,tz,a-.3,.035,b-.2,'oak')
for i, (r, dz, s, n) in enumerate(((-.84, -.2, 'plain-word', 5), (-.84, .24, 'first-light', 3), (-.42, -.2, 'undertone', 3), (-.42, .24, 'plain-word', 4), (0, -.24, 'plain-word', 5), (.42, -.2, 'first-light', 5), (.42, .24, 'second-draft', 3), (.84, -.2, 'the-quiet-one', 4), (.84, .24, 'plain-word', 3))): pile(s, [(i + k // 2) % 3 for k in range(n)], (tx + r, tz + dz), tb['h'], random.uniform(-.03, .03), .9)
for r, s in ((-.7, 'low-voice'), (-.25, 'undertone'), (.2, 'low-voice'), (.65, 'open-letter')): pile(s, [0, 0, 1, 1, 2], (tx + r, tz), .2175, 0)
spot((tx-.6,3.3,tz+1.1),(tx-.4,.8,tz),90); spot((tx+.6,3.3,tz+1.1),(tx+.4,.8,tz),90)
# counter
cx,cz=PLAN['counter']['at']; a,b=PLAN['counter']['size']
box(cx,.5,cz,a,1.0,b,'stone',bev=.012); box(cx,1.02,cz,a+.05,.04,b+.05,'oak',bev=.004)
box(cx+.62,1.045,cz+.02,.3,.012,.22,'dark',rot=.2); box(cx+.62,1.057,cz+.02,.27,.012,.2,'cushion',rot=.12)
pile('the-quiet-one', [0, 0], (cx - .55, cz), 1.04, .05, .9); spot((cx,3.3,cz-.7),(cx,1,cz),90)
# bench
bx,bz=PLAN['bench']['at']; a,b=PLAN['bench']['size']
box(bx,.2,bz,a-.1,.05,b-.1,'oak')
for i in (-1,1): box(bx,.09,bz+i*(b/2-.2),a-.14,.18,.05,'oak')
box(bx,.32,bz,a,.19,b,'cushion',bev=.05,seg=4)
for p in shell[-1].data.polygons: p.use_smooth=True
# fitting platform and mirror frame
ft=PLAN['fitting']; x0,x1=ft['x'][0]-.65,ft['x'][-1]+.6
box((x0+x1)/2,ft['step']/2,(-Z+ft['z']+.75)/2,x1-x0,ft['step'],ft['z']+.75+Z,'stone',bev=.008)
box((x0+x1)/2,1.45,-Z+.02,x1-x0-.1,2.5,.04,'mirrorframe')
cm = mat('castcloth', '#b8ad9b', .95); light = []
FIG = json.load(open(W + '/lab/figs.json')); WD = np.load(W + '/lab/worn.npy')
for k_ in 'abcd':
    q_ = bpy.data.objects['tee_' + k_].data; sx_, sy_, sz_ = FIG[k_]['scale']
    for v_, d_ in zip(q_.vertices, WD): v_.co += Vector((d_[0] * sx_, d_[1] * sz_, d_[2] * sy_))
for i,k in enumerate('abcd'):
    for q in ('fig','trs','tee'):
        o=bpy.data.objects[f'{q}_{k}']; o.location=P(ft['x'][i],ft['step'],ft['z']); o.data.materials.clear(); o.data.materials.append(cm if q=='tee' else mat('dark') if q=='trs' else mat('skin','#d8d1c6',.6))

for i in range(4):
    fx=ft['x'][i]; spot((fx+.35,3.3,ft['z']+1.75),(fx,1.3,ft['z']),130,40)
    cyl(fx,ft['step']+.006,ft['z'],.27,.012,'steel',v=56)
    for q in ('fig','trs','tee'): bpy.data.objects[q+'_'+'abcd'[i]].location.z+=.012; light.append(bpy.data.objects[q+'_'+'abcd'[i]])
# objects from life
def prop(n,x,y,z,yaw,scale=1,keep=1):
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{W}/ph/m/{n}/{n}.gltf'); new=[o for o in bpy.data.objects if o not in before]; ms=[o for o in new if o.type=='MESH']; rest=[o.name for o in new if o.type!='MESH']
    bpy.context.view_layer.update(); tr=[(o,o.matrix_world.copy()) for o in ms]
    for o,M in tr: o.data=o.data.copy(); o.parent=None; o.data.transform(M); o.matrix_world=Matrix.Identity(4)
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active=ms[0]
    if len(ms)>1: bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active
    for e in rest: bpy.data.objects.remove(bpy.data.objects[e])
    if keep<1:
        m=o.modifiers.new('d','DECIMATE'); m.ratio=keep; bpy.ops.object.modifier_apply(modifier='d')
    o.name='prop_'+n; o.location=P(x,y,z); o.rotation_euler=(0,0,yaw); o.scale=(scale,)*3; props.append(o); print('PROP',n,len(o.data.vertices),[m.name for m in o.data.materials])
prop('modern_arm_chair_01',-5.05,.012,5.6,math.radians(115)); prop('potted_plant_02',5.42,0,-.45,1,1.0,.3); prop('potted_plant_02',-5.4,0,7.35,2.6,1.35,.3); prop('potted_plant_04',cx+.2,1.04,cz+.05,.4,.8); prop('ceramic_vase_02',cx-.95,1.04,cz+.1,.8,.75); prop('ceramic_vase_04',tx+.0,.2175,tz,0,.0001) if False else None
box(-4.75,.007,4.3,1.9,.014,3.6,'rug',bev=.005)
# daylight
wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; nt=wd.node_tree; im=bpy.data.images.load(W+'/ph/street.hdr'); im.scale(1024,512); px=np.empty(1024*512*4,np.float32); im.pixels.foreach_get(px); px=px.reshape(-1,4); lum=px[:,:3].mean(1); print('SKY',lum.mean(),np.percentile(lum,[50,90,99])); k=np.minimum(1,np.percentile(lum,97)/np.maximum(lum,1e-6)); px[:,:3]*=k[:,None]; clean=bpy.data.images.new('sky',1024,512,float_buffer=True); clean.pixels.foreach_set(px.ravel()); clean.update(); clean.pack(); bpy.data.images.remove(im); print('SKY clipped',px[:,:3].mean(0))
en=nt.nodes.new('ShaderNodeTexEnvironment'); en.image=clean; mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(0,0,math.radians(90)); tc=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Generated'],mp.inputs[0]); nt.links.new(mp.outputs[0],en.inputs[0]); nt.links.new(en.outputs[0],nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value=5/max(1e-3,px[:,:3].mean())
sn=bpy.data.lights.new('sun','SUN'); sn.energy=15; sn.angle=.009; sn.color=(1,.92,.8); so=bpy.data.objects.new('sun',sn); so.rotation_euler=Vector((.74,.36,-.5)).to_track_quat('-Z','Y').to_euler(); col.objects.link(so)

# ---- shell pieces joined, everything saved
def joined(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); return o
fl = joined([fl], 'floor'); sh = joined(shell, 'shell'); gl = joined(glow, 'glow')
for o in (fl, sh):
    me = o.data; l = (me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')).data
    for p in me.polygons:
        if o is sh and me.materials[p.material_index].name == 'oak' and len(p.vertices) == 4: continue
        n = [abs(c) for c in p.normal]; k = n.index(max(n))
        for li in p.loop_indices: c = me.vertices[me.loops[li].vertex_index].co; l[li].uv = (c.x, c.y) if k == 2 else (c.y, c.z) if k == 0 else (c.x, c.z)
json.dump(PLAN, open(W + '/store/plan_out.json', 'w'), indent=1)
bpy.ops.wm.save_as_mainfile(filepath=W + '/store/store.blend', compress=True)
print('STORE', len(bpy.data.objects), 'objects', sum(len(m.polygons) for m in bpy.data.meshes), 'faces stored', flush=True)
