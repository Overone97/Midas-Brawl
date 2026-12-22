# Convertit un modèle GLB (une maille texturée, sortie d'IA image vers 3D) en
# fichier binaire compact chargé à la demande par le jeu (docs/models/ID.bin).
# Usage : python3 tools/glb2bin.py entree.glb assets/models/ID.bin [--rot DEG] [--cut Y] [--tex 1024]
import sys, json, struct, io, argparse
import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('out')
ap.add_argument('--rot', type=float, default=0, help='rotation autour de Y (degrés) pour que le perso regarde +z')
ap.add_argument('--cut', type=float, default=None, help='supprime les triangles sous ce Y (socle)')
ap.add_argument('--dropflat', action='store_true', help='retire les morceaux plats détachés (restes de socle)')
ap.add_argument('--tex', type=int, default=1024)
a = ap.parse_args()
d = open(a.src, 'rb').read()
cl, = struct.unpack('<I', d[12:16]); j = json.loads(d[20:20 + cl])
bo = 20 + cl; bl, = struct.unpack('<I', d[bo:bo + 4]); bin_ = d[bo + 8:bo + 8 + bl]
def acc(i):
    x = j['accessors'][i]; bv = j['bufferViews'][x['bufferView']]
    n = {'VEC3': 3, 'VEC2': 2, 'SCALAR': 1}[x['type']]
    dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[x['componentType']]
    off = bv.get('byteOffset', 0) + x.get('byteOffset', 0)
    return np.frombuffer(bin_[off:off + x['count'] * n * np.dtype(dt).itemsize], dtype=dt).reshape(-1, n)
p = j['meshes'][0]['primitives'][0]
P = acc(p['attributes']['POSITION']).astype(np.float64)
UV = acc(p['attributes']['TEXCOORD_0']).astype(np.float64)
idx = acc(p['indices']).astype(np.int64).reshape(-1, 3)
if a.rot:
    t = np.radians(a.rot); c, s = np.cos(t), np.sin(t)
    P = np.stack([P[:, 0] * c + P[:, 2] * s, P[:, 1], -P[:, 0] * s + P[:, 2] * c], 1)
if a.cut is not None:
    keep = P[idx].min(1)[:, 1] >= a.cut
    idx = idx[keep]
    used = np.unique(idx); remap = -np.ones(len(P), np.int64); remap[used] = np.arange(len(used))
    P, UV, idx = P[used], UV[used], remap[idx]
if a.dropflat:
    # Morceaux détachés presque plats (anneau de socle coupé, etc.) : on les retire.
    wk = np.round(P * 1e5).astype(np.int64)
    _, w = np.unique(wk, axis=0, return_inverse=True); w = w.ravel()
    par = np.arange(w.max() + 1)
    def f(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    for t3 in w[idx].tolist():
        for u, v in ((t3[0], t3[1]), (t3[1], t3[2])):
            ru, rv = f(u), f(v)
            if ru != rv: par[ru] = rv
    root = np.array([f(x) for x in range(len(par))])[w]
    H = P[:, 1].max() - P[:, 1].min()
    keepv = np.ones(len(P), bool)
    for r in np.unique(root):
        sel = root == r
        if sel.sum() < 0.1 * len(P) and np.ptp(P[sel, 1]) < 0.02 * H:
            keepv[sel] = False
    keep = keepv[idx].all(1)
    idx = idx[keep]
    used = np.unique(idx); remap = -np.ones(len(P), np.int64); remap[used] = np.arange(len(used))
    P, UV, idx = P[used], UV[used], remap[idx]
pk = np.round(P * 1e5).astype(np.int64)
_, pinv = np.unique(pk, axis=0, return_inverse=True); pinv = pinv.ravel()
A, B, C = P[idx[:, 0]], P[idx[:, 1]], P[idx[:, 2]]
fn = np.cross(B - A, C - A)
N = np.zeros((pinv.max() + 1, 3))
for k in range(3): np.add.at(N, pinv[idx[:, k]], fn)
N = N[pinv]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
mn, mx = P.min(0), P.max(0)
Q = np.round((P - mn) / (mx - mn) * 65535).astype('<u2')
TU = np.round(np.clip(UV, 0, 1) * 65535).astype('<u2')
NN = np.round(N * 127).astype('<i1')
wide = len(P) >= 65536
I = idx.astype('<u4' if wide else '<u2')
img = j['images'][0]; bv = j['bufferViews'][img['bufferView']]
im = Image.open(io.BytesIO(bin_[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])).convert('RGB')
if max(im.size) > a.tex: im = im.resize((a.tex, a.tex), Image.LANCZOS)
bio = io.BytesIO(); im.save(bio, 'JPEG', quality=82, optimize=True); jpg = bio.getvalue()
parts = [Q.tobytes(), TU.tobytes(), NN.tobytes(), I.tobytes(), jpg]
offs, body = [], b''
for x in parts:
    while len(body) % 4: body += b'\0'
    offs.append([len(body), len(x)]); body += x
head = json.dumps({'verts': len(P), 'tris': len(I), 'wide': wide, 'min': [round(v, 5) for v in mn.tolist()], 'max': [round(v, 5) for v in mx.tolist()], 'parts': offs}).encode()
head += b' ' * ((4 - (len(head) + 8) % 4) % 4)
open(a.out, 'wb').write(b'MDB1' + struct.pack('<I', len(head)) + head + body)
print(a.out, 'sommets', len(P), 'triangles', len(I), 'texture', len(jpg) // 1024, 'Ko', 'total', (len(body) + len(head)) // 1024, 'Ko', 'min', [round(v, 2) for v in mn], 'max', [round(v, 2) for v in mx])
