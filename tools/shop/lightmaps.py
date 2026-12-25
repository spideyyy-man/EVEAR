"""Finishes the light maps: every patch of wall or wood is cleaned with its own light only, then saved as WebP."""
import json, struct, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

W, OUT = sys.argv[1:]
BALANCE = json.load(open(W + '/lab/balance.json'))
RANGE = 6.0


def patches(size):
    """The light map's islands as a picture of numbers; 0 is empty."""
    raw = open(W + '/lab/out/shop.glb', 'rb').read()
    n = struct.unpack('<I', raw[12:16])[0]
    g, body = json.loads(raw[20:20 + n]), raw[28 + n:]

    def read(i, kind, wide):
        a = g['accessors'][i]
        at = g['bufferViews'][a['bufferView']].get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(body, kind, a['count'] * wide, at).reshape(-1, wide)

    mesh = g['meshes'][next(x['mesh'] for x in g['nodes'] if x.get('name') == 'shell')]
    corners = []
    for p in mesh['primitives']:
        uv = read(p['attributes']['TEXCOORD_1'], '<f4', 2)
        short = g['accessors'][p['indices']]['componentType'] == 5123
        corners.append(uv[read(p['indices'], '<u2' if short else '<u4', 1).ravel()])
    corners = np.concatenate(corners)
    # triangles that share a corner on the map belong to one island
    _, point = np.unique(np.round(corners * size * 4).astype(int), axis=0, return_inverse=True)
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    t = point.reshape(-1, 3)
    k = point.max() + 1
    links = coo_matrix((np.ones(len(t) * 2), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), (k, k))
    label = connected_components(links, directed=False)[1]
    picture = Image.new('I', (size, size))
    draw = ImageDraw.Draw(picture)
    for tri, id_ in zip(corners.reshape(-1, 3, 2) * size - 0.5, label[t[:, 0]]):
        draw.polygon([tuple(q) for q in tri], fill=int(id_) + 1)
    return np.asarray(picture)


def own_light(raw, clean):
    ids = patches(raw.shape[0])
    out = clean.copy()
    thin = 0
    for i, box in enumerate(ndimage.find_objects(ids), 1):
        if box is None:
            continue
        inside = (ids[box] == i).astype(np.float32)
        wide = ndimage.distance_transform_cdt(np.pad(inside, 1)).max()
        # a thin strip has no room for the denoiser: average its own samples instead
        source, sigma = (raw, 3.5) if wide < 8 else (clean, 0.6)
        thin += wide < 8
        weight = ndimage.gaussian_filter(inside, sigma, mode='constant')
        for c in range(3):
            v = ndimage.gaussian_filter(source[box][..., c] * inside, sigma, mode='constant') / np.maximum(weight, 1e-6)
            out[box][..., c][inside > 0] = v[inside > 0]
    # what surrounds a patch repeats its edge, so filtering never picks up a neighbour
    near = ndimage.distance_transform_edt(ids == 0, return_distances=False, return_indices=True)
    print('patches', ids.max(), 'thin', thin)
    return out[near[0], near[1]]


for n in ('floor', 'shell'):
    light = np.load(f'{W}/lab/dn_{n}.npy').astype(np.float32)
    if n == 'shell':
        light = own_light(np.load(f'{W}/lab/lm_{n}.npy').astype(np.float32), light)
    l = np.clip(light * BALANCE / RANGE, 0, 1)
    s = np.where(l <= .0031308, l * 12.92, 1.055 * np.power(l, 1 / 2.4) - .055) * 255
    s += np.random.default_rng(1).uniform(-.5, .5, s.shape)
    image = Image.fromarray(np.clip(s + .5, 0, 255).astype(np.uint8))
    image.save(f'{OUT}/shop-{n}.webp', quality=90, method=4)
    image.resize((1000, 1000)).save(f'{W}/lab/view_{n}.jpg')
