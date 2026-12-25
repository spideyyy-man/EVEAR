"""Packs shop.glb and cloth.bin for the site: short integers, WebP pictures, gzip. python shrink.py in_folder out_folder"""
import gzip, io, json, struct, sys
import numpy as np
from PIL import Image

IN, OUT = sys.argv[1:]
raw = open(IN + '/shop.glb', 'rb').read()
n = struct.unpack('<I', raw[12:16])[0]
g = json.loads(raw[20:20 + n])
body = raw[28 + n:]
KIND = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

def read(i):
    a = g['accessors'][i]
    v = g['bufferViews'][a['bufferView']]
    at = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    w = WIDE[a['type']]
    return np.frombuffer(body, KIND[a['componentType']], a['count'] * w, at).reshape(-1, w)

out, views, accessors = bytearray(), [], []

def view(data, target=None, stride=None):
    while len(out) % 4:
        out.append(0)
    views.append({k: x for k, x in dict(buffer=0, byteOffset=len(out), byteLength=len(data), target=target, byteStride=stride).items() if x is not None})
    out.extend(data)
    return len(views) - 1

def put(a, ctype, kind, stride=None, target=34962, **more):
    rows = a.astype(KIND[ctype])
    data = rows
    if stride:
        size = rows.dtype.itemsize
        data = np.zeros((len(rows), stride // size), rows.dtype)
        data[:, :rows.shape[1]] = rows
    accessors.append(dict(bufferView=view(data.tobytes(), target, stride), componentType=ctype, count=len(rows), type=kind, **more))
    return len(accessors) - 1

placed = {}
for m, mesh in enumerate(g['meshes']):
    points = [read(p['attributes']['POSITION']) for p in mesh['primitives']]
    lo = np.min([p.min(0) for p in points], 0)
    hi = np.max([p.max(0) for p in points], 0)
    mid, half = (lo + hi) / 2, float((hi - lo).max() / 2)
    placed[m] = mid, half
    for p, co in zip(mesh['primitives'], points):
        at = p['attributes']
        q = np.round((co - mid) / half * 32767)
        new = {'POSITION': put(q, 5122, 'VEC3', 8, normalized=True, min=q.min(0).astype(int).tolist(), max=q.max(0).astype(int).tolist())}
        new['NORMAL'] = put(np.round(read(at['NORMAL']) * 127), 5120, 'VEC3', 4, normalized=True)
        if 'COLOR_0' in at:
            c = read(at['COLOR_0'])
            c = c / (65535 if c.dtype == np.uint16 else 1)
            new['COLOR_0'] = put(np.round(c[:, :3] * 255), 5121, 'VEC3', 4, normalized=True)
        for k in at:
            if k.startswith('TEXCOORD'):
                new[k] = put(read(at[k]), 5126, 'VEC2')
        ix = read(p['indices'])
        p['indices'] = put(ix, 5123 if ix.max() < 65535 else 5125, 'SCALAR', target=34963)
        p['attributes'] = new

for node in g['nodes']:
    if 'mesh' not in node:
        continue
    mid, half = placed[node['mesh']]
    x, y, z, w = node.get('rotation', [0, 0, 0, 1])
    s = np.array(node.get('scale', [1, 1, 1]), float)
    r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    node['translation'] = (np.array(node.get('translation', [0, 0, 0])) + r @ (s * mid)).tolist()
    node['scale'] = (s * half).tolist()

for image in g.get('images', []):
    v = g['bufferViews'][image['bufferView']]
    at = v.get('byteOffset', 0)
    picture = Image.open(io.BytesIO(body[at:at + v['byteLength']]))
    data = io.BytesIO()
    picture.save(data, 'WEBP', quality=78, method=6)
    image.update(bufferView=view(data.getvalue()), mimeType='image/webp')
for t in g.get('textures', []):
    t['extensions'] = {'EXT_texture_webp': {'source': t.pop('source')}}

used = ['KHR_mesh_quantization', 'EXT_texture_webp']
g['extensionsUsed'] = sorted(set(g.get('extensionsUsed', []) + used))
g['extensionsRequired'] = used
while len(out) % 4:
    out.append(0)
g.update(bufferViews=views, accessors=accessors, buffers=[{'byteLength': len(out)}])
head = json.dumps(g, separators=(',', ':')).encode()
head += b' ' * (-len(head) % 4)
glb = struct.pack('<4sII', b'glTF', 2, 28 + len(head) + len(out)) + struct.pack('<I4s', len(head), b'JSON') + head + struct.pack('<I4s', len(out), b'BIN\0') + out
for name, data in (('room', glb), ('cloth', open(IN + '/cloth.bin', 'rb').read())):
    small = gzip.compress(data, 9, mtime=0)
    open(f'{OUT}/{name}.bin', 'wb').write(small)
    print(name, len(data), '->', len(small))
