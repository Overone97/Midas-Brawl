#!/usr/bin/env python3
# Pose un vrai squelette (épaules, coudes, poignets, hanches, genoux, buste)
# sur un modèle déjà converti, et décolle les bras fondus dans le corps.
# Usage : python3 tools/rig.py entree.bin sortie.bin tools/rigs/ID.json
# Les triangles du bras sont reconnus par leur couleur et leur position ; là
# où ils touchent le corps ailleurs qu'à l'épaule, on coupe et on rebouche.
import io, json, struct, sys
import numpy as np
from PIL import Image

src, out, spec = sys.argv[1], sys.argv[2], json.load(open(sys.argv[3]))
b = open(src, 'rb').read()
n = struct.unpack('<I', b[4:8])[0]
h = json.loads(b[8:8 + n]); base = 8 + n
part = lambda k: b[base + h['parts'][k][0]:base + sum(h['parts'][k])]
mn, mx = np.array(h['min']), np.array(h['max'])
P = mn + np.frombuffer(part(0), '<u2').reshape(-1, 3) / 65535 * (mx - mn)
UV = np.frombuffer(part(1), '<u2').reshape(-1, 2) / 65535
N = np.frombuffer(part(2), 'i1').reshape(len(P), -1)[:, :3] / 127
I = np.frombuffer(part(3), '<u4' if h['wide'] else '<u2').reshape(-1, 3).astype(np.int64)
jpg = part(4)
img = np.asarray(Image.open(io.BytesIO(jpg)).convert('RGB')).astype(float)
ss = lambda a, c, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (c - a), 0, 1))


def weld(p):
    _, f, w = np.unique(np.round(p * 2e4).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    return f, w.ravel()


_, W = weld(P)
T = W[I]
ok = (T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])
I, T = I[ok], T[ok]
cen = P[I].mean(1)
tc = UV[I].mean(1)
C = img[np.clip((tc[:, 1] * img.shape[0]).astype(int), 0, img.shape[0] - 1), np.clip((tc[:, 0] * img.shape[1]).astype(int), 0, img.shape[1] - 1)]

# Voisinage des triangles par arête.
edges = {}
for t, (x, y, z) in enumerate(T.tolist()):
    for u, v in ((x, y), (y, z), (z, x)):
        edges.setdefault((min(u, v), max(u, v)), []).append(t)
nb = [[] for _ in range(len(T))]
for l in edges.values():
    for x in l:
        for y in l:
            if x != y: nb[x].append(y)

A = spec['arm']
mid = spec['midX']
lab = np.full(len(T), -1)  # 0 corps, 1 bras gauche (x<0), 2 bras droit
red = (C[:, 0] > 90) & (C[:, 0] > 2.2 * C[:, 2])
body = (C[:, 2] > A.get('clothRatio', 1.2) * C[:, 0]) & (C[:, 2] > A.get('clothMin', 14))
side = np.where(cen[:, 0] > mid, 1, -1)
X = np.abs(cen[:, 0] - mid)
zone = (X > A['minX']) & (cen[:, 1] < A['top']) & (cen[:, 1] > A['bottom'])
lab[~zone] = 0
lab[zone & body] = 0
lab[zone & red] = np.where(side[zone & red] > 0, 2, 1)
# Les triangles sombres (contours, creux de pince) prennent l'étiquette du plus proche en surface.
import heapq
dist = np.where(lab >= 0, 0.0, np.inf)
q = [(0.0, int(t)) for t in np.where(lab >= 0)[0]]
heapq.heapify(q)
while q:
    d, t = heapq.heappop(q)
    if d > dist[t]: continue
    for u in nb[t]:
        nd = d + np.linalg.norm(cen[u] - cen[t])
        if nd < dist[u]: dist[u] = nd; lab[u] = lab[t]; heapq.heappush(q, (nd, u))
for _ in range(6):  # frontière lissée
    new = lab.copy()
    for t in np.where(zone)[0]:
        c = np.bincount([lab[u] for u in nb[t]] or [lab[t]], minlength=3)
        if c.max() >= 2: new[t] = c.argmax()
    lab = new
for s in (1, 2):  # un seul morceau par bras
    seen, best = set(), []
    for t0 in np.where(lab == s)[0]:
        if t0 in seen: continue
        st, comp = [t0], []
        seen.add(t0)
        while st:
            t = st.pop(); comp.append(t)
            for u in nb[t]:
                if lab[u] == s and u not in seen: seen.add(u); st.append(u)
        if len(comp) > len(best): lab[best] = 0; best = comp
        else: lab[comp] = 0

# Îlots de « corps » isolés au milieu d'un bras : ils appartiennent au bras.
seen = np.zeros(len(T), bool); isl = []
for t0 in np.where(lab == 0)[0]:
    if seen[t0]: continue
    st, comp = [t0], []; seen[t0] = True
    while st:
        t = st.pop(); comp.append(t)
        for u in nb[t]:
            if lab[u] == 0 and not seen[u]: seen[u] = True; st.append(u)
    isl.append(comp)
isl.sort(key=len)
for comp in isl[:-1]:
    around = [lab[u] for t in comp for u in nb[t] if lab[u] > 0]
    print('îlot', len(comp), cen[comp].mean(0).round(2), around[:1])
    if around: lab[comp] = np.bincount(around).argmax()

# Copie des sommets du bras, puis rebouchage des deux côtés de chaque coupure.
P, UV, N, I = [P], [UV], [N], I.copy()
cnt = len(P[0]); owner = [np.zeros(cnt, int)]
caps, joint = [], []
for s in (1, 2):
    tri = np.where(lab == s)[0]
    used, inv = np.unique(I[tri], return_inverse=True)
    loops = {}
    for t in tri:
        for k in range(3):
            i, j = I[t, k], I[t, (k + 1) % 3]
            u, v = W[i], W[j]
            other = [x for x in edges[(min(u, v), max(u, v))] if lab[x] != s]
            if other: loops.setdefault(u, []).append((v, i, j))
    I[tri] = cnt + inv.reshape(-1, 3)
    P.append(P[0][used]); UV.append(UV[0][used]); N.append(N[0][used]); owner.append(np.full(len(used), s)); cnt += len(used)
    left = dict(loops)
    while left:
        st = next(iter(left)); ring, c = [], st
        while left.get(c):
            v = left[c].pop(); ring.append(v); c = v[0]
            if not left[ring[-2][0] if len(ring) > 1 else st]: left.pop(ring[-2][0] if len(ring) > 1 else st)
            if c == st: break
        pts = np.array([P[0][r[1]] for r in ring])
        y = pts[:, 1].mean()
        print('bras', s, 'bord de', len(ring), 'points, centre', pts.mean(0).round(3), 'fermé' if c == st else 'OUVERT', '-> épaule' if y > A['jointY'] else '-> coupé')
        if y > A['jointY']: joint += [(s, p) for p in pts]; continue
        caps.append((s, ring, pts))
tris = [I]
for s, ring, pts in caps:
    cc = pts.mean(0)
    nn = np.cross(pts, np.roll(pts, -1, 0)).sum(0); nn /= np.linalg.norm(nn) + 1e-9
    for own, sg in ((s, -1), (0, 1)):
        # Couleur : celle du bord, du bon côté (bras rouge, tissu bleu).
        col = []
        for u, i, j in [(r[0], r[1], r[2]) for r in ring]:
            ts = [x for x in edges[(min(W[i], W[j]), max(W[i], W[j]))] if (lab[x] == s) == (own == s)]
            col.append(tc[ts[0]] if ts else UV[0][i])
        col = np.array(col); samp = np.array([img[int(c[1] * (img.shape[0] - 1)), int(c[0] * (img.shape[1] - 1))] for c in col])
        pick = col[np.argsort(np.abs(samp - np.median(samp, 0)).sum(1))[0]]
        k = len(pts)
        P.append(np.vstack([pts, cc])); UV.append(np.tile(pick, (k + 1, 1))); N.append(np.tile(nn * sg, (k + 1, 1))); owner.append(np.full(k + 1, own))
        r = np.arange(k); f = np.stack([r, (r + 1) % k, np.full(k, k)], 1)
        tris.append(cnt + (f[:, ::-1] if sg < 0 else f)); cnt += k + 1
P, UV, N, owner, I = np.vstack(P), np.vstack(UV), np.vstack(N), np.concatenate(owner), np.vstack(tris)

# Squelette.
J = spec['joints']
names = ['root', 'chest', 'head', 'armL', 'elbowL', 'handL', 'armR', 'elbowR', 'handR', 'legL', 'kneeL', 'legR', 'kneeR']
parent = [-1, 0, 1, 1, 3, 4, 1, 6, 7, 0, 9, 0, 11]
mir = lambda p: [2 * mid - p[0], p[1], p[2]]
pos = [[mid, mn[1], 0], J['chest'], J['head']]
for sd in 'LR':
    pos += [J[k + sd] if k + sd in J else (J[k] if sd == 'R' else mir(J[k])) for k in ('shoulder', 'elbow', 'wrist')]
for sd in 'LR':
    pos += [J[k] if sd == 'R' else mir(J[k]) for k in ('hip', 'knee')]
pos = np.array(pos, float)
B = {k: i for i, k in enumerate(names)}
w = np.zeros((len(P), len(names)))
y, sx = P[:, 1], P[:, 0] - mid
S = spec['blend']
bd = owner == 0
head = ss(*S['head'], y); chest = ss(*S['chest'], y) * (1 - head); low = 1 - head - chest
leg = low * (1 - ss(*S['hip'], y)); knee = leg * (1 - ss(*S['knee'], y))
r = ss(-S['legX'], S['legX'], sx)
w[bd, B['head']] = head[bd]; w[bd, B['chest']] = chest[bd]; w[bd, 0] = (low - leg)[bd]
for sd, k in (('L', 1 - r), ('R', r)):
    w[bd, B['leg' + sd]] = ((leg - knee) * k)[bd]; w[bd, B['knee' + sd]] = (knee * k)[bd]
# Manche : suit le bras de plus en plus vers son ouverture, sans pli dur.
fW, V = weld(P)
m = V.max() + 1
sl = np.zeros(m)
fix = np.zeros(m, bool)
vx, vy = np.abs(P[fW, 0] - mid), P[fW, 1]
sl = ss(*S['sleeveX'], vx) * ss(*S['sleeveY'], vy) * (vy < S['sleeveTop'])
# Seul le bord d'épaule est tenu par le bras ; ailleurs le corps ne le suit pas.
key = lambda p: tuple(np.round(p * 2e4).astype(np.int64).tolist())
jk = {key(p) for _, p in joint}
bv = np.unique(V[bd])
jv = np.array([v for v in bv if key(P[fW[v]]) in jk])
fix[jv] = True; sl[jv] = 1
TT = V[I[(owner[I] == 0).all(1)]]
ee = np.unique(np.sort(np.concatenate([TT[:, [0, 1]], TT[:, [1, 2]], TT[:, [2, 0]]]), 1), axis=0)
free = ~fix
keep0 = (vx < S['sleeveX'][0]) | (vy < S['sleeveY'][0])
for _ in range(14):
    a = np.zeros(m); c = np.zeros(m)
    np.add.at(a, ee[:, 0], sl[ee[:, 1]]); np.add.at(a, ee[:, 1], sl[ee[:, 0]]); np.add.at(c, ee[:, 0], 1); np.add.at(c, ee[:, 1], 1)
    ns = a / np.maximum(c, 1); sl = np.where(free & ~keep0, ns, sl); sl[keep0 & free] = 0
kb = np.where(bd, sl[V], 0)
for sd, k in (('L', sx < 0), ('R', sx >= 0)):
    a = kb * k
    w *= (1 - a)[:, None]; w[:, B['arm' + sd]] += a
for s, sd in ((1, 'L'), (2, 'R')):
    o = owner == s
    sh, el, wr = pos[B['arm' + sd]], pos[B['elbow' + sd]], pos[B['hand' + sd]]
    d = wr - sh; L = np.linalg.norm(d); t = (P - sh) @ d / L
    te = (el - sh) @ d / L
    fore = ss(te - S['elbow'], te + S['elbow'], t)
    hand = np.maximum(ss(L - S['wrist'], L + S['wrist'], t), ss(0, 2 * S['wrist'], wr[1] - S['handDrop'] - y))
    fore = np.maximum(fore, hand)
    w[o] = 0
    w[o, B['arm' + sd]] = (1 - fore)[o]; w[o, B['elbow' + sd]] = (fore - hand)[o]; w[o, B['hand' + sd]] = hand[o]
order = np.argsort(-w, 1)[:, :4]
ww = np.take_along_axis(w, order, 1); ww /= ww.sum(1, keepdims=True)
wq = np.round(ww * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)

wide = len(P) > 65535
nn = np.zeros((len(P), 4), 'i1'); nn[:, :3] = np.round(N * 127)
raw = [np.round((P - mn) / (mx - mn) * 65535).clip(0, 65535).astype('<u2').tobytes(), np.round(UV * 65535).astype('<u2').tobytes(),
       nn[:, :len(part(2)) // h['verts']].tobytes(), I.astype('<u4' if wide else '<u2').tobytes(), jpg, order.astype('u1').tobytes(), wq.astype('u1').tobytes()]
off, offs, blob = 0, [], b''
for x in raw:
    offs.append([off, len(x)]); x += b'\0' * (-len(x) % 4); blob += x; off += len(x)
bones = [[names[i], parent[i], *np.round(pos[i], 4).tolist()] for i in range(len(names))]
head = json.dumps({'verts': len(P), 'tris': len(I), 'wide': wide, 'min': h['min'], 'max': h['max'], 'bones': bones, 'parts': offs}).encode()
head += b' ' * (-len(head) % 4)
open(out, 'wb').write(b'MDB1' + struct.pack('<I', len(head)) + head + blob)
print(out, len(P), 'sommets', len(I), 'triangles', len(caps), 'coupures', (len(blob) + len(head)) // 1024, 'Ko')
