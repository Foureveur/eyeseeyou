#!/usr/bin/env python3
"""Grain de peau sans raccord : assets/skin.webp (V8) → v9/assets/skin.webp.
La photo répétée en miroir dessinait des bandes. On retire ses variations larges, puis on fond ses bords l'un dans l'autre.
Usage : python3 v9/tools/skin.py   (Pillow + numpy)"""
from pathlib import Path
from PIL import Image
import numpy as np
root=Path(__file__).resolve().parents[2]
N=1254;M=1024;F=N-M  # F : largeur du fondu
a=np.asarray(Image.open(root/'assets/skin.webp').convert('RGB')).astype(np.float64)/255
lin=np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4);mean=lin.mean((0,1))
l=np.log(lin+1e-3)
def low(x,s):
    p=int(4*s);y=np.pad(x,((p,p),(p,p),(0,0)),'reflect');f=[np.exp(-2*(np.pi*s*np.fft.fftfreq(n))**2) for n in y.shape[:2]]
    return np.fft.ifft2(np.fft.fft2(y,axes=(0,1))*f[0][:,None,None]*f[1][None,:,None],axes=(0,1)).real[p:-p,p:-p]
h=l-low(l,70)                      # ne garde que ce qui fait moins de 5 mm environ
v=low(h*h,120);h*=np.sqrt(v.mean((0,1))/v) # même force partout
t=np.linspace(0,np.pi/2,F);up,dn=np.sin(t),np.cos(t)  # fondu à variance constante
def wrap(x):
    o=x[:M].copy();o[:F]=x[:F]*up[:,None,None]+x[M:M+F]*dn[:,None,None];return o
h=wrap(h);h=wrap(h.transpose(1,0,2)).transpose(1,0,2)
o=np.exp(h);o*=mean/o.mean((0,1));o=o.clip(0,1)
s=np.where(o<=.0031308,o*12.92,1.055*o**(1/2.4)-.055)
Image.fromarray((s*255+.5).astype(np.uint8)).save(root/'v9/assets/skin.webp',quality=90,method=6)
print('moyenne linéaire',mean.round(3),'écart de bord',np.abs(s[0]-s[-1]).mean().round(4),'écart voisin',np.abs(s[500]-s[501]).mean().round(4))
