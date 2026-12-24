from rec2 import *
import re
R=Rec('moy')
def wt(t):  # transporte les sommets uniques, par paquets
    v,i=np.unique(t.reshape(-1,3),axis=0,return_inverse=True);o=np.concatenate([R(v[k:k+20000]) for k in range(0,len(v),20000)]);return o[i.ravel()].reshape(-1,3,3)
B={k:wt(grp(k)) for k in ['crane','mandibule','masseter','scm']};B['temporal']=wt(grp('temporal')[::4]);B['pommette']=wt(np.concatenate([stl(f) for f in ['FMA52892','FMA52893','FMA52738','FMA52739']]))
sk=np.load('os/peau_tete.npy');B['peau']=wt(sk);np.savez_compressed('os/cale.npz',**B)
