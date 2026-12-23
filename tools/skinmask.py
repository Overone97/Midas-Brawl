#!/usr/bin/env python3
"""Zones de couleur des persos, pour les tenues (src/characters/looks.js).

  python3 tools/skinmask.py [ID ...] [--view dossier]

Chaque point de la texture reçoit une zone selon sa teinte ET sa place sur le
corps : A, B, C, D ou rien (visage, yeux, détails qui gardent leur couleur).
Sortie : assets/masks/ID.png (rouge = A, vert = B, bleu = C, blanc = D,
noir = rien) et src/characters/mask-refs.js (clarté moyenne de chaque zone).
--view : planche de contrôle face/dos, zones en fausses couleurs.
Dépend de numpy, scipy et Pillow.
"""
import io, json, os, re, struct, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
HEIGHTS = dict(re.findall(r"^  (\w+): \{ height: ([\d.]+)", open(ROOT + '/src/characters/assets.js').read(), re.M))
BONES_ARM = {'armL', 'elbowL', 'handL', 'armR', 'elbowR', 'handR'}
N = 1024


def load(id):
    b = open(f'{ROOT}/assets/models/{id}.bin', 'rb').read()
    hl = struct.unpack('<I', b[4:8])[0]
    H = json.loads(b[8:8 + hl]); P = H['parts']; base = 8 + hl
    arr = lambda i, t: np.frombuffer(b, t, P[i][1] // np.dtype(t).itemsize, base + P[i][0])
    mn, mx = np.array(H['min']), np.array(H['max'])
    s = float(HEIGHTS[id]) / (mx[1] - mn[1])
    c = (mn + mx) / 2; c[1] = mn[1]
    pos = (mn + arr(0, '<u2').reshape(-1, 3) / 65535 * (mx - mn) - c) * s
    uv = arr(1, '<u2').reshape(-1, 2) / 65535
    idx = arr(3, '<u4' if H['wide'] else '<u2').reshape(-1, 3)
    bone = arr(5, 'u1').reshape(-1, 4)[np.arange(len(pos)), arr(6, 'u1').reshape(-1, 4).argmax(1)]
    img = Image.open(io.BytesIO(b[base + P[4][0]:base + P[4][0] + P[4][1]])).convert('RGB')
    head = (np.array(H['bones'][2][2:5]) - c) * s
    return pos, uv, idx, bone, [x[0] for x in H['bones']], np.asarray(img, np.uint8), head


def raster(pos, uv, idx, bone):
    """Position au repos et os dominant de chaque point de la texture."""
    P = np.zeros((N, N, 3), np.float32); B = np.zeros((N, N), np.uint8); hit = np.zeros((N, N), bool)
    T = uv[idx] * N - 0.5
    for t, tri in zip(T, idx):
        x0, y0 = np.maximum(np.floor(t.min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(t.max(0)).astype(int), N - 1)
        if x1 < x0 or y1 < y0: continue
        d = (t[1, 1] - t[2, 1]) * (t[0, 0] - t[2, 0]) + (t[2, 0] - t[1, 0]) * (t[0, 1] - t[2, 1])
        if abs(d) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        a = ((t[1, 1] - t[2, 1]) * (X - t[2, 0]) + (t[2, 0] - t[1, 0]) * (Y - t[2, 1])) / d
        b = ((t[2, 1] - t[0, 1]) * (X - t[2, 0]) + (t[0, 0] - t[2, 0]) * (Y - t[2, 1])) / d
        c = 1 - a - b
        ok = (a >= -0.02) & (b >= -0.02) & (c >= -0.02)
        if not ok.any(): continue
        W = np.stack([a, b, c], -1)[ok]
        P[Y[ok], X[ok]] = W @ pos[tri]; hit[Y[ok], X[ok]] = True
        B[Y[ok], X[ok]] = bone[tri][W.argmax(1)]
    return P, B, hit


def vivid(rgb):
    """Même relevé de couleurs que model.js (vivid), en linéaire."""
    c = rgb / 255.0
    lin = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4) ** 0.74
    l = lin @ [0.299, 0.587, 0.114]
    return np.maximum(0, l[..., None] + (lin - l[..., None]) * 1.4)


def hsv(rgb):
    r = np.asarray(Image.fromarray(rgb).convert('HSV'), np.float32)
    return r[..., 0] * 360 / 255, r[..., 1] / 255, r[..., 2] / 255


def hue(h, a, b):
    return (h >= a) & (h <= b) if a <= b else (h >= a) | (h <= b)


# Règles par perso : renvoient les zones A, B, C, D (la première qui dit oui gagne).
# h teinte (0-360), s saturation, v clarté ; x, y, z place au repos (z devant) ;
# q = place par rapport à la tête ; b(noms) = os dominant.
def rules(id, h, s, v, x, y, z, q, b):
    arm = b(*BONES_ARM); head = b('head')
    R = lambda *a: hue(h, *a)
    if id == 'jlcrabs':
        top = head & (q[1] > .57)
        return [R(335, 14) & (s > .55) & (v > .35) & ~top, R(190, 215) & (v > .5), R(215, 262) & (s > .25) & (y < .75), top | (R(8, 34) & (s > .3) & head & (q[1] > .1))]
    if id == 'orso':
        shirt = (s < .42) & (v > .42) & ~head & ~arm
        fur = head | (arm & (y < 1.25))
        traits = head & (q[2] > -.02) & (v < .33)  # truffe, yeux, gueule
        return [fur & (s > .22) & (v > .12) & ~traits, ~fur & (s >= .4) & (z > -.05) & (y > .45) & (y < 1.25), shirt & (y > .8), ~fur & (y < .62)]
    if id == 'gorgo':
        face = head & (q[2] > .15) & (q[1] < .34) & (v > .42)
        return [~face & ~R(195, 258) & ~R(35, 170) & (head | arm) & ~((s > .6) & R(330, 12)), R(200, 250) & (s > .5) & (v > .15), R(75, 170) & (s > .4), R(38, 60) & (s > .5) & (v > .4)]
    if id == 'nixie':
        back = R(160, 212) & (z < .06)
        hair = (R(165, 198) & head & (v > .38) & (q[1] < .32) & (s < .72)) | (back & ~head & (y > .68) & (v > .34))
        return [(R(196, 235) & (s > .3) & ~hair) | (back & (y <= .68)), hair, R(75, 165) & (s > .15), R(165, 200) & (s > .3)]
    if id == 'clinquant':
        hat = head & (q[1] > .13 + .4 * q[2]) & ~R(5, 40)
        return [R(290, 358) & (s > .28) & ~hat, hat, (y < .85) & (s < .35) & ~arm, R(20, 50) & (s > .3) & (v > .2) & ~head]
    if id == 'pepita':
        return [R(195, 235) & (s > .18), R(22, 52) & (s > .45) & (v > .25) & head & (q[1] > .19), R(5, 28) & (s > .5) & head & (q[1] < .28) & ((z < .08) | (np.abs(x - .03) > .14)), (y < .28) & R(10, 45)]
    if id == 'bandelette':
        return [R(15, 50) & (s > .08) & (s < .5) & (v > .25), R(190, 235) & (s > .4) & (y > .6) & ((np.abs(q[0] - .04) > .2) | (q[1] > .5)), R(165, 200) & (s > .25) & (y < .35), (y < .3) & (s < .2) & (v > .6)]
    if id == 'krokus':
        tail = b('tail')
        coat = ~head & ~tail & (y > .3) & (v < .42) & ~(R(55, 140) & (s > .38)) & ~(R(340, 50) & (s > .42))
        return [tail | (R(55, 140) & (s > .25) & (v > .16) & ~(head & (q[1] > .24)) & ~coat), coat, R(340, 14) & (s > .4), head & (q[1] > .2) & (v < .4)]
    if id == 'selena':
        return [(R(212, 268) & (s > .1)) | ((y < .5) & (v < .5) & (s < .35)), R(285, 345) & (s > .25), R(8, 45) & (s > .25) & (v < .5), R(268, 285) & (s > .3)]
    if id == 'rouage':
        return [R(28, 60) & (s > .2) & (v > .22), R(165, 200) & (s > .25), v <= .22, R(5, 28)]
    if id == 'seraphin':
        halo = q[1] > .67
        hair = head & R(26, 52) & (s > .32) & ((q[2] < .18) | (q[1] > .42)) | (head & (q[1] > .44))
        robe = ~head & ~arm & ~b('wingL', 'wingR') & (y > .3) & (y < .85)
        return [robe & ~(R(34, 58) & (s > .4)) & ((s < .3) | (z < 0)), hair & ~halo, halo | (~head & R(34, 58) & (s > .4)), b('wingL', 'wingR')]
    if id == 'ombrax':
        return [R(338, 16) & (s > .45) & (v > .18), head & (v < .5) & (s < .55) & (q[1] > .02), ~head & (s < .5) & (v < .55), R(20, 45) & (s > .4) & ~head]
    if id == 'bambou':
        return [R(75, 165) & (s > .4) & (v > .15), R(38, 70) & (s > .5) & (v > .35), (v < .33), (s < .22) & (v > .5)]
    if id == 'nanou':
        shoe = y < .3
        return [R(38, 82) & (s > .25) & ~shoe, shoe & R(335, 14) & (s > .4), arm & (s < .2) & (v > .4), None]
    if id == 'moutardo':
        bun = R(16, 42) & (s > .4) & ~arm & ((z < -.02) | (np.abs(x - .08) > .17)) & (q[1] < .24) & (y > .35)
        return [bun, R(350, 28) & (s > .36) & (y > .3) & ~((s < .5) & arm), R(38, 56) & (s > .6) & (z > .1), (y < .3) & R(335, 14) & (s > .4)]


def process(id, view):
    pos, uv, idx, bone, names, img, head = load(id)
    P, B, hit = raster(pos, uv, idx, bone)
    # Les points hors triangles prennent la place du plus proche (bords des coutures).
    near = ndi.distance_transform_edt(~hit, return_distances=False, return_indices=True)
    P, B = P[near[0], near[1]], B[near[0], near[1]]
    soft = np.stack([ndi.median_filter(img[..., k], 5) for k in range(3)], -1)
    h, s, v = hsv(soft)
    bone_is = lambda *n: np.isin(B, [names.index(k) for k in n if k in names])
    Z = rules(id, h, s, v, P[..., 0], P[..., 1], P[..., 2], np.moveaxis(P - head.astype(np.float32), -1, 0), bone_is)
    lab = np.zeros((N, N), np.uint8)
    for k in (3, 2, 1, 0):
        if Z[k] is not None: lab[Z[k]] = k + 1
    # Lissage : chaque point suit la majorité de ses voisins, les miettes disparaissent.
    votes = np.stack([ndi.uniform_filter((lab == k).astype(np.float32), 7) for k in range(5)])
    lab = votes.argmax(0).astype(np.uint8)
    pal = [0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255]
    out = Image.fromarray(lab, 'P'); out.putpalette(pal)
    out.save(f'{ROOT}/assets/masks/{id}.png', bits=4, compress_level=9)
    L = vivid(img) @ [0.299, 0.587, 0.114]
    refs = [round(float(np.percentile(L[(lab == k) & hit], 60)), 3) if ((lab == k) & hit).sum() > 200 else 1 for k in range(1, 5)]
    print(id, os.path.getsize(f'{ROOT}/assets/masks/{id}.png') // 1024, 'Ko', refs, [f'{(lab[hit] == k).mean():.0%}' for k in range(5)])
    if view:
        S = 460; sc = S / 2.0
        fake = np.array([[90, 90, 90], [230, 40, 40], [40, 200, 60], [60, 90, 255], [250, 240, 120]])[lab] * (0.35 + 0.65 * v[..., None])
        sheet = np.full((S, S * 4, 3), (70, 45, 120), np.uint8)
        for k, (col, sg) in enumerate([(img, 1), (fake, 1), (img, -1), (fake, -1)]):
            p, c = P[hit], np.asarray(col)[hit]
            o = np.argsort(p[:, 2] * sg)
            X = (S / 2 + sg * p[o, 0] * sc).astype(int); Y = (S - 20 - p[o, 1] * sc).astype(int)
            ok = (X >= 0) & (X < S) & (Y >= 0) & (Y < S)
            sheet[Y[ok], X[ok] + k * S] = np.clip(c[o][ok] * 1.25, 0, 255)
        Image.fromarray(sheet).save(f'{view}/mask-{id}.png')
    return refs


if __name__ == '__main__':
    a = sys.argv[1:]
    view = a.pop(a.index('--view') + 1) if '--view' in a else None
    ids = [x for x in a if not x.startswith('--')] or list(HEIGHTS)
    path = ROOT + '/src/characters/mask-refs.js'
    refs = json.loads(re.search(r'= (\{.*\});', open(path).read(), re.S).group(1)) if os.path.exists(path) else {}
    for id in ids: refs[id] = process(id, view)
    body = ',\n'.join(f'  "{k}": {json.dumps(refs[k])}' for k in HEIGHTS if k in refs)
    open(path, 'w').write('// Clarté moyenne des zones de couleur (fait par tools/skinmask.py).\nexport const MASK_REFS = {\n' + body + '\n};\n')
