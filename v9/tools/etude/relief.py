from rec2 import *
from PIL import ImageDraw
z=np.load('os/recal_moy.npz');M,o=z['M'],z['o'];ex=np.load('os/externe.npz');rp=ex['p']@M+o;rt=cKDTree(rp)
B=np.load('os/cale.npz')
def vn(v):
    f=v[T];n=np.cross(f[:,1]-f[:,0],f[:,2]-f[:,0]);N=np.zeros_like(v);[np.add.at(N,T[:,k],n) for k in range(3)];return N/np.maximum(np.linalg.norm(N,axis=1),1e-9)[:,None]
def haute(p,d,sig=16):
    t=cKDTree(p[::3]);D,i=t.query(p,k=200,workers=-1);w=np.exp(-D**2/2/sig**2);return d-(d[::3][i]*w).sum(1)/w.sum(1)
used=np.unique(T);moy=V('moy');base=V('base');es=V('essai');n=vn(moy)
s=used[(moy[used,0]<-20)&(moy[used,1]>170)&(moy[used,1]<345)&(moy[used,2]>5)&(ear[used]<20)&(n[used,0]<-.15)]
p,nn=moy[s],n[s];D,i=rt.query(p,k=12,workers=-1);dr=((rp[i]-p[:,None])*nn[:,None]).sum(2).mean(1);ok=D[:,0]<14
hr=haute(p[ok],dr[ok]);he=haute(p[ok],((es-base)[s]*nn).sum(1)[ok]);hv=haute(p[ok],((base-moy)[s]*nn).sum(1)[ok])
W=Image.new('RGB',(1650,900),(12,12,12));d=ImageDraw.Draw(W)
for j,(h,t) in enumerate([(hr,'homme reel - moyenne'),(hv,'V9 - moyenne'),(he,'essai - V9')]):
    X=lambda q:(j*550+40+q[...,2]*3.6,880-(q[...,1]-165)*4.6);x,y=X(p[ok])
    for a,b,v in zip(x,y,h):
        c=max(-1,min(1,v/3));col=(int(200+55*max(c,0)),int(200*(1-abs(c))),int(200*(1-max(c,0)))) if c>0 else (int(200*(1+c)),int(200*(1+c)),255);d.rectangle((a-4,b-4,a+4,b+4),fill=col)
    for k,c in [('mandibule',(255,255,0)),('pommette',(0,255,120)),('masseter',(255,0,255))]:
        q=B[k].reshape(-1,3);q=q[(q[:,0]<0)&(q[:,2]>5)];H=set(zip((q[:,2]//2).astype(int),(q[:,1]//2).astype(int)));E=[h for h in H if any((h[0]+u,h[1]+w) not in H for u,w in[(1,0),(-1,0),(0,1),(0,-1)])]
        for u,w in E:
            a,b=X(np.array([0,w*2+1,u*2+1]));d.rectangle((a-1,b-1,a+1,b+1),fill=c)
    d.text((j*550+20,10),t+'  rouge=saillie bleu=creux +-3mm',fill=(255,255,255))
W.save('sheet.png');np.savez('os/relief.npz',p=p[ok],h=hr,d=dr[ok])
g=(p[ok][:,1]<300)&(p[ok][:,1]>178)&(p[ok][:,2]<112);c=lambda a:round(float(np.corrcoef(hr[g],a[g])[0,1]),2);tot=haute(p[ok],((es-moy)[s]*nn).sum(1)[ok]);print('ressemblance au relief réel : V9',c(hv),'essai',c(tot),'| amplitude réel',hr[g].std().round(2),'V9',hv[g].std().round(2),'essai',tot[g].std().round(2))
