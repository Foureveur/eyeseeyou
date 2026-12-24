import numpy as np
from PIL import Image
def stl(f):
    b=open(f'os/{f}.stl','rb').read();n=int.from_bytes(b[80:84],'little')
    d=np.frombuffer(b,dtype=np.dtype([('n','<f4',3),('v','<f4',(3,3)),('a','<u2')]),offset=84,count=n)
    v=d['v'].astype(float);o=np.empty_like(v);o[...,0]=v[...,0];o[...,1]=v[...,2];o[...,2]=-v[...,1] # x, y haut, z avant
    return o
G=dict(crane=['FMA52735','FMA52788','FMA52789','FMA52734','FMA52736','FMA52738','FMA52739','FMA53647','FMA53648','FMA53649','FMA53650','FMA52892','FMA52893'],mandibule=['FMA52748'],masseter=['FMA49001','FMA49002','FMA49004','FMA49005'],temporal=['FMA49007','FMA49008'],scm=['FMA13408','FMA13409'],peau=['FMA7163'])
def grp(k):return np.concatenate([stl(f) for f in G[k]])
def pts(t,d=.35,rng=np.random.default_rng(1)):
    e1=t[:,1]-t[:,0];e2=t[:,2]-t[:,0];n=np.cross(e1,e2);A=np.linalg.norm(n,axis=1)/2;n=n/np.maximum(2*A,1e-9)[:,None]
    c=np.maximum(1,np.ceil(A/d**2*1.6)).astype(int);i=np.repeat(np.arange(len(t)),c);u=rng.random((len(i),2));f=u.sum(1)>1;u[f]=1-u[f]
    return t[i,0]+e1[i]*u[:,:1]+e2[i]*u[:,1:],n[i]
def rend(layers,yaw,c,s=2.4,W=720,H=760):
    a=np.radians(yaw);R=np.array([[np.cos(a),0,np.sin(a)],[0,1,0],[-np.sin(a),0,np.cos(a)]])
    im=np.zeros((H,W,3));im[:]=11
    for (p,n,col,al) in layers:
        q=(p-c)@R.T;m=n@R.T;x=(q[:,0]*s+W/2).astype(int);y=(H/2-q[:,1]*s).astype(int);k=(x>=0)&(x<W)&(y>=0)&(y<H);x,y,z,m=x[k],y[k],q[k,2],m[k]
        o=np.argsort(z);b=np.full((H,W),-1);b[y[o],x[o]]=o;v=b>=0;mm=m[b[v]];mm=mm*np.sign(mm[:,2:3]+1e-9)
        l=np.clip(mm@np.array([-.35,.5,.79]),0,1)*.8+.2;im[v]=im[v]*(1-al)+np.array(col)*l[:,None]*al
    return Image.fromarray(im.clip(0,255).astype('uint8'))
