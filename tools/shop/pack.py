import bpy,sys,json
import numpy as np
W,OUT,PLAN=sys.argv[-3:]; R=6.0
bpy.ops.wm.open_mainfile(filepath=W+'/lab/room2.blend'); L=np.load(W+'/lab/verts.npz'); B=json.load(open(W+'/lab/balance.json'))
enc=lambda v:np.sqrt(np.clip(v*B/R,0,1))
keep=[]
for o in bpy.data.objects:
    if o.type!='MESH' or o.name.startswith(('hero_','tee_','cast')): continue
    n=o.name
    if n in L:
        me=o.data
        while me.color_attributes: me.color_attributes.remove(me.color_attributes[0])
        ca=me.color_attributes.new('Light','FLOAT_COLOR','POINT'); me.color_attributes.active_color=ca; v=np.ones((len(ca.data),4),np.float32); v[:,:3]=enc(L[n]); ca.data.foreach_set('color',v.ravel())
    elif n not in('floor','shell','glow','hanger','hook'): print('SKIP',n); continue
    if n.startswith(('fig_','trs_')): o.location=(0,0,0)
    if n in('stacks','stockhook','stockhanger'):
        m=o.modifiers.new('d','DECIMATE'); m.ratio=.25 if n=='stacks' else .42; bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier='d')
    if n.startswith(('fig_','trs_','rail_','hanger','hook','stock')):
        while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
    o.hide_render=False; o.hide_set(False); keep.append(o)
for im in bpy.data.images:
    if im.size[0]>512 and im.source=='FILE': im.scale(512,512)
bpy.ops.object.select_all(action='DESELECT')
for o in keep: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT+'/shop.glb',use_selection=True,export_format='GLB',export_yup=True,export_texcoords=True,export_normals=True,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_image_format='JPEG',export_jpeg_quality=78,export_animations=False,export_skins=False,export_morph=False)
q=lambda a:np.clip(np.round(a/1.6*32767),-32767,32767).astype('<i2').tobytes()
yup=lambda a:np.stack([a[:,0],a[:,2],-a[:,1]],1)
plan=json.load(open(PLAN))
b=q(yup(np.load(W+'/lab/drape.npy')))+q(yup(np.load(W+'/lab/worn.npy')))
for n in ['hero_'+p['slug'] for p in plan['places']]+['tee_'+k for k in 'abcd']: b+=np.round(enc(L[n])*255).astype(np.uint8).tobytes()
open(OUT+'/cloth.bin','wb').write(b); print('EXP',len(b),[(o.name,len(o.data.vertices)) for o in keep])
