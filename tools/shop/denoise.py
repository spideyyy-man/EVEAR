import bpy,sys,numpy as np
W,n=sys.argv[-2:]
a=np.load(f'{W}/lab/lm_{n}.npy').astype(np.float32); r=a.shape[0]
b=np.ones((r,r,4),np.float32); b[...,:3]=a[::-1]
im=bpy.data.images.new('i',r,r,float_buffer=True,alpha=False); im.colorspace_settings.name='Non-Color'; im.pixels.foreach_set(b.ravel()); im.filepath_raw=f'{W}/lab/n_{n}.exr'; im.file_format='OPEN_EXR'; im.save()
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=1; sc.render.resolution_x=sc.render.resolution_y=r; sc.render.resolution_percentage=100
for o in list(bpy.data.objects):
    if o.type!='CAMERA': bpy.data.objects.remove(o)
g=bpy.data.node_groups.new('c','CompositorNodeTree'); g.interface.new_socket('Image',in_out='OUTPUT',socket_type='NodeSocketColor'); sc.compositing_node_group=g
i=g.nodes.new('CompositorNodeImage'); i.image=bpy.data.images.load(im.filepath_raw); i.image.colorspace_settings.name='Non-Color'
d=g.nodes.new('CompositorNodeDenoise'); o=g.nodes.new('NodeGroupOutput'); g.links.new(i.outputs[0],d.inputs[0]); g.links.new(d.outputs[0],o.inputs[0])
s=sc.render.image_settings; s.file_format='OPEN_EXR'; s.color_depth='32'; sc.view_settings.view_transform='Raw'; sc.render.filepath=f'{W}/lab/d_{n}.exr'; bpy.ops.render.render(write_still=True)
x=bpy.data.images.load(sc.render.filepath); x.colorspace_settings.name='Non-Color'; v=np.empty(r*r*x.channels,np.float32); x.pixels.foreach_get(v); v=v.reshape(r,r,-1)[::-1,:,:3]; np.save(f'{W}/lab/dn_{n}.npy',v); print('DN',n,a.mean(),v.mean(),np.abs(a-v).mean())
