import bpy,sys,math,json
import numpy as np
from mathutils import Vector,noise
W=sys.argv[-1]; T=np.load(W+'/lab/teeN.npy')
bpy.ops.wm.open_mainfile(filepath=W+'/lab/figs.blend'); F=[tuple(p.vertices) for p in bpy.data.objects['tee_a'].data.polygons]
S=np.array([.72,.30,.5])
key={};ix=np.zeros(len(T),int);U=[]
for i,p in enumerate(np.round(T,4)):
    k=tuple(p); ix[i]=key.setdefault(k,len(key)); U+= [T[i]] if ix[i]==len(U) else []
U=np.array(U);G=[f for f in (tuple(int(ix[i]) for i in f) for f in F) if len(set(f))==3]
def normals(p):
    m=bpy.data.meshes.new('n'); m.from_pydata([tuple(v) for v in p],[],G); return np.array([list(v.normal) for v in m.vertices])
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def between(p,who): # which points have cloth both in front of and behind them
    from mathutils.bvhtree import BVHTree
    t=BVHTree.FromPolygons([tuple(v) for v in p],G); hit=lambda v,d:t.ray_cast(Vector((v[0]+1e-5,v[1]+d*.0015,v[2]+1e-5)),Vector((0,d,0)))[0] is not None
    return np.array([i for i in who if hit(p[i],-1) and hit(p[i],1)],int)
# the scan is closed by a lining across the waist; it must never show through the folds
lining=between(U*S,np.flatnonzero((np.abs(U[:,0])<.24)&(U[:,2]<1.0))) # up to the side seams
N=normals(U*S); N[:,2]*=.15; x,y=U[:,0],U[:,2]; front=N[:,1]<0
def nz(sx,sy,s): return np.array([noise.noise(Vector((a*sx,b*sy,s+(5 if f else 0)))) for a,b,f in zip(x,y,front)])
def ridge(d,w): # a rounded crest with a tighter valley beside it
    return np.exp(-(d/w)**2)-.55*np.exp(-((d-1.55*w)/(.8*w))**2)
sleeve=sm(.25,.33,np.abs(x)); warp=.022*nz(3,2.2,1)+.008*nz(7,5,9)
def lines(L,amp0):
    h=np.zeros(len(U))
    for (x0,y0,x1,y1,w,a) in L:
        t=np.clip((y0-y)/(y0-y1),0,1.2); c=x0+(x1-x0)*t; h+=a*sm(0,.55,t)*(1-sm(1.0,1.2,t))*ridge(x+warp-c,w*(.65+.6*t))
    return h*amp0
hang=[(-.205,1.24,-.20,-.2,.036,.9),(-.13,1.16,-.10,-.2,.046,1),(-.02,.86,.0,-.2,.05,.55),(.10,1.0,.085,-.2,.044,.8),(.195,1.22,.185,-.2,.038,1)]
fold=lines(hang,.0125)*(1-sleeve); h=np.zeros(len(U)) # an empty shirt ripples as one sheet: front, back and lining move together
# the cloth between the shoulders sinks a little under the collar
arc=1.17-.10*(1-(x/.19)**2); h+=np.where(front,.0045*np.exp(-((y-arc)/.028)**2)*(np.abs(x)<.19)*(1-np.abs(x)/.19),0)
# sleeves hang almost empty
u=(np.abs(x)-.26)-(1.3-y)*.16; h+=sleeve*.0065*(ridge(u-.02+warp,.016)+.7*ridge(u-.075+warp,.014))*sm(1.25,1.0,y)*sm(.05,.16,y)
h+=.0022*nz(6,3,3)*sm(1.4,1.2,y)
Q=U*S+N*h[:,None]; Q[:,1]-=fold; Q[lining,1]=U[lining,1]*S[1]*.45-fold[lining]
# thinner body: a hung shirt falls flat towards the hem
flat=1-.22*sm(1.2,.1,y)*(1-sleeve); Q[:,1]*=flat
# worn: slack over the waist, pulls from the armpit, creases inside the elbow
Lx=np.abs(x); w=np.zeros(len(U))
for k,(y0,s,a) in enumerate([(.13,1,1),(.23,-1,.9),(.35,1,.6),(.47,-1,.35)]):
    c=y0+.05*np.sin(x*9*s+k*2)+.10*s*x+warp*2; w+=a*ridge(y-c,.026)*(.35+.65*sm(.05,.2,Lx))
for s in (-1,1):
    for (a0,sl,am) in ((1.06,.9,1),(1.0,1.5,.7)):
        d=(y-(a0-(.25-x*s)*sl)); w+=am*.28*ridge(d+warp,.024)*sm(.02,.1,x*s)*sm(.27,.22,x*s)
w=w*.0066*sm(.04,.16,y)*(1-sleeve)+sleeve*.005*(ridge(y-.66+Lx*.5+warp*2-.17,.022)+ridge(y-.58+Lx*.3+warp*2-.1,.02)+.8*ridge(y-.14+warp*2,.018)+.6*ridge(y-.2-Lx*.1+warp*2,.02))*sm(.04,.1,y)
w=w*sm(.02,.07,y)+.002*nz(6,4,20); low=sm(.42,.25,y)*(1-sleeve); w=w*(1-low)+low*(np.maximum(w,0)+.009) # the hem lies over the waistband, never inside it
R=U*S+N*w[:,None]
print('LINING',len(lining),'showing',len(np.setdiff1d(lining,between(Q,lining)))); assert len(np.setdiff1d(lining,between(Q,lining)))==0
np.save(W+'/lab/drape.npy',(Q/S)[ix]); np.save(W+'/lab/worn.npy',((R-U*S)/S)[ix]); print('MAX',np.abs(h).max(),np.abs(w).max())
