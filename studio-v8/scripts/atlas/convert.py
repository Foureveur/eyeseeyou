import json,numpy as np
x={}
with open('pieces.bin','rb') as f:
 for k,n,t in json.load(open('pieces.json')):
  x[k+'_v']=np.fromfile(f,'<f4',3*n).reshape(-1,3)
  x[k+'_f']=np.fromfile(f,'<u4',3*t).reshape(-1,3)
np.savez('final.npz',**x)
