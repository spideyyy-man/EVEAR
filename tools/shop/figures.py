import bpy,sys,bmesh,math,json
import numpy as np
from mathutils import Vector,Matrix,noise
W=sys.argv[-2]; TEE=sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
src=W+'/humans/human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend'
names=['GEO-body_female_realistic','GEO-body_male_realistic']
with bpy.data.libraries.load(src) as (a,b): b.objects=[n for n in a.objects if any(n.startswith(k) for k in names)]
bodies={}
for n in names:
    o=bpy.data.objects[n]; V=[];F=[]
    for p in [o]+[c for c in b.objects if c.parent==o]:
        M=p.matrix_basis if p==o else o.matrix_basis@p.matrix_parent_inverse@p.matrix_basis
        k=len(V); V+=[M@v.co for v in p.data.vertices]; F+=[tuple(i+k for i in f.vertices) for f in p.data.polygons]
    A=np.array([[v.x,v.y,v.z] for v in V]); A[:,0]-=o.matrix_basis.translation.x; A[:,2]-=A[:,2].min()
    bodies[n]=(A,F); print('BODY',n,A.min(0).round(3),A.max(0).round(3))
# tee, normalized like the site; Blender axes: x, -z, y
bpy.ops.import_scene.gltf(filepath=TEE)
t=[o for o in bpy.context.scene.objects if o.type=='MESH'][0]
T=np.array([list(t.matrix_world@v.co) for v in t.data.vertices]); lo,hi=T.min(0),T.max(0)
T=(T-(lo+hi)/2)/(hi-lo)*[1.02,.5,1.46]; T[:,2]+=.73
TF=[tuple(p.vertices) for p in t.data.polygons]; bpy.data.objects.remove(t)
def mesh(name,V,F,mat=None):
    m=bpy.data.meshes.new(name); m.from_pydata([tuple(v) for v in V],[],F); m.update()
    o=bpy.data.objects.new(name,m); bpy.context.scene.collection.objects.link(o)
    for p in m.polygons: p.use_smooth=True
    return o
def keep(V,F,mask):
    idx=-np.ones(len(V),int); idx[mask]=np.arange(mask.sum())
    return V[mask],[tuple(int(idx[i]) for i in f) for f in F if all(mask[i] for i in f)]
def apply(o):
    bpy.context.view_layer.objects.active=o
    dg=bpy.context.evaluated_depsgraph_get(); m=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data=m
def join(name,parts):
    V=[];F=[]
    for v,f in parts:
        k=len(V); V+=list(v); F+=[tuple(i+k for i in x) for x in f]
    return mesh(name,V,F)
SPEC=[('a',0,1.68,.74,.58,1.0,14,-1),('b',1,1.86,.78,.62,1.0,-10,1),('c',0,1.76,.81,.63,1.09,-16,1),('d',1,1.78,.85,.68,1.1,9,-1)]
out={}
for key,bi,H,sx,sz,build,turn,lead in SPEC:
    A,F=bodies[names[bi]]; h=A[:,2].max(); V=A*(H/h); V[:,0]*=build; V[:,1]*=(1+(build-1)*1.2)
    sy=.262*H; sxx=sx*H/1.78; top=.858*H; base=top-1.46*sy
    # legs: pelvis slice centred under the shirt
    hem=base+.05
    core=np.abs(V[:,0])<.125*H
    sl=V[(np.abs(V[:,2]-hem)<.015)&(np.abs(V[:,0])<.12*H*build)]
    V[:,1]-=(sl[:,1].min()+sl[:,1].max())/2
    parts=[]
    # head and neck
    neckz=.875*H; nk=V[(np.abs(V[:,2]-neckz)<.012)&(np.abs(V[:,0])<.09)]
    D=V.copy(); D[:,1]+= (.045*sz)-(nk[:,1].min()+nk[:,1].max())/2+.0
    floor=top-.135*sy*1.0
    r=np.abs(D[:,0]); m=(D[:,2]>floor-.05)&(r<.2)&((D[:,2]>top+.02)|(np.hypot(D[:,0],D[:,1]-.045*sz)<.064*build*H/1.75)|((D[:,1]<.045*sz-.02)&(r<.075)&(D[:,2]>top-.09)))
    hv,hf=keep(D,F,m)
    c=np.array([0,.045*sz,0]); w=np.clip((hv[:,2]-(top+.01))/.09,0,1); w=w*w*(3-2*w); ang=np.radians(turn)*w
    p=hv-c; hv=np.stack([p[:,0]*np.cos(ang)-p[:,1]*np.sin(ang),p[:,0]*np.sin(ang)+p[:,1]*np.cos(ang),p[:,2]],1)+c
    parts.append((hv,hf))
    # hands: forearm and hand moved onto the sleeve
    for s in (-1,1):
        side=V[:,0]*s; tip=V[np.argmax(side)]
        arm=(side>.17*H)&(V[:,2]>.35*H); P=V[arm]; mu=P.mean(0); ax=np.linalg.svd(P-mu,full_matrices=False)[2][0]
        if ax[2]>0: ax=-ax
        u=(V-tip)@ax; best=None
        for d in np.arange(-.24,-.13,.008):
            q=P[np.abs((P-tip)@ax-d)<.008]
            if len(q)<6: continue
            q=q-ax*((q-tip)@ax)[:,None]; rad=np.linalg.norm(q-q.mean(0),axis=1).mean()
            if best is None or rad<best[0]: best=(rad,d)
        d=best[1]; q=P[np.abs((P-tip)@ax-d)<.01]; wrist=q.mean(0)
        am=arm&(u>d-.05); av,af=keep(V,F,am)
        cuff=T[(T[:,2]<.06)&(T[:,0]*s>.36)]; cc=(cuff.min(0)+cuff.max(0))/2
        up=T[(np.abs(T[:,2]-.32)<.03)&(T[:,0]*s>.3)]; uc=(up.min(0)+up.max(0))/2
        sc=np.array([sxx,sz,sy]); cw=cc*sc+[0,0,base]; uw=uc*sc+[0,0,base]; dr=cw-uw; dr/=np.linalg.norm(dr)
        R=np.array(Vector(ax).rotation_difference(Vector(dr)).to_matrix())
        cw[2]=base+.004
        parts.append((((av-wrist)@R.T)+cw,af))
    # feet
    fm=V[:,2]<.085*H; Vl=V.copy()
    stride=.045*lead; Vl[:,1]+=np.where(V[:,0]>0,-stride,stride)*np.clip(1-V[:,2]/(.45*H),0,1)
    parts.append(keep(Vl,F,fm))
    skin=join('fig_'+key,parts)
    # trousers: the legs, straightened and given ease
    lm=(V[:,2]>.045*H)&(V[:,2]<.565*H)&(np.abs(V[:,0])<.19*H)&~((V[:,2]>.40*H)&(np.abs(V[:,0])>.108*H*build))
    lv,lf=keep(Vl,F,lm); knee=.29*H
    L=lv.copy()
    for s in (-1,1):
        for i in np.where((lv[:,0]*s>0)&(lv[:,2]<.46*H))[0]:
            pass
        idx=np.where((lv[:,0]*s>0)&(lv[:,2]<.455*H))[0]
        z=lv[idx,2]; bins=np.arange(.04*H,.48*H,.02); ctr=[];
        for b0 in bins:
            q=lv[idx][np.abs(z-b0)<.02]; ctr.append((q[:,:2].min(0)+q[:,:2].max(0))/2 if len(q) else [np.nan]*2)
        ctr=np.array(ctr); ok=~np.isnan(ctr[:,0]); cx=np.interp(z,bins[ok],ctr[ok,0]); cy=np.interp(z,bins[ok],ctr[ok,1])
        dx,dy=lv[idx,0]-cx,lv[idx,1]-cy; rr=np.hypot(dx,dy)+1e-6
        want=np.interp(z,[.04*H,.25*H,.40*H,.455*H],[.074,.076,.086,.0])*(H/1.78)*(1+(build-1)*.8); nr=np.maximum(rr+.008,want)
        L[idx,0]=cx+dx/rr*nr; L[idx,1]=cy+dy/rr*nr
    up=lv[:,2]>=.455*H; L[up,0]*=1.03; L[up,1]*=1.05
    hz=L[np.abs(L[:,2]-hem)<.03]; k=np.clip((L[:,2]-(base-.075))/.06,0,1); k=k*k*(3-2*k)
    fx=min(1,.86*.256*sxx/np.abs(hz[:,0]).max()); fy=min(1,.76*.23*sz/np.abs(hz[:,1]).max())
    L[:,0]*=1+(fx-1)*k; L[:,1]*=1+(fy-1)*k
    tr=mesh('trs_'+key,L,lf)
    bm=bmesh.new(); bm.from_mesh(tr.data); bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary],sides=0); bm.to_mesh(tr.data); bm.free()
    md=tr.modifiers.new('r','REMESH'); md.mode='VOXEL'; md.voxel_size=.009; md.use_smooth_shade=True
    md=tr.modifiers.new('s','SMOOTH'); md.factor=.5; md.iterations=14
    apply(tr)
    for v in tr.data.vertices:
        n=v.normal; co=v.co; k=max(0,1-abs(co.z-.27*H)/.16)*.6+max(0,1-abs(co.z-.07*H)/.13)+max(0,1-abs(co.z-.45*H)/.1)*.7
        f=noise.noise(Vector((co.x*9,co.y*9,co.z*26+7*bi)))+.5*noise.noise(Vector((co.x*20,co.y*20,co.z*48)))
        v.co=co+n*f*.0075*k
    md=tr.modifiers.new('d','DECIMATE'); md.ratio=min(1,5200/len(tr.data.polygons)); apply(tr)
    for p in tr.data.polygons: p.use_smooth=True
    hp=np.array([list(v.co) for v in tr.data.vertices]); hp=hp[np.abs(hp[:,2]-hem)<.02]
    out[key]=dict(height=H,scale=[round(sxx,4),round(sy,4),round(sz,4)],y=round(base,4),hip=[round(float(np.abs(hp[:,0]).max()),4),round(float(np.abs(hp[:,1]).max()),4)],shirt=[round(.256*sxx,4),round(.23*sz,4)])
    print('FIG',key,out[key],len(skin.data.vertices),len(tr.data.vertices))
    tee=mesh('tee_'+key,T*np.array([sxx,sz,sy])+[0,0,base],TF)
json.dump(out,open(W+'/lab/figs.json','w'))
bpy.ops.wm.save_as_mainfile(filepath=W+'/lab/figs.blend')
# preview
def mat(n,c,r):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=r; return m
ms={'fig':mat('s',(.42,.27,.19),.55),'trs':mat('t',(.03,.03,.035),.9),'tee':mat('c',(.75,.7,.6),.9)}
for i,k in enumerate('abcd'):
    for p in ms:
        o=bpy.data.objects[f'{p}_{k}']; o.location.x=(i-1.5)*.95; o.data.materials.append(ms[p])
sc=bpy.context.scene; w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.6,.62,.65,1)
l=bpy.data.lights.new('l','AREA'); l.energy=250; l.size=2; lo_=bpy.data.objects.new('l',l); lo_.location=(-3,-3,3.2); lo_.rotation_euler=(math.radians(55),0,math.radians(-45)); sc.collection.objects.link(lo_)
c=bpy.data.cameras.new('c'); c.lens=50; co=bpy.data.objects.new('c',c); co.location=(0,-6.2,1.25); co.rotation_euler=(math.radians(87),0,0); sc.collection.objects.link(co); sc.camera=co
sc.render.engine='CYCLES'; sc.cycles.samples=12; sc.cycles.use_denoising=True; sc.render.resolution_x=1200; sc.render.resolution_y=704; sc.render.filepath=W+'/lab/figs.png'

