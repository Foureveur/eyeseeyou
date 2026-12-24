import numpy as np,json
from scipy.spatial import cKDTree
from osl import *
ear=np.fromfile('os/ear.u8','u1');T=np.fromfile('os/tri.u32','<u4').reshape(-1,3)
V=lambda n:np.fromfile(f'os/{n}.f32','<f4').reshape(-1,4)[:,:3].astype(float)*1e3
def outer(p,n,ax):  # surface externe : rayon maximal par direction autour d'un axe
    r=np.hypot(p[:,0]-ax[0],p[:,2]-ax[2]);a=((np.arctan2(p[:,0]-ax[0],p[:,2]-ax[2])/np.pi+1)*90).astype(int);y=(p[:,1]/2).astype(int);y-=y.min()
    k=y*200+a;m=np.zeros(k.max()+1);np.maximum.at(m,k,r);s=r>m[k]-2.2;return p[s],n[s]
def warp_make(src,dst,sig=22):
    t=cKDTree(src);d=dst-src
    def f(p,k=160):
        D,i=t.query(p,k=k,workers=-1);w=np.exp(-((D**2-D[:,:1]**2)/(2*sig**2)))+1e-12;return p+(d[i]*w[...,None]).sum(1)/w.sum(1)[:,None]
    return f
class Rec:
    def __init__(s,n='moy'):
        z=np.load(f'os/recal_{n}.npz');s.M,s.o=z['M'],z['o'];s.f=warp_make(z['src'],z['dst'])
    def __call__(s,p):return s.f(p@s.M+s.o)
if __name__=='__main__':
    import sys
    n=sys.argv[1];v=V(n);L={int(k):np.array(p) for k,p in json.load(open(f'os/{n}.json')).items()}
    t=v[T];t=t[(ear[T]<20).all(1)];tp,tn=pts(t,1.4);tp,tn=outer(tp,tn,[0,0,20]);tree=cKDTree(tp)
    sp,sn=pts(np.load('os/peau_tete.npy'),1.2);sp,sn=outer(sp,sn,[-.5,0,95]);np.savez('os/externe.npz',p=sp,n=sn)
    mid=sp[(abs(sp[:,0]+.5)<2)&(sp[:,2]>120)];ys=np.arange(1410,1600.);pr=np.array([mid[abs(mid[:,1]-y)<1.2][:,2].max(initial=0) for y in ys])
    at=lambda a,b,f:(lambda q:np.array([-.5,ys[q],pr[q]]))((lambda j:j[f(pr[j])])(np.where((ys>=a)&(ys<=b))[0]))
    tip=at(1480,1510,np.argmax);sub=at(tip[1]-20,tip[1]-6,np.argmin);nas=at(tip[1]+25,tip[1]+60,np.argmin);pog=at(1430,1452,np.argmax)
    m0=v[(abs(v[:,0])<3)&(v[:,2]>90)];tpog=m0[(m0[:,1]>190)&(m0[:,1]<210)];tpog=tpog[tpog[:,2].argmax()];tpog[0]=0
    md=stl('FMA52748').reshape(-1,3);con=lambda s:(lambda q:q[q[:,1].argmax()])(md[(md[:,0]*s>0)&(md[:,2]<118)])
    # le conduit de l'oreille est juste derrière le condyle : repère du tragus
    A=np.array([tip,sub,nas,pog,con(-1)+[-12,-4,-6],con(1)+[12,-4,-6]]);B=np.array([L[1],L[2],L[168],tpog,[-70,277,31.],[70,277,31.]]);print(np.round(A,0).tolist(),np.round(B,0).tolist())
    w=np.array([1,2,2,2,1.5,1.5])[:,None];ca,cb=(A*w).sum(0)/w.sum(),(B*w).sum(0)/w.sum();U,D,W=np.linalg.svd(((A-ca)*w).T@(B-cb));M=U@W*D.sum()/((A-ca)**2*w).sum();o=cb-ca@M
    print('échelle repères',round(np.linalg.norm(M[0]),3),'résidus',np.linalg.norm(A@M+o-B,axis=1).round(1))
    zc=con(1)[2];f=(sp[:,1]>1432)&(sp[:,1]<1625)&(sp[:,2]>zc+4);h=np.random.default_rng(2).choice(np.where(f)[0],9000,replace=False);P,N=sp[h],sn[h]
    for it in range(40):
        q=P@M+o;m=N@np.linalg.inv(M).T;m/=np.linalg.norm(m,axis=1)[:,None];d,i=tree.query(q,workers=-1);k=((m*tn[i]).sum(1)>.6)&(d<np.quantile(d,.9));Y,nn=tp[i[k]],tn[i[k]]
        H=np.c_[P[k]-ca,np.ones(k.sum())];J=(H[:,:,None]*nn[:,None,:]).reshape(len(H),12);cur=np.concatenate([M,(ca@M+o)[None]])
        HL=np.c_[A-ca,np.ones(6)]*8;JL=np.kron(HL,np.eye(3));reg=np.eye(12)*np.repeat([60.,60,60,5],3)[:,None]
        x=np.linalg.lstsq(np.concatenate([J,JL,reg]),np.concatenate([(Y*nn).sum(1),(B*8).ravel(),reg@cur.ravel()]),rcond=None)[0].reshape(4,3);M=x[:3];o=x[3]-ca@M
    q=P@M+o;d,i=tree.query(q);print(n,'affine : médiane',np.median(d).round(2),'q90',np.quantile(d,.9).round(2),'échelles',np.linalg.norm(M,axis=1).round(3))
    src=q.copy();cur=q.copy()
    for sig in (40,28,20):
        m=N@np.linalg.inv(M).T;m/=np.linalg.norm(m,axis=1)[:,None];d,i=tree.query(cur,workers=-1);k=((m*tn[i]).sum(1)>.6)&(d<12);cur=warp_make(cur[k],tp[i[k]],sig)(cur)
    d,_=tree.query(cur);print('après ajustement : médiane',np.median(d).round(2),'q90',np.quantile(d,.9).round(2));np.savez(f'os/recal_{n}.npz',M=M,o=o,src=src,dst=cur)
