"""Draws the board: wood grain and soft bevels, all computed, no outside pictures.

Run: python3 art/board.py art/board.webp [size]   (needs Pillow, numpy)
"""
import sys
import numpy as np
from PIL import Image
rng=np.random.default_rng(7); N=int(sys.argv[2]) if len(sys.argv)>2 else 1280; C=N//8
def noise(h,w,sy,sx,octs=4):
    out=np.zeros((h,w)); amp=1; tot=0
    for o in range(octs):
        gy=max(2,int(h/sy)+2); gx=max(2,int(w/sx)+2)
        g=Image.fromarray(rng.random((gy,gx)).astype('f4'))
        out+=amp*np.asarray(g.resize((w,h),Image.BICUBIC)); tot+=amp; amp*=.55; sy=max(1,sy/2); sx=max(1,sx/2)
    return out/tot
def tile(base,grain,strength,vertical=True):
    S=C
    warp=noise(S,S,S*2.2,S*.6,2)
    x=np.arange(S)[None,:]/S+warp*.22+rng.random()*9
    rings=.5+.5*np.sin(x*2*np.pi*rng.uniform(5,9))
    fine=noise(S,S,S*.6,2.2,2)          # long thin fibres
    t=(.55*rings+.45*fine-.5)*strength+rng.uniform(-.05,.05)
    b=np.array(base,float); g=np.array(grain,float)
    a=np.clip(.35+t,0,1)[...,None]
    im=b*(1-a)+g*a
    # bevel: light from top left
    d=np.minimum.reduce([np.arange(S)[None,:].repeat(S,0),np.arange(S)[:,None].repeat(S,1)]); e=np.minimum.reduce([(S-1-np.arange(S))[None,:].repeat(S,0),(S-1-np.arange(S))[:,None].repeat(S,1)])
    k=S*.018
    im=im*(1+.10*np.exp(-d/k)-.16*np.exp(-e/k))[...,None]
    return im
LIGHT, LIGHT_GRAIN = (208, 192, 155), (180, 160, 120)
DARK, DARK_GRAIN = (84, 132, 127), (58, 101, 98)
A=np.zeros((N,N,3))
for r in range(8):
    for c in range(8):
        light=(r+c)%2==0
        A[r*C:r*C+C,c*C:c*C+C]=tile(LIGHT if light else DARK, LIGHT_GRAIN if light else DARK_GRAIN, .38 if light else .5)
yy,xx=np.mgrid[0:N,0:N]/N
A*= (1.05-.10*(xx*.5+yy*.5))[...,None]
Image.fromarray(np.clip(A,0,255).astype('u1')).save(sys.argv[1],quality=86,method=6)
