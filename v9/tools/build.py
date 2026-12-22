"""Exporte GNM Head v4 (Google, Apache 2.0) vers les fichiers compacts de la V9.

  pip install numpy scipy pillow trimesh embreex
  python3 tools/build.py /chemin/gnm_openxr_head.npz /chemin/gnm/gnm/prediction/data/fitter/vertex_groups

Écrit assets/head.bin (géométrie, 63 expressions, masques), assets/identity.bin
(morphologies, chargé après la première image), relief.webp et pores.webp.
"""
import json, struct, sys, os
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import gaussian_filter
from scipy import sparse
import trimesh

SRC, LIDS = sys.argv[1:3]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
z = np.load(SRC)
rng = np.random.default_rng(431)
names = list(z['vertex_group_names']); G = z['vertex_groups']
grp = lambda k: G[names.index(k)]
V0 = z['template_vertex_positions'].astype(np.float64); Q0 = z['quads']; T0 = z['quad_uvs']
J = z['template_joint_positions']
keep = grp('eyes') < .5                       # les globes sont analytiques
remap = -np.ones(len(V0), int); remap[keep] = np.arange(keep.sum())
fk = keep[Q0].all(1)
V, Q, T = V0[keep], remap[Q0[fk]], T0[fk]
g = lambda k: grp(k)[keep]
N = len(V)
part = np.zeros(N, int)                       # 0 peau, 1 dents, 2 gencives, 3 langue
part[g('teeth') > .5] = 1; part[g('gums') > .5] = 2; part[g('tongue') > .5] = 3
fpart = part[Q].max(1)
order = np.argsort(fpart > 0, kind='stable'); Q, T, fpart = Q[order], T[order], fpart[order]
print('sommets', N, 'quads', len(Q), 'peau', (fpart == 0).sum())

# --- lissage sur le graphe du maillage
e = np.concatenate([Q[:, [i, (i+1) % 4]] for i in range(4)])
A = sparse.coo_matrix((np.ones(len(e)*2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (N, N)).tocsr()
A.data[:] = 1; A = sparse.diags(1/np.maximum(A.sum(1).A1 if hasattr(A.sum(1), 'A1') else np.asarray(A.sum(1)).ravel(), 1)) @ A
def smooth(m, n):
    for _ in range(n): m = .5*m + .5*(A @ m)
    return m

# --- occlusion ambiante et épaisseur par lancer de rayons
tri = z['triangles']
full = trimesh.Trimesh(V0, tri, process=False)
nrm = np.array(full.vertex_normals)[keep]
skin = trimesh.Trimesh(V0, tri, process=False)
from trimesh.ray.ray_pyembree import RayMeshIntersector
ray = RayMeshIntersector(skin)
K = 192
u = (np.arange(K)+.5)/K; ph = np.arange(K)*np.pi*(3-np.sqrt(5))
d = np.c_[np.sqrt(u)*np.cos(ph), np.sqrt(u)*np.sin(ph), np.sqrt(1-u)]
t = np.cross(nrm, np.where(np.abs(nrm[:, :1]) < .8, [[1., 0, 0]], [[0, 1., 0]])); t /= np.linalg.norm(t, axis=1)[:, None]
b = np.cross(nrm, t)
hit = np.zeros(N)
for k in range(K):
    dr = t*d[k, 0]+b*d[k, 1]+nrm*d[k, 2]
    hit += ray.intersects_any(V+nrm*2e-4, dr)
ao = 1-hit/K
thick = np.zeros(N)
for k in range(0, K, 12):
    dr = -(t*d[k, 0]*.6+b*d[k, 1]*.6+nrm*d[k, 2]); dr /= np.linalg.norm(dr, axis=1)[:, None]
    o = V-nrm*3e-4
    loc, ir, _ = ray.intersects_location(o, dr, multiple_hits=False)
    L = np.full(N, .05); L[ir] = np.linalg.norm(loc-o[ir], axis=1); thick += np.minimum(L, .05)/16
ao = smooth(ao, 1); thick = smooth(np.clip(thick/.025, 0, 1), 2)

# --- masques par sommet
x, y, zz = V.T*1000
ax = np.abs(x)
def blob(cx, cy, rx, ry): return np.exp(-(((ax-cx)/rx)**2+((y-cy)/ry)**2)) * (zz > 40)
lips = np.maximum(g('upper_lip'), g('lower_lip'))
lips = smooth(lips, 1)
sock = np.maximum(g('eye_sockets'), g('mouth_sock'))
lid = lambda k: np.load(f'{LIDS}/eyelid_{k}.npz')[f'eyelid_{k}'][keep]
wet = np.clip(np.maximum.reduce([sock, (lid('shrinkwrap') > .5)*1., (lid('thickness') > .5)*.85]), 0, 1)
ears = smooth(g('ears'), 2)
nose = smooth(g('nose_region'), 3)
orb = smooth(np.maximum(g('left_orbital_region'), g('right_orbital_region')), 5)
red = np.clip(.62*blob(41, 262, 17, 16)+.6*blob(0, 262, 13, 9)+.45*blob(13, 262, 7, 8)+.55*ears+.3*blob(0, 192, 18, 10)+.35*blob(25, 293, 20, 6), 0, 1)
oil = np.clip(.75*nose+.7*blob(0, 338, 32, 20)+.35*blob(0, 195, 16, 10)+.25*blob(38, 275, 14, 10), 0, 1)
pores = np.clip(.9*blob(0, 268, 20, 16)+.85*blob(27, 262, 14, 18)+.45*blob(0, 335, 40, 18)+.4*blob(0, 195, 18, 12)+.14, 0, 1)*(1-.85*orb)*(1-lips)
# implantation des cheveux
zk = [-120, -75, -40, -20, -2, 12, 30, 42, 52, 62, 78, 95, 130]
hk = [232, 234, 243, 256, 288, 304, 303, 288, 302, 334, 349, 357, 359]
line = np.interp(zz, zk, hk)+1.3*np.sin(x*.31+1)+.9*np.sin(x*.83+zz*.2)+9*np.exp(-((ax-41)/13)**2)*(zz > 48)-2*np.exp(-(x/12)**2)*(zz > 80)
hair = np.clip((y-line+6)/15, 0, 1)*(1-np.clip(ears*1.6, 0, 1))*(part == 0)
beard = np.clip(np.maximum.reduce([blob(0, 200, 34, 26), .95*blob(0, 245, 26, 8), .9*blob(46, 212, 22, 26), .7*blob(62, 238, 12, 26)])*1.5-.25, 0, 1)
beard = smooth(beard, 2)*(1-lips)*(y > 178)*(1-.9*nose)
# cavité nasale : la région « nez » de GNM s'arrête avant le fond, on la borne donc par la géométrie
cave = np.clip((.50-ao)/.13, 0, 1)*((ax > 2.5) & (ax < 14) & (y > 256) & (y < 275) & (zz > 122) & (zz < 147))
nostril = np.maximum(cave, smooth(cave, 1))
print('narines', int((nostril > .5).sum()), 'sommets')
M = np.c_[ao, thick, red, lips, smooth(wet, 0), oil, pores, hair, beard, orb, ears, nostril]
M[part > 0, 4] = 1

# --- anneau de contact paupière-globe, ordonné d'un canthus à l'autre
rings = {}
ringmask = lid('shrinkwrap') > .5
for side, sx in (('L', 1), ('R', -1)):
    idx = np.where(ringmask & (np.sign(V[:, 0]) == sx))[0]
    c = J[2 if sx > 0 else 3]
    p = V[idx]-c
    adj = {i: [] for i in idx}
    for a0, b0 in e:
        if a0 in adj and b0 in adj and b0 not in adj[a0]: adj[a0].append(b0); adj[b0].append(a0)
    ring = [int(idx[np.argmin(p[:, 0]*sx)])]; prev = None
    while True:
        nxt = [n for n in adj[ring[-1]] if n != prev and (n not in ring or n == ring[0])]
        nxt = [n for n in nxt if n not in ring]
        if not nxt: break
        prev = ring[-1]; ring.append(int(nxt[0]))
    print('anneau', side, len(ring), '/', len(idx)); rings[side] = ring

# --- écriture
class Pack:
    def __init__(s): s.meta, s.data = {}, b''
    def add(s, name, a, **k):
        s.data += b'\0'*(-len(s.data) % 4)
        s.meta[name] = dict(t=a.dtype.str[1:], o=len(s.data), n=int(a.size), **k); s.data += a.tobytes()
    def save(s, path, **info):
        h = json.dumps(dict(info, arrays=s.meta), separators=(',', ':')).encode(); h += b' '*(-(len(h)+4) % 4)
        open(path, 'wb').write(struct.pack('<I', len(h))+h+s.data); print(path, round((len(h)+len(s.data))/1e6, 2), 'Mo')

H = Pack()
H.add('position', V.astype('<f4')); H.add('quads', Q.astype('<u2'))
uv, inv = np.unique(np.round(T.reshape(-1, 2)*65535).astype('<u2'), axis=0, return_inverse=True)
H.add('uv', uv.astype('<u2')); H.add('uvIndex', inv.reshape(-1).astype('<u2'))
H.add('masks', np.round(np.clip(M, 0, 1)*255).astype('u1')); H.add('part', part.astype('u1'))
w = z['skinning_weights'][:, keep]; H.add('headWeight', np.round(np.clip(w[1:].sum(0), 0, 1)*255).astype('u1'))
fine = (np.maximum.reduce([g('left_orbital_region'), g('right_orbital_region'), g('eye_sockets'), g('upper_lip'), g('lower_lip')]) > .5)[Q].any(1) & (fpart == 0)
H.add('refine', fine.astype('u1'))
E, shapes = z['expression_basis'][:, keep], []
ii, dd = [], []; off = 0
for name, d_ in zip(z['expression_names'], E):
    if str(name).startswith('tongue'): continue
    m = np.linalg.norm(d_, axis=1); i = np.where(m > 2.5e-5)[0]; s = float(np.abs(d_).max())
    shapes.append(dict(name=str(name), o=off, n=len(i), s=s/32767)); off += len(i)
    ii.append(i); dd.append(np.round(d_[i]/s*32767))
H.add('shapeIndex', np.concatenate(ii).astype('<u2')); H.add('shapeDelta', np.concatenate(dd).astype('<i2'))
H.save(f'{OUT}/head.bin', shapes=shapes, joints=J.tolist(), rings=rings, faces=[int((fpart == 0).sum()), len(Q)],
       eye=dict(sclera=.0146, cornea=.00958, offset=.0063, source='GNM Head v4'))

I = z['vertex_identity_basis']; nm = [str(s) for s in z['identity_names']]
sel = [i for i, s in enumerate(nm) if s.startswith('head') and i < 48] + [i for i, s in enumerate(nm) if s.startswith('eyes')][:2]
P = Pack(); comps = []
eyeL = (grp('left_eye') > .5) & (grp('scleras') < .5) & (grp('eye_exteriors') > .5)
pe = V0[eyeL]-J[2]; ne = pe/np.linalg.norm(pe, axis=1)[:, None]
for c, i in enumerate(sel):
    b_ = I[i][keep]; s = float(np.abs(b_).max()); hi = c < 14
    if s > 1e-7: P.add(f'c{c}', np.round(b_/s*(32767 if hi else 127)).astype('<i2' if hi else 'i1'))
    comps.append(dict(name=nm[i], s=s/(32767 if hi else 127), mesh=s > 1e-7, joints=z['joint_identity_basis'][i].tolist(),
                      radius=float(((I[i][eyeL]-z['joint_identity_basis'][i][2])*ne).sum(1).mean())))
P.save(f'{OUT}/identity.bin', comps=comps)

# --- relief : R rides dynamiques, G plis permanents, B pigmentation (espace UV, 2048)
S = 2048
sk = (fpart == 0) & (T[:, :, 0].min(1) > 0) & ~((T[:, :, 0].min(1) > .865) & (T[:, :, 1].min(1) > .905))
uvp = T[sk].reshape(-1, 2); pos = V[Q[sk].reshape(-1)]*1000
gx, gy = np.meshgrid((np.arange(S)+.5)/S, (np.arange(S)+.5)/S)
pm = LinearNDInterpolator(uvp, pos, fill_value=-999)(gx, gy)
X, Y, Z = pm[..., 0], pm[..., 1], pm[..., 2]; AX = np.abs(X)
front = Z > 45
def curve(pts, width, depth, mirror=True, n=70):
    """Sillon : distance à une polyligne dans le plan frontal, extrémités effilées."""
    pts = np.array(pts, float); s = np.linspace(0, 1, n); k = np.linspace(0, 1, len(pts))
    from scipy.interpolate import make_interp_spline
    c = make_interp_spline(k, pts, k=min(3, len(pts)-1))(s)
    box = front & (AX > c[:, 0].min()-6) & (AX < c[:, 0].max()+6) if mirror else front & (X > c[:, 0].min()-6) & (X < c[:, 0].max()+6)
    box &= (Y > c[:, 1].min()-6) & (Y < c[:, 1].max()+6)
    r = np.zeros((S, S)); q = np.c_[(AX if mirror else X)[box], Y[box]]
    if not len(q): return r
    dist, i = cKDTree(c).query(q)
    fade = np.sin(np.pi*np.clip(s[i]*.96+.02, 0, 1))**.6
    r[box] = depth*fade*np.exp(-(dist/width)**2)
    return r
dyn = np.zeros((S, S)); sta = np.zeros((S, S))
for i in range(6):
    yy = 331.5+i*4.7; w_ = 37-abs(i-2)*3.5
    xs = np.linspace(-w_, w_, 11); ys = yy+1.5*np.cos(xs/w_*np.pi*1.7)+rng.normal(0, .35, 11)
    for a_, b_ in ((0, 6), (5, 11)) if i % 2 else ((0, 11),): dyn = np.maximum(dyn, curve(np.c_[xs, ys][a_:b_], .75, .95-.07*i, False))
for sx in (-1, 1):
    dyn = np.maximum(dyn, curve([(sx*5.5, 309), (sx*6.6, 316), (sx*8.4+.6, 326)], .9, 1, False))
    dyn = np.maximum(dyn, curve([(sx*3.2-.3, 311), (sx*2.9, 318), (sx*3.6, 324)], .6, .5, False))
    for k in range(3): dyn = np.maximum(dyn, curve([(sx*2, 303-k*3), (sx*6, 300-k*3.2), (sx*10, 294-k*3.4)], .6, .6-.1*k, False))
    for k in range(6):
        a_ = np.radians(30-k*13+rng.normal(0, 3)); L_ = rng.uniform(9, 16); x0, y0 = 46+rng.uniform(0, 1.5), 301-k*.9
        dyn = np.maximum(dyn, curve([(sx*(x0+L_*s_*np.cos(a_)), y0+L_*s_*np.sin(a_)-2.2*s_*s_) for s_ in (0, .33, .66, 1)], .5, .85-.07*k, False))
    dyn = np.maximum(dyn, .8*curve([(sx*19, 262), (sx*25, 251), (sx*30.5, 240), (sx*33, 231)], 1.5, 1, False))
    for k, (w_, d_) in enumerate(((.55, .55), (.5, .42), (.7, .34), (1.1, .25))):
        sta = np.maximum(sta, curve([(sx*(17+k), 297.5-k*1.6), (sx*24, 293.8-k*2), (sx*32, 292.6-k*2.1), (sx*41, 295-k*1.7)], w_, d_, False))
    for k in range(14):                       # crêpe palpébral
        x0 = rng.uniform(19, 40); yy = rng.uniform(307.5, 314)
        sta = np.maximum(sta, curve([(sx*(x0+t_), yy+.25*np.sin(t_)) for t_ in (0, 2, 4, 6)], .22, rng.uniform(.15, .35), False))
for k in range(74):                           # stries verticales des lèvres
    x0 = rng.uniform(-23, 23); f_ = x0*.05
    a_, b_ = (240.5, 233) if k % 2 else (231.5, 223)
    sta = np.maximum(sta, curve([(x0, a_), (x0+f_*.4+rng.normal(0, .3), (a_+b_)/2), (x0+f_, b_)], .3, rng.uniform(.3, .75), False))
print('rides ok')
def noise(sig):
    n = gaussian_filter(rng.standard_normal((S, S)), sig, mode='wrap'); return n/n.std()
pig = .5+.045*noise(50)+.05*noise(16)+.035*noise(5)
ok = X > -900
def spots(n, r0, r1, amp, dens):
    global pig
    ys, xs = np.where(ok[::4, ::4] & (rng.random((S//4, S//4)) < dens(X, Y, AX, Z)[::4, ::4])); c = rng.permutation(len(ys))[:n]
    for a_, b_ in zip(ys[c]*4, xs[c]*4):
        r = rng.uniform(r0, r1); R = int(r*4)+2; sl = np.s_[max(0, a_-R):a_+R, max(0, b_-R):b_+R]
        yy, xx = np.mgrid[sl]; e_ = rng.uniform(.8, 1.25)
        pig[sl] -= amp*rng.uniform(.4, 1)*np.exp(-(((yy-a_)*e_)**2+((xx-b_)/e_)**2)/r**2)
fr = lambda X, Y, AX, Z: np.exp(-((AX-24)/22)**2-((Y-275)/17)**2)*(Z > 60)
spots(420, 1.0, 2.6, .13, fr); spots(260, 1, 3, .1, lambda X, Y, AX, Z: .5+0*X); spots(16, 2.5, 4.2, .42, lambda X, Y, AX, Z: .5*(Y > 170))
out = np.stack([dyn, sta, np.clip(pig, 0, 1)], -1)
Image.fromarray((np.clip(gaussian_filter(out, (.7, .7, 0)), 0, 1)*255+.5).astype('u1')).save(f'{OUT}/relief.webp', quality=88, method=6)

# --- pores : tuile raccordable de 24 mm, R relief, G cavités, B marbrure
S = 1024
def cells(n, stretch, seed):
    r = np.random.default_rng(seed); side = int(np.sqrt(n)); gx, gy = np.meshgrid(np.arange(side), np.arange(side))
    p = np.c_[gx.ravel(), gy.ravel()]+r.uniform(-.48, .48, (side*side, 2))+.5; p = p/side*S % S
    yy, xx = np.mgrid[:S, :S]
    wx = xx+7*np.sin(yy*2*np.pi*3/S)+4*np.sin((xx+yy)*2*np.pi*5/S); wy = yy+7*np.sin(xx*2*np.pi*2/S)
    f, _ = cKDTree(p, boxsize=S).query(np.c_[wx.ravel() % S, wy.ravel() % S], k=2)
    return (f[:, 1]-f[:, 0]).reshape(S, S)/(S/side), p
big, p1 = cells(1600, 1, 1); sml, _ = cells(8100, 1, 2)
h = .60*np.tanh(big*4.2)+.40*np.tanh(sml*4)
rp = np.random.default_rng(5); pit = np.zeros((S, S)); n = 0
side = 24; gx, gy = np.meshgrid(np.arange(side), np.arange(side)); pp = (np.c_[gx.ravel(), gy.ravel()]+rp.uniform(0, 1, (side*side, 2)))/side*S
f, i = cKDTree(pp % S, boxsize=S).query(np.c_[np.tile(np.arange(S), S), np.repeat(np.arange(S), S)])
rad = rp.uniform(2.6, 5.6, side*side); pit = np.exp(-(f/rad[i])**2).reshape(S, S)*rp.uniform(.35, 1, side*side)[i].reshape(S, S)
mot = sum(gaussian_filter(np.random.default_rng(9+k).standard_normal((S, S)), s_, mode='wrap')*s_*a_ for k, (s_, a_) in enumerate(((3, 1), (12, 1.4), (40, 1.5))))
tile = np.stack([gaussian_filter(h, .8, mode='wrap')*.95, pit, np.clip(.5+.17*mot/mot.std(), 0, 1)], -1)
Image.fromarray((np.clip(tile, 0, 1)*255+.5).astype('u1')).save(f'{OUT}/pores.webp', quality=90, method=6)
