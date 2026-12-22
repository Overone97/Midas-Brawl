#!/usr/bin/env python3
# Pose un vrai squelette (épaules, coudes, poignets, hanches, genoux, buste)
# sur un modèle déjà converti, et décolle les bras fondus dans le corps.
# Usage : python3 tools/rig.py entree.bin sortie.bin tools/rigs/ID.json
# Chaque bras est décrit par une ligne épaule-coude-poignet-main et une épaisseur.
# Un triangle en fait partie s'il est assez proche et tourné vers l'extérieur du
# bras. Là où le bras touche le corps ailleurs qu'à l'épaule, on coupe et on rebouche.
import io, json, struct, sys
import numpy as np
from PIL import Image

src, out, spec = sys.argv[1], sys.argv[2], json.load(open(sys.argv[3]))
b = open(src, 'rb').read()
hlen = struct.unpack('<I', b[4:8])[0]
h = json.loads(b[8:8 + hlen]); base = 8 + hlen
part = lambda k: b[base + h['parts'][k][0]:base + sum(h['parts'][k])]
mn, mx = np.array(h['min']), np.array(h['max'])
P = mn + np.frombuffer(part(0), '<u2').reshape(-1, 3) / 65535 * (mx - mn)
UV = np.frombuffer(part(1), '<u2').reshape(-1, 2) / 65535
N = np.frombuffer(part(2), 'i1').reshape(len(P), -1)[:, :3] / 127
I = np.frombuffer(part(3), '<u4' if h['wide'] else '<u2').reshape(-1, 3).astype(np.int64)
jpg = part(4)
img = np.asarray(Image.open(io.BytesIO(jpg)).convert('RGB')).astype(float)
ss = lambda a, c, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (c - a), 0, 1))


W = np.unique(np.round(P * 2e4).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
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

mid = spec['midX']
mir = lambda p: [2 * mid - p[0], p[1], p[2]]
FN = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
FN /= np.linalg.norm(FN, axis=1, keepdims=True) + 1e-12
FN *= np.sign((FN * N[I].mean(1)).sum(1, keepdims=True) + 1e-9)


def seg(p, a, c):  # projection sur un segment : t de 0 à 1, distance, vecteur vers l'extérieur
    d = c - a; t = np.clip(((p - a) @ d) / max(d @ d, 1e-12), 0, 1)
    v = p - (a + t[:, None] * d)
    return t, np.linalg.norm(v, axis=1), v


def chain(p, pts, r):  # point le plus proche sur la ligne épaule-coude-poignet-main
    pts = np.array(pts, float); L = np.linalg.norm(np.diff(pts, axis=0), axis=1); acc = np.r_[0, np.cumsum(L)]
    best = np.full(len(p), np.inf); arc = np.zeros(len(p)); q = np.full(len(p), np.inf); vec = np.zeros((len(p), 3))
    for k in range(len(pts) - 1):
        t, d, v = seg(p, pts[k], pts[k + 1])
        rr = d / (r[k] + (r[k + 1] - r[k]) * t); m = rr < q
        q[m] = rr[m]; arc[m] = (acc[k] + t * L[k])[m]; vec[m] = v[m]
    # Avant l'épaule : arc négatif.
    d0 = (pts[1] - pts[0]) / L[0]; neg = (p - pts[0]) @ d0
    arc = np.where((arc <= 1e-6), np.minimum(0, neg), arc)
    return q, arc, vec, acc


ARM = {}
for s, k in ((1, 'armL'), (2, 'armR')):
    a = spec.get(k)
    if a is None:
        o = spec['armR' if k == 'armL' else 'armL']
        a = {**o, 'pts': [mir(p) for p in o['pts']], 'props': [[mir(x), mir(y), r] for x, y, r in o.get('props', [])]}
    ARM[s] = a

lab = np.full(len(T), -1)  # 0 corps, 1 bras gauche (x<0), 2 bras droit
prop = np.zeros(len(T), int)
for s, a in ARM.items():
    q_, arc, v, _ = chain(cen, a['pts'], a['r'])
    out_ = (FN * v).sum(1) / (np.linalg.norm(v, axis=1) + 1e-9)
    start = a.get('start', 0)
    hit = (q_ < 1) & (arc > start)
    if 'color' in a:  # couleurs du bras et du corps, quand la forme ne suffit pas
        R, G, Bl = C.T
        env = {'r': R, 'g': G, 'b': Bl, 'x': cen[:, 0], 'y': cen[:, 1], 'z': cen[:, 2]}
        yes = eval(a['color'], {}, env); no = eval(a['body'], {}, env) if 'body' in a else ~yes
        sure, maybe = hit & yes & ~no, hit & ~yes & ~no
    else:
        sure, maybe = hit & (out_ > a.get('face', 0.1)), hit & (out_ <= a.get('face', 0.1))
    for x, y, r in a.get('props', []):
        t, d, v = seg(cen, np.array(x, float), np.array(y, float))
        m = d < r; sure |= m; prop[m] = s
    lab[sure] = s
    lab[maybe & (lab == -1)] = -2
lab[lab == -1] = 0
lab[lab == -2] = -1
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
lab[lab < 0] = 0
NB = np.full((len(T), 3), -1)
for t, l in enumerate(nb): NB[t, :min(3, len(l))] = l[:3]


def smooth(k):
    global lab
    for _ in range(k):
        cn = np.zeros((len(T), 3), int)
        for j in range(3):
            m = NB[:, j] >= 0
            np.add.at(cn, (np.where(m)[0], lab[NB[m, j]]), 1)
        lab = np.where((cn.max(1) >= 2), cn.argmax(1), lab)


def pieces(sel):
    seen = np.zeros(len(T), bool); res = []
    for t0 in np.where(sel)[0]:
        if seen[t0]: continue
        st, comp = [t0], []; seen[t0] = True
        while st:
            t = st.pop(); comp.append(t)
            for u in nb[t]:
                if sel[u] and not seen[u]: seen[u] = True; st.append(u)
        res.append(comp)
    return sorted(res, key=len)


smooth(6)
for s in (1, 2):  # éclats de bras perdus sur le corps
    pc = pieces(lab == s)
    for comp in pc[:-1]:
        touch = any(lab[u] == 0 for t in comp for u in nb[t])
        if touch and len(comp) < 0.12 * len(pc[-1]): lab[comp] = 0
for comp in pieces(lab == 0)[:-1]:  # îlots de corps au milieu d'un bras
    around = [lab[u] for t in comp for u in nb[t] if lab[u] > 0]
    if around and len(comp) < spec.get('island', 1200): lab[comp] = np.bincount(around).argmax()
smooth(2)

# Copie des sommets du bras, puis rebouchage des deux côtés de chaque coupure.
P, UV, N, I = [P], [UV], [N], I.copy()
cnt = len(P[0]); owner = [np.zeros(cnt, int)]
caps, joint, double = [], [], set()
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
    left, found = dict(loops), []
    while left:
        st = next(iter(left)); ring, c = [], st
        while left.get(c):
            v = left[c].pop(); ring.append(v); c = v[0]
            if not left[ring[-2][0] if len(ring) > 1 else st]: left.pop(ring[-2][0] if len(ring) > 1 else st)
            if c == st: break
        pts = np.array([P[0][r[1]] for r in ring])
        _, arc, _, acc = chain(pts.mean(0)[None], ARM[s]['pts'], ARM[s]['r'])
        d0 = np.linalg.norm(pts.mean(0) - ARM[s]['pts'][0])
        found.append((ring, pts, arc[0], d0, c == st))
    big = [f for f in found if len(f[0]) >= 10] or found
    near = min((f[3] for f in big), default=0)
    lim = max(near + 1e-6, ARM[s].get('jointLen', 0.35 * acc[1]) if found else 0)
    for ring, pts, arc, d0, closed in found:
        jt = d0 <= lim
        print('bras', s, 'bord de', len(ring), 'points, centre', pts.mean(0).round(3), 'fermé' if closed else 'OUVERT', 'à %.3f' % d0, '-> épaule' if jt else '-> coupé')
        hold = ARM[s].get('hold')  # bras collé au corps sur toute sa longueur : seul le haut reste attaché
        if jt and hold:
            keep = np.linalg.norm(pts - ARM[s]['pts'][0], axis=1) < hold
            joint += [(s, q) for q in pts[keep]]
            if (~keep).sum() > 2:
                k0 = int(np.argmax(keep)) if keep.any() else 0
                o_ = np.roll(np.arange(len(ring)), -k0); o_ = o_[~keep[o_]]
                caps.append((s, [ring[i] for i in o_], pts[o_], True)); double.add(s)
        elif jt: joint += [(s, q) for q in pts]
        else: caps.append((s, ring, pts, False))
tris = [I]
for s, ring, pts, half in caps:
    cc = pts.mean(0)
    nn = np.cross(pts, np.roll(pts, -1, 0)).sum(0); nn /= np.linalg.norm(nn) + 1e-9
    for own, sg in ((0, 1),) if half else ((s, -1), (0, 1)):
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
for s in double:  # bras ouvert derrière : on voit l'intérieur plutôt qu'un trou
    t_ = I[lab == s][:, ::-1]; u_, v_ = np.unique(t_, return_inverse=True)
    P.append(np.vstack(P)[u_]); N.append(-np.vstack(N)[u_]); UV.append(np.vstack(UV)[u_]); owner.append(np.full(len(u_), s))
    tris.append(cnt + v_.reshape(-1, 3)); cnt += len(u_)
for r_ in spec.get('rods', []):  # manche reconstruit là où il traversait le corps
    a, c, rad = np.array(r_['a'], float), np.array(r_['b'], float), r_['r']
    d = (c - a) / np.linalg.norm(c - a); e1 = np.cross(d, [0, 1, 0.1]); e1 /= np.linalg.norm(e1); e2 = np.cross(d, e1)
    th = np.arange(9) / 9 * 2 * np.pi; ring = np.cos(th)[:, None] * e1 + np.sin(th)[:, None] * e2
    near = np.argmin(np.linalg.norm(P[0] - np.array(r_['like'], float), axis=1))
    P.append(np.vstack([a + ring * rad, c + ring * rad])); N.append(np.vstack([ring, ring])); UV.append(np.tile(UV[0][near], (18, 1))); owner.append(np.full(18, r_['arm']))
    k = np.arange(9); j = (k + 1) % 9
    tris.append(cnt + np.vstack([np.stack([k, j, j + 9], 1), np.stack([k, j + 9, k + 9], 1)])); cnt += 18
P, UV, N, owner, I = np.vstack(P), np.vstack(UV), np.vstack(N), np.concatenate(owner), np.vstack(tris)

# Face restée de la couleur de ce qu'elle touchait (main, dessous de bras) : repeinte.
for q_ in spec.get('paint', []):
    cc = P[I].mean(1); uvc = UV[I].mean(1)
    R, G, Bl = img[np.clip((uvc[:, 1] * img.shape[0]).astype(int), 0, img.shape[0] - 1), np.clip((uvc[:, 0] * img.shape[1]).astype(int), 0, img.shape[1] - 1)].T
    ok_ = eval(q_['where'], {}, {'r': R, 'g': G, 'b': Bl, 'x': cc[:, 0], 'y': cc[:, 1], 'z': cc[:, 2]})
    if q_['arm']:
        a = ARM[q_['arm']]; _, arc, _, acc = chain(cc, a['pts'], a['r']); ok_ &= arc > acc[2] - q_.get('from', 0.0)
    sel = np.where((owner[I[:, 0]] == q_['arm']) & ok_)[0]
    near = np.argmin(np.linalg.norm(P - np.array(q_['like'], float), axis=1))
    old = I[sel].ravel(); k0 = len(P)
    P = np.vstack([P, P[old]]); N = np.vstack([N, N[old]]); UV = np.vstack([UV, np.tile(UV[near], (len(old), 1))]); owner = np.r_[owner, owner[old]]
    I[sel] = k0 + np.arange(len(old)).reshape(-1, 3)
    print('repeint', len(sel), 'triangles')

# Squelette.
J = spec['joints']
names = ['root', 'chest', 'head', 'armL', 'elbowL', 'handL', 'armR', 'elbowR', 'handR', 'legL', 'kneeL', 'legR', 'kneeR']
parent = [-1, 0, 1, 1, 3, 4, 1, 6, 7, 0, 9, 0, 11]
pos = [[mid, mn[1], 0], J['chest'], J['head']]
for s in (1, 2): pos += ARM[s]['pts'][:3]
for sd in 'LR':
    pos += [J[k + sd] if k + sd in J else (J[k] if sd == 'R' else mir(J[k])) for k in ('hip', 'knee')]
for e in spec.get('extras', []):
    names.append(e['name']); parent.append(names.index(e['parent'])); pos.append(e['pos'])
pos = np.array(pos, float)
B = {k: i for i, k in enumerate(names)}
S = spec['blend']

# Un point par sommet soudé ; au bord de l'épaule, bras et corps partagent le même.
key = np.round(P * 2e4).astype(np.int64)
jk = {tuple(np.round(p * 2e4).astype(np.int64).tolist()) for _, p in joint}
isj = np.array([tuple(k) in jk for k in key.tolist()])
_, f, V = np.unique(np.c_[key, np.where(isj, 0, owner)], axis=0, return_index=True, return_inverse=True)
V = V.ravel(); m = len(f); p = P[f]; own = owner[f]; jv = isj[f]
E = np.sort(np.concatenate([V[I][:, [0, 1]], V[I][:, [1, 2]], V[I][:, [2, 0]]]), 1)
E = np.unique(E[E[:, 0] != E[:, 1]], axis=0)
adj = [[] for _ in range(m)]
for (u, v), l in zip(E.tolist(), np.linalg.norm(p[E[:, 0]] - p[E[:, 1]], axis=1).tolist()): adj[u].append((v, l)); adj[v].append((u, l))
w = np.zeros((m, len(names)))
y, sx = p[:, 1], p[:, 0] - mid
head = ss(*S['head'], y); chest = ss(*S['chest'], y) * (1 - head); low = 1 - head - chest
leg = low * (1 - ss(*S['hip'], y))
w[:, B['head']] = head; w[:, B['chest']] = chest
for sd in 'LR':
    k = ss(-S['legX'], S['legX'], sx) if sd == 'R' else 1 - ss(-S['legX'], S['legX'], sx)
    if 'legR' in spec:  # manteau ou jupe : seule la jambe suit, pas le tissu autour
        c = spec['leg' + sd] if 'leg' + sd in spec else {**spec['legR'], 'pts': [mir(x) for x in spec['legR']['pts']]}
        k = k * (1 - ss(1, c.get('soft', 1.35), chain(p, c['pts'], c['r'])[0]))
    kn = 1 - ss(*S['knee'], y)
    w[:, B['leg' + sd]] = leg * k * (1 - kn); w[:, B['knee' + sd]] = leg * k * kn
w[:, 0] = np.maximum(0, 1 - w[:, 1:].sum(1))
for e in spec.get('extras', []):
    k = np.ones(m)
    for ax, ay, az, a, c in e.get('ramps', []): k *= ss(a, c, p @ np.array([ax, ay, az]))
    if 'zones' in e:  # réunion de plusieurs capsules
        k *= np.max([1 - ss(r, r * 1.3, seg(p, np.array(x, float), np.array(z, float))[1]) for x, z, r in e['zones']], 0)
    k[own > 0] = 0
    w *= (1 - k)[:, None]; w[:, B[e['name']]] += k

for s, sd in ((1, 'L'), (2, 'R')):
    a = ARM[s]; o = own == s
    # Distance à la surface depuis le bord de l'épaule, des deux côtés.
    src_ = [i for i in np.where(jv)[0] if (sx[i] > 0) == (a['pts'][0][0] > mid)]
    d = np.full(m, np.inf); d[src_] = 0; q = [(0.0, int(i)) for i in src_]
    while q:
        dd, i = heapq.heappop(q)
        if dd > d[i] or dd > 0.4: continue
        for j, l in adj[i]:
            if dd + l < d[j]: d[j] = dd + l; heapq.heappush(q, (dd + l, j))
    ri, ro = a.get('soft', [0.05, 0.05])
    k = np.where(o, 0.5 + 0.5 * ss(0, ro, d), 0.5 - 0.5 * ss(0, ri, d))
    k[~np.isfinite(d)] = 0; k[o & ~np.isfinite(d)] = 1; k[(own > 0) & ~o] = 0
    qa, arc, _, acc = chain(p, a['pts'], a['r'])
    fore = ss(acc[1] - a.get('elbow', 0.03), acc[1] + a.get('elbow', 0.03), arc)
    hand = ss(acc[2] - a.get('wrist', 0.015), acc[2] + a.get('wrist', 0.015), arc)
    for x, z, r in a.get('props', []): hand = np.maximum(hand, seg(p, np.array(x, float), np.array(z, float))[1] / r < np.maximum(1, qa))
    fore = np.where(o, np.maximum(fore, hand), 0); hand = np.where(o, hand, 0)
    w *= (1 - k)[:, None]
    w[:, B['arm' + sd]] += k * (1 - fore); w[:, B['elbow' + sd]] += k * (fore - hand); w[:, B['hand' + sd]] += k * hand
for _ in range(spec.get('smooth', 4)):
    acc_, c = w.copy(), np.ones(m)
    np.add.at(acc_, E[:, 0], w[E[:, 1]]); np.add.at(acc_, E[:, 1], w[E[:, 0]]); np.add.at(c, E[:, 0], 1); np.add.at(c, E[:, 1], 1)
    w = acc_ / c[:, None]
w = w[V]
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
