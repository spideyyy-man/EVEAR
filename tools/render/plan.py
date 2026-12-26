"""Writes the shop plan: every fixture, every piece on it, where to stand, and where the camera took its pictures."""
import json, math, sys
bay = lambda id, name, at, face, stand, panel, *pieces: dict(id=id, name=name, kind='bay', at=at, face=face, stand=stand, panel=panel, pieces=list(pieces))
E, N = 5.52, -7.52
places = [
    bay('jersey', 'Jersey', [E, 4.2], -90, [3.3, 4.2], '#8c4a35', 'the-quiet-one', 'first-light'),
    bay('shirting', 'Shirting', [E, 1.1], -90, [3.3, 1.1], '#48563f', 'paper-thread', 'margin'),
    bay('heavy', 'Heavy', [E, -2.0], -90, [3.3, -2.0], '#52707c', 'second-skin', 'open-letter'),
    bay('sweats', 'Sweats', [E, -5.1], -90, [3.3, -4.9], '#7d6a72', 'undertone', 'low-voice'),
    bay('trousers', 'Trousers', [3.1, N], 0, [2.6, -5.25], '#c9b48f', 'long-line', 'second-draft'),
    bay('poplin', 'Poplin', [0.1, N], 0, [0.1, -5.25], '#8a6a34', 'the-negative-space', 'half-measure'),
    dict(id='table', name='Folded', kind='table', at=[0.9, 2.5], face=0, stand=[0.9, 4.25], panel='#8a6a34', pieces=['plain-word']),
    dict(id='silk', name='Silk', kind='plinth', at=[-2.3, 0.6], face=25, stand=[-1.5, 2.45], panel='#6b3a4c', pieces=['the-symbol']),
    dict(id='twill', name='Twill', kind='stand', at=[0.6, -1.7], face=0, stand=[0.6, 0.35], panel='#8a6a34', pieces=['field-study']),
    dict(id='shelf', name='Accessories', kind='shelf', at=[-5.62, -2.3], face=90, stand=[-3.55, -2.3], panel='#4e5648', pieces=['carry', 'loose-end', 'quiet-crown']),
]
plan = dict(
    room=dict(x=6, z=8, h=3.6), windows=dict(z=[6.0, 3.3, 0.6], w=1.8, y0=.35, y1=3.05), door=dict(w=2.8, h=2.8), places=places,
    fitting=dict(z=-6.5, x=[-5.15, -4.2, -3.25, -2.3], step=.12, stand=[-3.72, -3.9], near=2.35),
    counter=dict(at=[3.7, 7.05], size=[2.1, .62]), bench=dict(at=[-4.75, 3.3], size=[.6, 1.9]), table=dict(at=[.9, 2.5], size=[2.2, .95], h=.78),
    props=[dict(at=[-5.05, 5.6], size=[1, 1]), dict(at=[-5.4, 7.35], size=[.7, .7]), dict(at=[5.4, -.45], size=[.5, .5])])

# where each piece hangs, in the fixture's own axes: r along it, o out of the wall, y up (of the hanger, or of the fold)
SPOT = {'bay': [(-.36, .30, 1.86), (.36, .30, 1.86)], 'table': [(0, .12, .78)], 'plinth': [(0, 0, 1.92)], 'stand': [(0, 0, 1.86)],
        'shelf': [(-.72, .24, 1.70), (0, .22, 1.78), (.72, .24, 1.30)]}
SPOT_LOOK = {'the-quiet-one': 0}
def at(p, r, o):
    a = math.radians(p['face']); return [round(p['at'][0] + r * math.cos(a) + o * math.sin(a), 3), round(p['at'][1] - r * math.sin(a) + o * math.cos(a), 3)]
for p in places:
    p['pieces'] = [dict(slug=s, at=at(p, *SPOT[p['kind']][i][:2]), y=SPOT[p['kind']][i][2]) for i, s in enumerate(p['pieces'])]
json.dump(plan, open(sys.argv[1], 'w'), indent=1); print(sum(len(p['pieces']) for p in places), 'pieces')
