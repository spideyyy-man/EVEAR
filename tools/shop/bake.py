import bpy,sys,time,json
import numpy as np
W,what,res,spp=sys.argv[-4],sys.argv[-3],int(sys.argv[-2]),int(sys.argv[-1])
bpy.ops.wm.open_mainfile(filepath=W+'/lab/room2.blend'); sc=bpy.context.scene
sc.render.engine='CYCLES'; cy=sc.cycles; cy.samples=spp; cy.max_bounces=6; cy.diffuse_bounces=5; cy.caustics_reflective=False; cy.caustics_refractive=False; cy.sample_clamp_indirect=6; cy.use_denoising=False
bk=sc.render.bake; bk.use_pass_direct=True; bk.use_pass_indirect=True; bk.use_pass_color=False; bk.margin=8
def sel(o):
    bpy.ops.object.select_all(action='DESELECT'); o.hide_set(False); o.select_set(True); bpy.context.view_layer.objects.active=o
if what in('floor','shell'):
    o=bpy.data.objects[what]; o.data.uv_layers.active=o.data.uv_layers['Light']; im=bpy.data.images.new('lm',res,res,float_buffer=True,alpha=False)
    for m in o.data.materials:
        nt=m.node_tree; n=nt.nodes.new('ShaderNodeTexImage'); n.image=im; nt.nodes.active=n
    sel(o); t0=time.time(); bpy.ops.object.bake(type='DIFFUSE'); a=np.empty(res*res*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(res,res,4)[::-1,:,:3]
    np.save(f'{W}/lab/lm_{what}.npy',a.astype(np.float16)); print('BAKED',what,res,round(time.time()-t0),'mean',a.mean().round(3),'p',np.percentile(a,[50,90,99]).round(3),flush=True)
else:
    # 'verts' lights everything, 'verts:hero_,trs_' only those; each is saved as soon as it is done
    bk.target='VERTEX_COLORS'; only=tuple(what[6:].split(',')) if ':' in what else ''; f=W+'/lab/verts.npz'; out=dict(np.load(f)) if only else {}
    for n in json.load(open(W+'/lab/light.json')):
        if not n.startswith(only or n): continue
        o=bpy.data.objects[n]; me=o.data
        while me.color_attributes: me.color_attributes.remove(me.color_attributes[0])
        ca=me.color_attributes.new('Light','FLOAT_COLOR','POINT'); me.color_attributes.active_color=ca; sel(o); t0=time.time(); bpy.ops.object.bake(type='DIFFUSE')
        v=np.empty(len(ca.data)*4,np.float32); ca.data.foreach_get('color',v); v=v.reshape(-1,4)[:,:3]
        # vertices at one point share their light; then one soft pass along the edges takes the grain out
        co=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',co); co=np.round(co.reshape(-1,3),4); _,ix=np.unique(co,axis=0,return_inverse=True); ix=ix.ravel(); k=ix.max()+1
        e=np.empty(len(me.edges)*2,np.int32); me.edges.foreach_get('vertices',e); e=ix[e.reshape(-1,2)]
        s=np.zeros((k,3)); c=np.bincount(ix,minlength=k)[:,None]; np.add.at(s,ix,v); s/=c
        for _ in range(4 if n.startswith('trs') else 2):
            l=s.sum(1); j=e[l[e].min(1)>.2*l[e].max(1)] # the dark inside of a garment does not bleed through to its face
            t=s*2; w=np.full((k,1),2.); np.add.at(t,j[:,0],s[j[:,1]]); np.add.at(t,j[:,1],s[j[:,0]]); np.add.at(w,j.ravel(),1.); s=t/w
        out[n]=s[ix].astype(np.float32); print('V',n,len(v),round(time.time()-t0),out[n].mean().round(3),np.percentile(out[n],99).round(3),flush=True); np.savez(f,**out)
