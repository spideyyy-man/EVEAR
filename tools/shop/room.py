import bpy,sys,math,json,bmesh,random
import numpy as np
from mathutils import Vector,Matrix,noise
W,PLAN,RES,SPP=sys.argv[-4],json.load(open(sys.argv[-3])),int(sys.argv[-2]),int(sys.argv[-1])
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
for z in np.linspace(-4.6,4.6,5): box(0,H-.09,z,2*X,.18,.11,'oak')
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
# garments: the simulated drape, shaped to each cut the way the site shapes it
D=np.load(W+'/lab/drape.npy'); FIG=json.load(open(W+'/lab/figs.json')); WD=np.load(W+'/lab/worn.npy')
for k_ in 'abcd':
    q_=bpy.data.objects['tee_'+k_].data; sx_,sy_,sz_=FIG[k_]['scale']
    for v_,d_ in zip(q_.vertices,WD): v_.co+=Vector((d_[0]*sx_,d_[1]*sz_,d_[2]*sy_))
FACES=[tuple(p.vertices) for p in bpy.data.objects['tee_a'].data.polygons]; CUT=json.load(open(W+'/lab/cuts.json'))
def sm(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def shaped(V,c):
    x,z,y=V[:,0],V[:,1],V[:,2]; sl=sm(.26,.35,np.abs(x)); nx=x*(1+(c['bodyWidth']-1)*(1-sl)); ny=y*c['bodyLength']; pv=np.sign(x)*.26*c['bodyWidth']
    k=sl>0; nx=np.where(k,pv+(nx-pv)*c['sleeve'],nx); ny=np.where(k,ny-sl*c['drop']*(np.abs(x)-.26),ny); q=np.stack([nx,z*c.get('depth',1),ny],1)
    q[:,2]+=ny.max()*(1.035/c['bodyLength']-1); return q
cm=mat('castcloth','#b8ad9b',.95); light=[]
def shirt(x,y,z,yaw,sc_=(.72,.5,.3),slug=None):
    V=shaped(D,CUT[slug])*[sc_[0],sc_[2],sc_[1]]; m=bpy.data.meshes.new('hero'); m.from_pydata([tuple(v) for v in V],[],FACES); m.materials.append(cm)
    for p in m.polygons: p.use_smooth=True
    o=bpy.data.objects.new('hero_'+slug,m); o.location=P(x,y,z); o.rotation_euler=(0,0,yaw); col.objects.link(o); light.append(o); return o
# the rest of a rail: a lighter shirt, one mesh per colour
hm=bpy.data.meshes.new('stock'); 
def stockmesh():
    U={};ix=[];pts=[]
    for v in D:
        k=tuple(np.round(v,4))
        if k not in U: U[k]=len(pts); pts.append(v)
        ix.append(U[k])
    f=[tuple(ix[i] for i in t) for t in FACES]; hm.from_pydata([tuple(p*np.array([.72,.3,.5])) for p in pts],[],[t for t in f if len(set(t))==3])
    o=bpy.data.objects.new('t',hm); col.objects.link(o); m=o.modifiers.new('d','DECIMATE'); m.ratio=.24
    me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); return me
STOCK=stockmesh(); SV=np.array([list(v.co) for v in STOCK.vertices]); SF=[tuple(p.vertices) for p in STOCK.polygons]; print('STOCK',len(SV))
def stock(x,y,z,yaw,seed):
    # garments pressed together: flatter, each a little different
    r=random.Random(seed); V=SV.copy(); V[:,1]*=.55+r.random()*.25
    V[:,1]+=.012*np.sin(V[:,2]*5+seed)+.02*r.uniform(-1,1)*(.7-V[:,2]); V[:,0]+=.012*r.uniform(-1,1)*(.7-V[:,2])
    m=bpy.data.meshes.new('st'); m.from_pydata([tuple(v) for v in V],[],SF)
    for p in m.polygons: p.use_smooth=True
    o=bpy.data.objects.new('st',m); o.location=P(x,y,z); o.rotation_euler=(0,0,yaw); col.objects.link(o); m.materials.append(cm); return o
def folded(x,y,z,rot,hexes,n):
    """A pile of folded shirts: rolled front edge, layered sides, soft top."""
    yy=y; NX,NY,NZ=22,15,11
    for i in range(n):
        th=.030+random.random()*.009; w_,d_=.305+random.uniform(-.012,.01),.238+random.uniform(-.01,.01); s0=random.random()*50; last=i==n-1
        ox,oz=random.uniform(-.007,.007),random.uniform(-.007,.007); ro=rot+random.uniform(-.045,.045); bm=bmesh.new(); vs={}
        lay=2 if th<.034 else 3
        def pt(u,v,t):
            # u,v in -1..1 across the pile, t 0..1 up the edge
            nx_=noise.noise(Vector((u*1.7+s0,v*1.7,1.3))); X_,Y_=u*w_/2,v*d_/2; edge=max(abs(u),abs(v)); 
            up=th*(.5+(t-.5)*(1-.10*max(0,edge-.8)/.2))
            if edge>.999:
                g=abs(((t*lay)%1)-.5)*2; bulge=(1-g**5)*.0085-.0085; w2=.004*noise.noise(Vector((u*4+s0,v*4,t*lay//1*3.1)))
                k=(1-abs(2*t-1)**4)*.006
                sx_=1 if abs(u)>.999 else 0; sy_=1 if abs(v)>.999 else 0
                X_+=math.copysign(1,u)*sx_*(bulge+w2+k-.004); Y_+=math.copysign(1,v)*sy_*(bulge+w2+k-.004)
            wr=.0028*nx_+.0016*noise.noise(Vector((u*5+s0,v*3.2,7)))
            return (X_,Y_,up+wr*(t if edge>.999 else 1)+(-.0022*max(0,edge-.72)/.28 if t>.99 else 0))
        def vert(k,p):
            if k not in vs: vs[k]=bm.verts.new(p)
            return vs[k]
        ring=[(2*a/NX-1,-1) for a in range(NX)]+[(1,2*a/NY-1) for a in range(NY)]+[(1-2*a/NX,1) for a in range(NX)]+[(-1,1-2*a/NY) for a in range(NY)]
        R=len(ring)
        def rnd(u,v):  # soft corners
            if abs(u)>.86 and abs(v)>.86:
                c=.86; du,dv=abs(u)-c,abs(v)-c; l=math.hypot(du,dv); m_=max(du,dv); f=m_/l if l else 1; return math.copysign(c+du*f,u),math.copysign(c+dv*f,v)
            return u,v
        def P2(u,v,t):
            x_,y_,z_=pt(u,v,t); a_,b_=rnd(u,v); return (x_+(a_-u)*w_/2,y_+(b_-v)*d_/2,z_)
        for j in range(NZ):
            for a in range(R):
                q=[(a,j),((a+1)%R,j),((a+1)%R,j+1),(a,j+1)]; bm.faces.new([vert(('e',)+k,P2(*ring[k[0]],k[1]/NZ)) for k in q])
        def tv(a,b):
            u,v=2*a/NX-1,2*b/NY-1
            if a in(0,NX) or b in(0,NY):
                for m_,(p,q) in enumerate(ring):
                    if abs(p-u)<1e-6 and abs(q-v)<1e-6: return vs[('e',m_,NZ)]
            return vert(('t',a,b),P2(u,v,1))
        for a in range(NX):
            for b in range(NY):
                if last or a in(0,1,NX-2,NX-1) or b in(0,1,NY-2,NY-1): bm.faces.new([tv(a,b),tv(a+1,b),tv(a+1,b+1),tv(a,b+1)])
        me=bpy.data.meshes.new('f'); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new('f',me); c=hexes[(i//2)%len(hexes)]
        o.location=P(x+ox,yy,z+oz); o.rotation_euler=(0,0,ro); col.objects.link(o); me.materials.append(mat('cloth_'+c[1:],c,.95)); stacks.append(o)
        for p in me.polygons: p.use_smooth=True
        yy+=th*.93
COL={'the-quiet-one':['#e9e3d6','#232527','#b08872'],'paper-thread':['#eae7df','#c9bda6','#3b3d3e'],'the-negative-space':['#e6dfd1','#2a2b2c','#7d5a44'],'second-skin':['#d8d6cf','#2f3d44','#9c5138'],'field-study':['#8b8d84','#33342f','#b08a4c'],'the-symbol':['#191a1c','#c7ad82','#6f6d68']}
hangs={p['slug']:[] for p in PLAN['places']}
for p in PLAN['places']:
    ax,az=p['at']; f=math.radians(p['face']); c_,s_=math.cos(f),math.sin(f)
    # local: r along the rail, o out of the wall
    def L(r,o): return ax+r*c_+o*s_, az-r*s_+o*c_
    side=abs(p['face'])==90
    def lb(r,y,o,sr,sy,so,m,**k):
        x,z=L(r,o); return box(x,y,z,so if side else sr,sy,sr if side else so,m,**k)
    mat('panel_'+p['slug'],p['panel'],.95)
    if p['kind']=='rail':
        lb(0,1.36,-.44,2.7,2.72,.05,'panel_'+p['slug'])
        for r in (-1.36,1.36): lb(r,1.36,-.42,.05,2.76,.1,'oak')
        lb(0,2.75,-.33,2.77,.05,.28,'oak')
        x,z=L(0,0); cyl(x,1.86,z,.0125,2.3,'metal','z' if side else 'x')
        for r in (-1.1,1.1):
            x,z=L(r,-.21); cyl(x,1.86,z,.011,.42,'metal','x' if side else 'z')
        lb(0,.34,-.17,2.6,.045,.5,'oak',bev=.004)
        for r in (-1.15,1.15): lb(r,.16,-.17,.04,.32,.44,'oak')
        for i,r in enumerate((-.85,-.42,.42,.85)):
            x,z=L(r,-.14); folded(x,.3635,z,f,[COL[p['slug']][i%3]],3+i%3)
        x,z=L(0,.14); shirt(x,1.05,z,f,slug=p['slug']); runs=[[],[],[]]
        for k in range(4):
            for q in (-1,1):
                i=k*2+(q>0); g=.52+.105*k+random.uniform(-.012,.012); x,z=L(q*g,0); hangs[p['slug']].append([round(x,4),round(z,4),round(f+math.pi/2+math.sin(i*12.9)*.07,4)]); runs[(i>>1)%3].append(stock(x,1.05,z,hangs[p['slug']][-1][2],i+len(p['slug'])))
        x,z=L(0,-.2); tx,tz=L(0,-.1); warm(x,2.71,z,.06 if side else 2.4,2.4 if side else .06,10)
        rails.append((p['slug'],runs))
        tx,tz=L(0,0)
        for q in (-.95,0,.95):
            x,z=L(q,1.75); gx,gz=L(q*.7,0); spot((x,3.3,z),(gx,1.15,gz),150)
    else:
        x,z=L(0,0)
        if p['kind']=='plinth':
            bpy.ops.mesh.primitive_cylinder_add(radius=.72,depth=.22,vertices=64,location=P(x,.11,z)); o=bpy.context.object; o.data.materials.append(mat('stone')); shell.append(o)
            for q in o.data.polygons: q.use_smooth=len(q.vertices)==4
            b=.22
        else: cyl(x,.012,z,.2,.024,'metal',v=40); b=.0
        cyl(x,(1.72+b)/2,z,.013,1.72-b,'metal')
        shirt(x,1.05,z,f,(.72,.5,.42),slug=p['slug']); 
        x2,z2=L(.45,1.8); spot((x2,3.3,z2),(x,1.2,z),170); x2,z2=L(-1.1,1.2); spot((x2,3.3,z2),(x,1.1,z),70)
# table
tb=PLAN['table']; tx,tz=tb['at']; a,b=tb['size']
box(tx,tb['h']-.025,tz,a,.05,b,'oak',bev=.006)
for i in (-1,1):
    box(tx+i*(a/2-.12),(tb['h']-.05)/2,tz,.05,tb['h']-.05,b-.12,'oak',bev=.004)
box(tx,.2,tz,a-.3,.035,b-.2,'oak')
for i,r in enumerate((-.78,-.39,0,.39,.78)):
    if i!=2: folded(tx+r,tb['h'],tz+.02,0,[COL['field-study'][i%3]],3+(i*2)%4)
folded(tx,tb['h'],tz+.06,.06,[COL['field-study'][0]],1)
for r in (-.6,0,.6): folded(tx+r,.2175,tz,0,COL['field-study'],5)
spot((tx-.6,3.3,tz+1.1),(tx-.4,.8,tz),90); spot((tx+.6,3.3,tz+1.1),(tx+.4,.8,tz),90)
# counter
cx,cz=PLAN['counter']['at']; a,b=PLAN['counter']['size']
box(cx,.5,cz,a,1.0,b,'stone',bev=.012); box(cx,1.02,cz,a+.05,.04,b+.05,'oak',bev=.004)
box(cx+.62,1.045,cz+.02,.3,.012,.22,'dark',rot=.2); box(cx+.62,1.057,cz+.02,.27,.012,.2,'cushion',rot=.12)
folded(cx-.55,1.04,cz,.05,['#e9e3d6'],2); spot((cx,3.3,cz-.7),(cx,1,cz),90)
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
prop('modern_arm_chair_01',-5.05,.012,3.75,math.radians(115)); prop('potted_plant_02',5.38,0,.35,1,1.25,.3); prop('potted_plant_02',-5.4,0,5.35,2.6,1.35,.3); prop('potted_plant_04',cx+.2,1.04,cz+.05,.4,.8); prop('ceramic_vase_02',cx-.95,1.04,cz+.1,.8,.75); prop('ceramic_vase_04',tx+.0,.2175,tz,0,.0001) if False else None
box(-4.75,.007,2.4,1.9,.014,3.6,'rug',bev=.005)
# daylight
wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; nt=wd.node_tree; im=bpy.data.images.load(W+'/ph/street.hdr'); im.scale(1024,512); px=np.empty(1024*512*4,np.float32); im.pixels.foreach_get(px); px=px.reshape(-1,4); lum=px[:,:3].mean(1); print('SKY',lum.mean(),np.percentile(lum,[50,90,99])); k=np.minimum(1,np.percentile(lum,97)/np.maximum(lum,1e-6)); px[:,:3]*=k[:,None]; clean=bpy.data.images.new('sky',1024,512,float_buffer=True); clean.pixels.foreach_set(px.ravel()); clean.update(); clean.pack(); bpy.data.images.remove(im); print('SKY clipped',px[:,:3].mean(0))
en=nt.nodes.new('ShaderNodeTexEnvironment'); en.image=clean; mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(0,0,math.radians(90)); tc=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Generated'],mp.inputs[0]); nt.links.new(mp.outputs[0],en.inputs[0]); nt.links.new(en.outputs[0],nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value=5/max(1e-3,px[:,:3].mean())
sn=bpy.data.lights.new('sun','SUN'); sn.energy=15; sn.angle=.009; sn.color=(1,.92,.8); so=bpy.data.objects.new('sun',sn); so.rotation_euler=Vector((.74,.36,-.5)).to_track_quat('-Z','Y').to_euler(); col.objects.link(so)
# join
def joined(objs,name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]; bpy.ops.object.join(); o=bpy.context.object; o.name=name
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); return o
fl=joined([fl],'floor'); sh=joined(shell,'shell'); st=joined(stacks,'stacks'); gl=joined(glow,'glow')
for slug,runs in rails:
    for k,g in enumerate(runs):
        if g: light.append(joined(g,f'rail_{slug}_{k}'))
light+=[st]+props
def uv0(o):
    me=o.data; keep=o.name=='shell'
    l=(me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')).data
    for p in me.polygons:
        if keep and me.materials[p.material_index].name=='oak' and len(p.vertices)==4: continue
        n=[abs(c) for c in p.normal]; k=n.index(max(n))
        for li in p.loop_indices:
            c=me.vertices[me.loops[li].vertex_index].co
            l[li].uv=(c.x,c.y) if k==2 else (c.y,c.z) if k==0 else (c.x,c.z)
for o in (fl,sh,st): uv0(o)
def uv1(o,margin):
    me=o.data; me.uv_layers.new(name='Light'); me.uv_layers.active_index=1
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(50),island_margin=margin); bpy.ops.object.mode_set(mode='OBJECT')
me=fl.data; l=me.uv_layers.new(name='Light').data; me.uv_layers.active_index=1
for p in me.polygons:
    for li in p.loop_indices:
        c=me.vertices[me.loops[li].vertex_index].co; l[li].uv=((c.x+X)/(2*X),(c.y+Z+1.2)/(2*Z+1.2)) if p.normal.z>.5 else (0,0)
uv1(sh,.002)
# hangers: one for the site to swing, the rest fixed on the rails
def curve(n,depth,pts):
    cu=bpy.data.curves.new(n,'CURVE'); cu.dimensions='3D'; cu.bevel_depth=depth; cu.bevel_resolution=2 if depth>.005 else 1; cu.resolution_u=5
    q=cu.splines.new('NURBS'); q.points.add(len(pts)-1); q.use_endpoint_u=True; q.order_u=3
    for p_,c_ in zip(q.points,pts): p_.co=(*c_,1)
    o=bpy.data.objects.new(n,cu); col.objects.link(o); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.convert(target='MESH'); return bpy.context.object
hw=curve('hanger',.0085,[(-.185,0,-.175),(-.12,0,-.135),(-.03,0,-.098),(0,0,-.092),(.03,0,-.098),(.12,0,-.135),(.185,0,-.175)])
hk=curve('hook',.0022,[(0,0,-.095),(0,0,-.045),(.004,0,-.03),(.02,0,-.018),(.02,0,.006),(0,0,.017),(-.018,0,.008),(-.019,0,-.004)])
for src,n,m in ((hw,'stockhanger','oak'),(hk,'stockhook','metal')):
    g=[]
    for h in hangs.values():
        for x,z,y in h:
            o=bpy.data.objects.new(n,src.data.copy()); o.location=P(x,1.86,z); o.rotation_euler=(0,0,y); col.objects.link(o); g.append(o)
    j=joined(g,n); j.data.materials.clear(); j.data.materials.append(MAT[m]); light.append(j)
for o in (hw,hk): o.hide_render=True
json.dump(hangs,open(W+'/lab/hangs.json','w')); json.dump([o.name for o in light],open(W+'/lab/light.json','w'))
bpy.ops.wm.save_as_mainfile(filepath=W+'/lab/room2.blend')
print('SIZE',len(sh.data.vertices),[(o.name,len(o.data.vertices)) for o in light])
