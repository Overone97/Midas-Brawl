# Convertit un modèle GLB (une seule maille texturée, sortie d'IA image vers 3D)
# en module JS compact : sommets soudés et quantifiés, normales lissées,
# texture en JPEG. Usage : python3 tools/glb2js.py entree.glb sortie.js NOM
import sys, json, struct, io, base64
import numpy as np

DEFAULT_RIG = '''  height: 1.6,
  // Squelette automatique, à régler à la main pour chaque modèle (coordonnées d\'origine)
  rig: { midX: 0, neck: [-0.04, 0.05], headPivot: [0, 0], armX: [0.25, 0.33], armTop: [-0.07, 0.02], shoulder: [0.29, -0.06], hip: [-0.44, -0.38], hipPivot: [0.11, -0.4] },
'''
from PIL import Image

src, out, name = sys.argv[1], sys.argv[2], sys.argv[3]
d = open(src, 'rb').read()
cl, = struct.unpack('<I', d[12:16]); j = json.loads(d[20:20 + cl])
bo = 20 + cl; bl, = struct.unpack('<I', d[bo:bo + 4]); bin_ = d[bo + 8:bo + 8 + bl]
def acc(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]
    n = {'VEC3': 3, 'VEC2': 2, 'SCALAR': 1}[a['type']]
    dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    return np.frombuffer(bin_[off:off + a['count'] * n * np.dtype(dt).itemsize], dtype=dt).reshape(-1, n)
p = j['meshes'][0]['primitives'][0]
P = acc(p['attributes']['POSITION']).astype(np.float64)
UV = acc(p['attributes']['TEXCOORD_0']).astype(np.float64)
idx = acc(p['indices']).astype(np.int64).reshape(-1, 3)
# Allègement facultatif (4e argument : nombre de triangles visé), UV conservées.
if len(sys.argv) > 4:
    import os, tempfile, pymeshlab
    target = int(sys.argv[4])
    tmp = tempfile.mkdtemp()
    with open(os.path.join(tmp, 'a.obj'), 'w') as fo:
        for v in P: fo.write('v %f %f %f\n' % tuple(v))
        for t in UV: fo.write('vt %f %f\n' % (t[0], 1 - t[1]))
        for f in idx + 1: fo.write('f %d/%d %d/%d %d/%d\n' % (f[0], f[0], f[1], f[1], f[2], f[2]))
    ms = pymeshlab.MeshSet(); ms.load_new_mesh(os.path.join(tmp, 'a.obj'))
    ms.meshing_decimation_quadric_edge_collapse_with_texture(targetfacenum=target, qualitythr=0.6, preserveboundary=True, optimalplacement=True, preservenormal=True)
    ms.save_current_mesh(os.path.join(tmp, 'b.obj'), save_wedge_texcoord=True)
    vs, vts, keys, faces = [], [], {}, []
    newP, newUV = [], []
    for line in open(os.path.join(tmp, 'b.obj')):
        w = line.split()
        if not w: continue
        if w[0] == 'v': vs.append([float(x) for x in w[1:4]])
        elif w[0] == 'vt': vts.append([float(w[1]), 1 - float(w[2])])
        elif w[0] == 'f':
            tri = []
            for c in w[1:4]:
                vi, ti = [int(x) - 1 for x in c.split('/')[:2]]
                if (vi, ti) not in keys:
                    keys[(vi, ti)] = len(newP); newP.append(vs[vi]); newUV.append(vts[ti])
                tri.append(keys[(vi, ti)])
            faces.append(tri)
    P, UV, idx = np.array(newP), np.array(newUV), np.array(faces, dtype=np.int64)
# Normales lisses : on soude par position (les coutures d'UV restent séparées)
pk = np.round(P * 1e5).astype(np.int64)
_, pinv = np.unique(pk, axis=0, return_inverse=True); pinv = pinv.ravel()
a, b, c = P[idx[:, 0]], P[idx[:, 1]], P[idx[:, 2]]
fn = np.cross(b - a, c - a)
N = np.zeros((pinv.max() + 1, 3))
for k in range(3): np.add.at(N, pinv[idx[:, k]], fn)
N = N[pinv]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
mn, mx = P.min(0), P.max(0)
Q = np.round((P - mn) / (mx - mn) * 65535).astype('<u2')
TU = np.round(np.clip(UV, 0, 1) * 65535).astype('<u2')
NN = np.round(N * 127).astype('<i1')
I = idx.astype('<u2' if len(P) < 65536 else '<u4')
img = j['images'][0]; bv = j['bufferViews'][img['bufferView']]
im = Image.open(io.BytesIO(bin_[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])).convert('RGB')
bio = io.BytesIO(); im.save(bio, 'JPEG', quality=80, optimize=True); jpg = bio.getvalue()
b64 = lambda x: base64.b64encode(x if isinstance(x, bytes) else x.tobytes()).decode()
import os, re
keep = ''
if os.path.exists(out):
    m0 = re.search(r'  height:.*?\n  rig: \{.*?\},\n', open(out).read(), re.S)
    keep = m0.group(0) if m0 else ''
open(out, 'w').write(f"""// {name} : modèle 3D converti par tools/glb2js.py. Ne pas éditer à la main.
export const {name} = {{
{keep or DEFAULT_RIG}  verts: {len(P)}, tris: {len(I)}, wide: {str(len(P) >= 65536).lower()},
  min: {[round(v, 5) for v in mn.tolist()]}, max: {[round(v, 5) for v in mx.tolist()]},
  pos: '{b64(Q)}',
  uv: '{b64(TU)}',
  nrm: '{b64(NN)}',
  idx: '{b64(I)}',
  tex: 'data:image/jpeg;base64,{b64(jpg)}',
}};
""")
print('sommets', len(P), 'triangles', len(I), 'texture', len(jpg), 'octets')
