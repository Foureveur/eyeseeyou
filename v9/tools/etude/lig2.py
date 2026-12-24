from rec2 import *
import json
B=np.load('os/cale.npz');m=B['mandibule'].reshape(-1,3).copy();m[:,0]=abs(m[:,0])
def bas(m): # contour postérieur puis inférieur, vu de profil
    con=m[m[:,1]>m[:,1].max()-6];yc=con[:,1].min()-6;g=m[(m@np.array([0,-1,-1.])).argmax()]
    a=[];
    for y in np.arange(yc,g[1]+6,-4):
        s=m[abs(m[:,1]-y)<1.5];j=s[:,2].argmin();a.append(s[j])
    for z in np.arange(g[2]+5,m[:,2].max()-4,5):
        s=m[(abs(m[:,2]-z)<1.5)];j=s[:,1].argmin();a.append(s[j])
    return np.array(a),g
L,g=bas(m);print('gonion',g.round(1));print('bord réel [z,y,x]',[[round(p[2]),round(p[1]),round(p[0])] for p in L])
raw=stl('FMA52748').reshape(-1,3);raw=raw+[.6,0,0];raw[:,0]=abs(raw[:,0]);Lr,gr=bas(raw)
# angle goniaque : tangente au bord postérieur / tangente au bord inférieur
def ang(L,g):
    p=L[(L[:,1]>g[1]+12)&(L[:,1]<g[1]+38)&(L[:,2]<g[2]+12)];q=L[(L[:,2]>g[2]+15)&(L[:,2]<g[2]+50)];d=lambda s,f:np.linalg.svd(s[:,1:]-s[:,1:].mean(0))[2][0]
    a=d(p,0);b=d(q,0);a*=np.sign(a[0]);b*=np.sign(b[1]);return np.degrees(np.arccos(a@b)),np.degrees(np.arctan2(-b[0],b[1]))
print('angle goniaque sujet, pente du bord',np.round(ang(Lr,gr),1),'après calage',np.round(ang(L,g),1))
r=raw;print('sujet : largeur aux angles',round(2*r[(r[:,1]<gr[1]+12)&(r[:,2]<gr[2]+15)][:,0].max(),1),'hauteur branche',round(np.linalg.norm(r[r[:,1].argmax()][1:]-gr[1:]),1))
c=B['pommette'].reshape(-1,3).copy();c[:,0]=abs(c[:,0]);A=[]
for z in range(24,96,6):
    s=c[(abs(c[:,2]-z)<1.5)&(c[:,1]>255)&(c[:,1]<303)];k=s[s[:,0]>s[:,0].max()-3];A.append([z,round(np.median(k[:,1])),round(s[:,0].max())])
print('arcade [z,y,x]',A)
t=B['temporal'].reshape(-1,3).copy();print('temporal',t.min(0).round(),t.max(0).round());E=[]
for z in range(-60,100,12):
    s=t[abs(t[:,2]-z)<3];E.append([z,round(s[:,1].max())]) if len(s) else 0
print('bord haut du muscle temporal',E)
q=B['masseter'].reshape(-1,3).copy();print('masseter bords [y, z arrière, z avant, x]',[[y,*(lambda s:(round(s[:,2].min()),round(s[:,2].max()),round(abs(s[:,0]).max())))(q[abs(q[:,1]-y)<2])] for y in range(212,282,8) if (abs(q[:,1]-y)<2).any()])
s=B['scm'].reshape(-1,3);print('scm axe [y,z,x]',[[y,*(lambda s:(round(s[:,2].mean()),round(abs(s[:,0]).mean())))(s[abs(s[:,1]-y)<3])] for y in range(130,275,18) if (abs(s[:,1]-y)<3).any()])
