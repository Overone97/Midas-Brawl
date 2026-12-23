// Modèles 3D des personnages, construits à partir de formes simples (aucun
// fichier externe), avec contour cartoon, animations procédurales et
// transformation en statue d'or.
import { poseRig } from './rigpose.js';
import * as THREE from 'three';
import { TAU, damp, lerp, clamp, nativeRandom } from '../engine/util.js';
import { skinById, splitOutfit } from '../meta/shop.js';
import { SKIN_LOOKS, getTex, buildAccessory } from './skins.js';
import { MODELS } from './assets.js';
import { paintAsset, paintCap } from './paint.js';
import { Aura } from './aura.js';
import { lookOf, PAT_TONE } from './looks.js';
import { HatModel, hatById } from './hats.js';
import { HEADS, headGeometry } from './heads.js';

const GOLD = new THREE.Color('#ffc83d');
const outlineMat = new THREE.MeshBasicMaterial({ color: 0x2a1530, side: THREE.BackSide });
outlineMat.userData.shared = true;

const G = {}; // géométries partagées
function geo(key, make) {
  if (!G[key]) { G[key] = make(); G[key].userData.shared = true; }
  return G[key];
}
const sphere = (seg = 20) => geo('s' + seg, () => new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)));
const capsule = () => geo('cap', () => new THREE.CapsuleGeometry(1, 1, 6, 12));
const cyl = (seg = 16) => geo('c' + seg, () => new THREE.CylinderGeometry(1, 1, 1, seg));
const cone = (seg = 16) => geo('k' + seg, () => new THREE.ConeGeometry(1, 1, seg));
const box = () => geo('b', () => new THREE.BoxGeometry(1, 1, 1));
const torus = () => geo('t', () => new THREE.TorusGeometry(1, 0.22, 10, 28));
const beltTorus = () => geo('belt', () => new THREE.TorusGeometry(1, 0.09, 10, 36));
const hemi = (seg = 24) => geo('h' + seg, () => new THREE.SphereGeometry(1, seg, Math.round(seg / 2), 0, TAU, 0, Math.PI / 2));
const star = () => geo('star', () => {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.45 : 1;
    const a = (i / 10) * TAU + Math.PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r); else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false });
});

class Builder {
  constructor(model) { this.m = model; }
  mat(color, { metal = 0, rough = 0.55, emissive = null, ei = 1, role = null } = {}) {
    const mat = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough });
    // Rôle pour les tenues : peau, yeux, or (ceinture) ou tissu/accessoire.
    mat.userData.role = role || (metal >= 0.8 && /^#ff[c-f]/i.test(String(color)) ? 'gold' : 'main');
    if (emissive) { mat.emissive = new THREE.Color(emissive); mat.emissiveIntensity = ei; }
    mat.userData.orig = { color: mat.color.clone(), metal, rough, emissive: mat.emissive.clone(), ei };
    this.m.mats.push(mat);
    return mat;
  }
  part(g, mat, parent, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0], outline = true) {
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.set(...pos);
    mesh.scale.set(...scale);
    mesh.rotation.set(...rot);
    mesh.castShadow = true;
    parent.add(mesh);
    if (outline) {
      const o = new THREE.Mesh(g, outlineMat);
      o.userData.sharedMat = true;
      o.scale.setScalar(1.08);
      if (scale[0] < 0.2 || scale[1] < 0.2 || scale[2] < 0.2) o.scale.set(1 + 0.04 / Math.max(0.04, scale[0]), 1 + 0.04 / Math.max(0.04, scale[1]), 1 + 0.04 / Math.max(0.04, scale[2]));
      mesh.add(o);
    }
    return mesh;
  }
  pivot(parent, pos) {
    const g = new THREE.Group();
    g.position.set(...pos);
    parent.add(g);
    return g;
  }
}

// Gabarit commun : torse, tête, bras, jambes, yeux. Les accessoires viennent ensuite.
function baseBody(b, o) {
  const m = b.m;
  const body = m.body;
  const skin = b.mat(o.skin, { rough: o.skinRough ?? 0.6, role: 'skin' });
  const cloth = b.mat(o.cloth, { rough: 0.7 });
  const torsoY = o.torsoY ?? 0.72;
  const ts = o.torso ?? [0.42, 0.45, 0.38];
  m.torso = b.part(sphere(), o.torsoSkin ? skin : cloth, body, [0, torsoY, 0], ts);
  // Ceinture dorée : la touche Midas
  // (fine, ajustée au torse à cette hauteur)
  const by = o.beltY ?? -0.35;
  const bk = Math.sqrt(1 - by * by) * 1.0;
  m.belt = b.part(beltTorus(), b.mat('#ffcf4a', { metal: 1, rough: 0.25 }), body, [0, torsoY + ts[1] * by, 0], [ts[0] * bk, ts[2] * bk, 0.75], [Math.PI / 2, 0, 0], false);

  const headY = o.headY ?? torsoY + ts[1] + 0.26;
  m.head = b.pivot(body, [0, headY, 0]);
  const hs = o.head ?? [0.36, 0.34, 0.34];
  m.headMesh = b.part(sphere(24), skin, m.head, [0, 0, 0], hs);

  // Yeux
  const white = b.mat('#ffffff', { rough: 0.3, role: 'eye' });
  const pupil = b.mat('#1a1022', { rough: 0.2, role: 'eye' });
  const shine = b.mat('#ffffff', { emissive: '#ffffff', ei: 0.7, role: 'eye' });
  const ey = o.eyeY ?? 0.04;
  const ez = hs[2] * 0.86;
  const ex = o.eyeX ?? 0.13;
  m.eyes = [];
  if (!o.noEyes) {
    for (const sx of [-1, 1]) {
      const e = b.pivot(m.head, [sx * ex, ey, ez]);
      b.part(sphere(14), white, e, [0, 0, 0], [0.1, o.eyeH ?? 0.12, 0.07], [0, 0, 0], false);
      b.part(sphere(10), pupil, e, [0, 0, 0.055], [0.055, 0.07, 0.03], [0, 0, 0], false);
      b.part(sphere(8), shine, e, [0.022, 0.03, 0.083], [0.018, 0.018, 0.01], [0, 0, 0], false);
      m.eyes.push(e);
    }
  }

  // Bras
  const arm = o.armColor ? b.mat(o.armColor) : o.armSkin === false ? cloth : skin;
  const handMat = o.hand ? b.mat(o.hand) : skin;
  const sx = ts[0] + 0.02;
  const sy = torsoY + ts[1] * 0.45;
  m.armL = b.pivot(body, [-sx, sy, 0]);
  m.armR = b.pivot(body, [sx, sy, 0]);
  for (const [p, s] of [[m.armL, -1], [m.armR, 1]]) {
    b.part(capsule(), arm, p, [s * 0.05, -0.18, 0], [o.armR ?? 0.085, 0.16, o.armR ?? 0.085], [0, 0, s * 0.18]);
    b.part(sphere(12), handMat, p, [s * 0.1, -0.4, 0], [0.12, 0.12, 0.12]);
  }
  // Jambes
  const leg = o.legColor ? b.mat(o.legColor) : cloth;
  const shoe = b.mat(o.shoe ?? '#3a2418', { rough: 0.5 });
  const hipY = torsoY - ts[1] * 0.6;
  m.legL = b.pivot(body, [-0.17, hipY, 0]);
  m.legR = b.pivot(body, [0.17, hipY, 0]);
  for (const p of [m.legL, m.legR]) {
    b.part(capsule(), leg, p, [0, -hipY * 0.45, 0], [0.1, Math.max(0.02, hipY * 0.35), 0.1], [0, 0, 0], false);
    b.part(sphere(12), shoe, p, [0, -hipY + 0.07, 0.06], [0.13, 0.09, 0.18]);
  }
  return { skin, cloth, white, pupil, ts, hs, torsoY, headY };
}

// ---------- Vrais modèles 3D (sculptés, texturés) ----------
// Le fichier est décodé une fois ; un squelette simple (corps, tête, pinces,
// jambes) est posé automatiquement, avec des poids lissés par zones.
const assetCache = {};
const texWaiters = [];
let texPending = 0;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// Appelle cb quand toutes les textures de modèles sont chargées (portraits).
export function whenModelTextures(cb) { if (!texPending) cb(); else texWaiters.push(cb); }
// Affine les poids avec la forme réelle du maillage (ce qui est relié à quoi) :
// - un bras ne garde que la partie reliée à sa main (pas le pantalon voisin) ;
// - une jambe ne garde que la partie reliée à son pied (pas une pince qui pend) ;
// - un petit morceau à part (arme, chapeau, accessoire) bouge d'un bloc avec
//   l'os qui le porte le plus, au lieu de s'étirer entre deux os.
function refineWeights(D, q, idx, si, sw) {
  const n = D.verts;
  // Sommets soudés : même position = même point (les coutures de texture dédoublent).
  const weld = new Int32Array(n), keyMap = new Map();
  let m = 0;
  for (let i = 0; i < n; i++) {
    const k = q[i * 3] + ',' + q[i * 3 + 1] + ',' + q[i * 3 + 2];
    let w = keyMap.get(k);
    if (w === undefined) { w = m++; keyMap.set(k, w); }
    weld[i] = w;
  }
  // Voisins (liste compacte).
  const deg = new Int32Array(m + 1);
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { deg[weld[idx[t + e]]] += 2; }
  const start = new Int32Array(m + 1);
  for (let i = 0; i < m; i++) start[i + 1] = start[i] + deg[i];
  const fill = start.slice(0, m), nb = new Int32Array(start[m]);
  for (let t = 0; t < idx.length; t += 3) {
    const a = weld[idx[t]], b = weld[idx[t + 1]], c = weld[idx[t + 2]];
    nb[fill[a]++] = b; nb[fill[a]++] = c; nb[fill[b]++] = a; nb[fill[b]++] = c; nb[fill[c]++] = a; nb[fill[c]++] = b;
  }
  // Composantes reliées, en ne passant que par les points qui vérifient ok(w).
  const comps = (ok) => {
    const lab = new Int32Array(m).fill(-1), sizes = [];
    const stack = [];
    for (let s0 = 0; s0 < m; s0++) {
      if (lab[s0] >= 0 || !ok(s0)) continue;
      const c = sizes.length; let size = 0;
      lab[s0] = c; stack.push(s0);
      while (stack.length) {
        const v = stack.pop(); size++;
        for (let k = start[v]; k < start[v + 1]; k++) { const u = nb[k]; if (lab[u] < 0 && ok(u)) { lab[u] = c; stack.push(u); } }
      }
      sizes.push(size);
    }
    return { lab, sizes };
  };
  // Valeurs par point soudé : poids bras / jambe, côté, hauteur, écart au centre.
  const R = D.rig;
  const W = (i, k) => sw[i * 4 + k];
  const armW = new Float32Array(m), legW = new Float32Array(m), sideOf = new Int8Array(m), oy = new Float32Array(m), ax = new Float32Array(m);
  for (let i = 0; i < n; i++) {
    const w = weld[i];
    armW[w] = W(i, 2); legW[w] = W(i, 3); sideOf[w] = si[i * 4 + 2] === 2 ? -1 : 1;
    oy[w] = D.min[1] + (q[i * 3 + 1] / 65535) * (D.max[1] - D.min[1]);
    ax[w] = Math.abs(D.min[0] + (q[i * 3] / 65535) * (D.max[0] - D.min[0]) - R.midX);
  }
  // Bras : on garde la composante qui contient le point le plus à l'extérieur.
  const keepArm = new Uint8Array(m), keepLeg = new Uint8Array(m);
  for (const sd of [-1, 1]) {
    const { lab } = comps((v) => armW[v] > 0.001 && sideOf[v] === sd);
    let best = -1, bx = -1;
    for (let v = 0; v < m; v++) if (lab[v] >= 0 && ax[v] > bx) { bx = ax[v]; best = lab[v]; }
    for (let v = 0; v < m; v++) if (lab[v] >= 0 && lab[v] === best) keepArm[v] = 1;
    // Jambe : la composante qui touche le sol de ce côté.
    const L2 = comps((v) => legW[v] > 0.001 && sideOf[v] === sd && !(keepArm[v] && armW[v] > 0.5));
    const low = new Set();
    let minY = Infinity;
    for (let v = 0; v < m; v++) if (L2.lab[v] >= 0 && oy[v] < minY) minY = oy[v];
    for (let v = 0; v < m; v++) if (L2.lab[v] >= 0 && oy[v] < minY + 0.04) low.add(L2.lab[v]);
    for (let v = 0; v < m; v++) if (L2.lab[v] >= 0 && low.has(L2.lab[v])) keepLeg[v] = 1;
  }
  for (let i = 0; i < n; i++) {
    const w = weld[i], o = i * 4;
    if (!keepArm[w] && sw[o + 2] > 0) { sw[o] += sw[o + 2]; sw[o + 2] = 0; }
    if (!keepLeg[w] && sw[o + 3] > 0) { sw[o] += sw[o + 3]; sw[o + 3] = 0; }
  }
  // Petits morceaux à part : rigides, attachés à l'os dominant.
  const full = comps(() => true);
  const big = Math.max(...full.sizes);
  const acc = full.sizes.map(() => new Float32Array(6));
  for (let i = 0; i < n; i++) {
    const c = full.lab[weld[i]];
    if (full.sizes[c] > big * 0.1) continue;
    for (let k = 0; k < 4; k++) acc[c][si[i * 4 + k]] += sw[i * 4 + k];
  }
  for (let i = 0; i < n; i++) {
    const c = full.lab[weld[i]];
    if (full.sizes[c] > big * 0.1) continue;
    const a = acc[c];
    let bone = 0;
    for (let k = 1; k < 6; k++) if (a[k] > a[bone]) bone = k;
    si.set([bone, 0, 0, 0], i * 4);
    sw.set([1, 0, 0, 0], i * 4);
  }
}
function loadAsset(id) {
  if (assetCache[id]) return assetCache[id];
  const D = MODELS[id];
  const q = D.pos, uq = D.uv, nq = D.nrm, idx = D.idx;
  const n = D.verts;
  const H = D.height, s = H / (D.max[1] - D.min[1]);
  const cx = (D.min[0] + D.max[0]) / 2, cz = (D.min[2] + D.max[2]) / 2;
  const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), nrm = new Float32Array(n * 3);
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  const R = D.rig;
  for (let i = 0; i < n; i++) {
    const ox = D.min[0] + (q[i * 3] / 65535) * (D.max[0] - D.min[0]);
    const oy = D.min[1] + (q[i * 3 + 1] / 65535) * (D.max[1] - D.min[1]);
    const oz = D.min[2] + (q[i * 3 + 2] / 65535) * (D.max[2] - D.min[2]);
    pos[i * 3] = (ox - cx) * s; pos[i * 3 + 1] = (oy - D.min[1]) * s; pos[i * 3 + 2] = (oz - cz) * s;
    uv[i * 2] = uq[i * 2] / 65535; uv[i * 2 + 1] = uq[i * 2 + 1] / 65535;
    for (let k = 0; k < 3; k++) nrm[i * 3 + k] = nq[i * 3 + k] / 127;
    // Poids : tête au-dessus du cou, pinces sur les côtés, jambes tout en bas.
    const head = sstep(R.neck[0], R.neck[1], oy);
    const side = ox - R.midX;
    const arm = sstep(R.armX[0], R.armX[1], Math.abs(side)) * (1 - sstep(R.armTop[0], R.armTop[1], oy)) * (R.armBot ? sstep(R.armBot[0], R.armBot[1], oy) : 1);
    const leg = (1 - sstep(R.hip[0], R.hip[1], oy)) * (1 - arm);
    const body = Math.max(0, 1 - head - arm - leg);
    const L = side < 0;
    si.set([0, 1, L ? 2 : 3, L ? 4 : 5], i * 4);
    const t = body + head + arm + leg || 1;
    sw.set([body / t, head / t, arm / t, leg / t], i * 4);
  }
  if (D.bones) for (let i = 0; i < n * 4; i++) { si[i] = D.skinJ[i]; sw[i] = D.skinW[i] / 255; }
  else refineWeights(D, q, idx, si, sw);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  g.userData.shared = true;
  const tex = new THREE.Texture(D.image);
  tex.needsUpdate = true;
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.shared = true;
  const P = (ox, oy) => new THREE.Vector3((ox - cx) * s, (oy - D.min[1]) * s, 0);
  const bones = D.bones && D.bones.map(([name, parent, x, y, z]) => ({ name, parent, p: new THREE.Vector3((x - cx) * s, (y - D.min[1]) * s, (z - cz) * s) }));
  return (assetCache[id] = { g, tex, s, bones, pivots: { head: P(R.headPivot[0], R.headPivot[1]), shoulder: P(R.shoulder[0], R.shoulder[1]), hip: P(R.hipPivot[0], R.hipPivot[1]), top: P(0, D.max[1]) }, mid: (R.midX - cx) * s });
}
// Contour cartoon qui suit le squelette : la coque est poussée le long des normales.
// Sombre par défaut, plus épais et à la couleur du joueur pour un humain.
const outlineMats = {};
function skinnedOutlineMat(color = null) {
  const key = color || 'dark';
  if (outlineMats[key]) return outlineMats[key];
  const m = (outlineMats[key] = new THREE.MeshBasicMaterial({ color: color || 0x2a1530, side: THREE.BackSide, toneMapped: !color }));
  const w = color ? '0.042' : '0.018';
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', `#include <skinning_vertex>\n  transformed += normalize(objectNormal) * ${w};`);
    // Contour coloré : repoussé derrière le perso, seule la silhouette dépasse.
    if (color) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  mvPosition.xyz *= 1.0 + 0.7 / max(1.0, length(mvPosition.xyz));
  gl_Position = projectionMatrix * mvPosition;`);
  };
  m.customProgramCacheKey = () => 'outline' + w;
  m.userData.shared = true;
  return m;
}
// Même contour pour un chapeau (maillage sans squelette, à l'échelle de la tête).
const hatOutlines = {};
function hatOutlineMat(color, scale) {
  const key = (color || 'dark') + scale.toFixed(3);
  if (hatOutlines[key]) return hatOutlines[key];
  const m = (hatOutlines[key] = new THREE.MeshBasicMaterial({ color: color || 0x2a1530, side: THREE.BackSide, toneMapped: !color }));
  const w = ((color ? 0.042 : 0.018) / scale).toFixed(4);
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n  transformed += normalize(normal) * ${w};`);
    if (color) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  mvPosition.xyz *= 1.0 + 0.7 / max(1.0, length(mvPosition.xyz));
  gl_Position = projectionMatrix * mvPosition;`);
  };
  m.customProgramCacheKey = () => 'hat-outline' + w + !!color;
  m.userData.shared = true;
  return m;
}
// Crâne ajouté sous un chapeau quand celui d'origine est retiré : lisse, ou en mèches.
const capGeometry = (hair) => geo(hair ? 'capHair' : 'capSkin', () => {
  const g = new THREE.SphereGeometry(1, hair ? 72 : 28, 18, 0, TAU, 0, Math.PI * 0.62);
  if (!hair) return g;
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z) + y * 0.9, r = Math.hypot(x, z);
    const k = 1 + (Math.pow(Math.abs(Math.sin(a * 6)), 0.6) - 0.6) * 0.085 * r;
    p.setXYZ(i, x * k, y - (y < 0 ? Math.abs(Math.sin(a * 6)) * 0.12 : 0), z * k);
  }
  g.computeVertexNormals();
  return g;
});
// Couleurs plus vives : les textures d'origine sont relevées dans les ombres et
// un peu plus saturées, sans changer leurs teintes.
function vivid(sh) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  #ifdef USE_MAP
    diffuseColor.rgb = pow(diffuseColor.rgb, vec3(0.74));
    diffuseColor.rgb = max(vec3(0.0), mix(vec3(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114))), diffuseColor.rgb, 1.4));
  #endif`);
}
// Anneau au sol à la couleur du joueur (large pour un humain, fin pour un bot).
const ringMats = {};
function groundRing(color, human) {
  const g = human ? geo('ringHuman', () => new THREE.RingGeometry(0.62, 0.86, 40).rotateX(-Math.PI / 2)) : geo('ringBot', () => new THREE.RingGeometry(0.6, 0.68, 32).rotateX(-Math.PI / 2));
  const key = color + human;
  const mat = ringMats[key] || (ringMats[key] = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: human ? 0.95 : 0.55, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  mat.userData.shared = true;
  const ring = new THREE.Mesh(g, mat);
  ring.userData.sharedMat = true;
  ring.position.y = 0.05;
  return ring;
}
function buildAsset(b, id, { rough = 0.72 } = {}) {
  const m = b.m;
  const A = loadAsset(id);
  const mat = b.mat('#ffffff', { rough, role: 'skin' });
  mat.map = A.tex; mat.userData.baseMap = A.tex;
  mat.onBeforeCompile = vivid;
  m.bodyMat = mat;
  const bone = (parent, v) => { const o = new THREE.Bone(); o.position.copy(v); parent.add(o); return o; };
  const pv = A.pivots;
  let root, head, armL, armR, legL, legR, list, headAt = pv.head;
  if (A.bones) {
    list = A.bones.map((d) => { const o = new THREE.Bone(); o.name = d.name; o.position.copy(d.p); if (d.parent >= 0) o.position.sub(A.bones[d.parent].p); return o; });
    A.bones.forEach((d, i) => { if (d.parent >= 0) list[d.parent].add(list[i]); });
    const R = (m.rigBones = Object.fromEntries(list.map((o) => [o.name, o])));
    ({ root, head, armL, armR, legL, legR } = R);
    headAt = A.bones[2].p;
    m.headBase = A.bones[1].p.y;
  } else {
    root = new THREE.Bone();
    head = bone(root, pv.head);
    armL = bone(root, new THREE.Vector3(A.mid - (pv.shoulder.x - A.mid), pv.shoulder.y, 0));
    armR = bone(root, new THREE.Vector3(pv.shoulder.x, pv.shoulder.y, 0));
    legL = bone(root, new THREE.Vector3(A.mid - (pv.hip.x - A.mid), pv.hip.y, 0));
    legR = bone(root, new THREE.Vector3(pv.hip.x, pv.hip.y, 0));
    list = [root, head, armL, armR, legL, legR];
  }
  const mesh = new THREE.SkinnedMesh(A.g, mat);
  mesh.add(root);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  m.body.add(mesh);
  mesh.updateMatrixWorld(true);
  const sk = new THREE.Skeleton(list);
  mesh.bind(sk);
  const ol = (m.outline = new THREE.SkinnedMesh(A.g, skinnedOutlineMat()));
  ol.userData.sharedMat = true;
  ol.frustumCulled = false;
  m.body.add(ol);
  ol.bind(sk, mesh.bindMatrix);
  // Repère invisible au sommet de la tête (placement des accessoires).
  const top = new THREE.Mesh(box(), mat);
  top.visible = false;
  top.scale.setScalar(0.01);
  top.position.copy(pv.top).sub(headAt);
  head.add(top);
  Object.assign(m, { head, armL, armR, legL, legR, eyes: [], assetMesh: mesh });
  return mesh;
}

// Bouche ouverte et souriante (demi-disque posé sur le visage, langue, dents).
function addMouth(b, parent, [x, y, z], w0 = 0.075, tilt = 0.4) {
  const w = w0 * 1.3;
  const g = b.pivot(parent, [x, y, z]);
  g.rotation.x = tilt;
  const half = geo('mouthHalf', () => new THREE.CircleGeometry(1, 24, Math.PI, Math.PI));
  b.part(half, b.mat('#2a0c12', { rough: 0.9 }), g, [0, 0, 0], [w * 1.12, w * 0.9, 1], [0, 0, 0], false);
  b.part(half, b.mat('#7a1424', { rough: 0.8 }), g, [0, 0.002, 0.003], [w, w * 0.78, 1], [0, 0, 0], false);
  b.part(geo('tongue', () => new THREE.CircleGeometry(1, 18)), b.mat('#ff6f86', { rough: 0.6 }), g, [0, -w * 0.52, 0.006], [w * 0.55, w * 0.25, 1], [0, 0, 0], false);
  b.part(box(), b.mat('#ffffff', { rough: 0.3 }), g, [0, -w * 0.1, 0.007], [w * 1.3, w * 0.18, 0.004], [0, 0, 0], false);
  return g;
}

// Pan relevé d'un tricorne : bande courbe (arc de grand rayon = côté presque
// plat), évasée vers le haut. Côté centré sur +z.
function flapGeometry() {
  const R = 0.62, d = 0.29, span = 1.05, n = 14;
  const pos = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const t = -span / 2 + (span * i) / n;
    const x = Math.sin(t) * R, z = Math.cos(t) * R - (R - d);
    const k = 1 - Math.pow(Math.abs(t) / (span / 2), 2);
    const h = 0.05 + 0.13 * k;
    pos.push(x, -0.02, z, x * 1.12, h, z * 1.12 + 0.04);
  }
  for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function flapTrim() {
  const R = 0.62, d = 0.29, span = 1.05, pts = [];
  for (let i = 0; i <= 14; i++) {
    const t = -span / 2 + (span * i) / 14;
    const x = Math.sin(t) * R, z = Math.cos(t) * R - (R - d);
    const k = 1 - Math.pow(Math.abs(t) / (span / 2), 2);
    pts.push(new THREE.Vector3(x * 1.12, 0.05 + 0.13 * k, z * 1.12 + 0.04));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.014, 6);
}
// Lame de sabre courbe, pointe vers +z.
function saberGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.025, 0);
  s.quadraticCurveTo(-0.03, 0.3, 0.02, 0.58);
  s.lineTo(0.06, 0.52);
  s.quadraticCurveTo(0.05, 0.28, 0.035, 0);
  s.lineTo(-0.025, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 });
  g.rotateX(Math.PI / 2);
  g.rotateZ(Math.PI / 2);
  return g;
}

const BUILDERS = {
  orso(b) {
    const r = baseBody(b, { skin: '#b0683e', cloth: '#e4572e', torso: [0.5, 0.48, 0.44], head: [0.38, 0.35, 0.35], torsoSkin: true, armR: 0.11, shoe: '#4a2a1a' });
    const m = b.m;
    const dark = b.mat('#7a3e22');
    const light = b.mat('#f0c69a');
    for (const s of [-1, 1]) b.part(sphere(14), r.skin, m.head, [s * 0.26, 0.27, -0.02], [0.12, 0.12, 0.08]);
    for (const s of [-1, 1]) b.part(sphere(10), dark, m.head, [s * 0.26, 0.27, 0.03], [0.07, 0.07, 0.04], [0, 0, 0], false);
    b.part(sphere(16), light, m.head, [0, -0.1, 0.27], [0.17, 0.12, 0.13]);
    b.part(sphere(10), b.mat('#2a1418'), m.head, [0, -0.04, 0.39], [0.06, 0.045, 0.04], [0, 0, 0], false);
    // Tablier de forgeron
    // Tablier : calotte qui épouse le ventre
    b.part(sphere(24), b.mat('#e4572e', { rough: 0.8 }), m.body, [0, 0.72, 0], [0.52, 0.5, 0.465], [0, 0, 0], false).geometry = geo('apron', () => new THREE.SphereGeometry(1, 24, 16, Math.PI / 2 - 0.95, 1.9, 0.55, 1.75));
    b.part(box(), b.mat('#ffcf4a', { metal: 1, rough: 0.3 }), m.body, [0, 0.86, 0.44], [0.14, 0.09, 0.03], [-0.25, 0, 0], false);
    // Bandana noué sur le front
    b.part(beltTorus(), b.mat('#e4572e'), m.head, [0, 0.15, 0], [0.365, 0.355, 0.9], [Math.PI / 2 - 0.12, 0, 0], false);
    for (const s of [-1, 1]) b.part(sphere(10), b.mat('#e4572e'), m.head, [s * 0.06, 0.2, -0.36], [0.07, 0.05, 0.05], [0, 0, s * 0.6], false);
    addMouth(b, b.m.head, [0, -0.16, 0.37], 0.07, 0.5);
  },
  nixie(b) {
    const r = baseBody(b, { skin: '#ffd9c2', cloth: '#18b6a6', torso: [0.34, 0.36, 0.3], head: [0.36, 0.34, 0.33], torsoY: 0.62, eyeH: 0.14, shoe: '#13605a' });
    const m = b.m;
    const hood = b.mat('#18b6a6', { rough: 0.7 });
    b.part(sphere(24), hood, m.head, [0, 0.06, -0.06], [0.4, 0.38, 0.38]);
    b.part(cone(14), hood, m.head, [0, 0.38, -0.2], [0.18, 0.5, 0.18], [-0.7, 0, 0]);
    // Visage dégagé dans la capuche
    b.part(sphere(28), r.skin, m.head, [0, -0.03, 0.17], [0.29, 0.26, 0.23], [0, 0, 0], false);
    // Bord de capuche (anneau tissu autour du visage)
    b.part(beltTorus(), hood, m.head, [0, -0.02, 0.2], [0.31, 0.28, 1.0], [0, 0, 0], false);
    for (const e of m.eyes) e.position.z = 0.37;
    // Écharpe dorée
    b.part(torus(), b.mat('#ffcf4a', { metal: 0.8, rough: 0.35 }), m.body, [0, 0.93, 0], [0.24, 0.22, 0.7], [Math.PI / 2, 0, 0], false);
    m.tail = b.part(box(), b.mat('#ffcf4a', { metal: 0.8, rough: 0.35 }), m.body, [0.1, 0.85, -0.3], [0.1, 0.3, 0.04], [0.5, 0, 0.2], false);
    addMouth(b, b.m.head, [0, -0.14, 0.375], 0.07, 0.5);
  },
  clinquant(b) {
    const r = baseBody(b, { skin: '#f6d2b8', cloth: '#8a4fe0', torso: [0.36, 0.55, 0.32], torsoY: 0.82, head: [0.32, 0.33, 0.31], legColor: '#2b1a46', shoe: '#1a1020' });
    const m = b.m;
    const black = b.mat('#231833', { rough: 0.4 });
    const gold = b.mat('#ffcf4a', { metal: 1, rough: 0.2 });
    m.hat = b.pivot(m.head, [0, 0.27, 0]);
    b.part(cyl(20), black, m.hat, [0, 0.02, 0], [0.42, 0.04, 0.42]);
    b.part(cyl(20), black, m.hat, [0, 0.27, 0], [0.26, 0.48, 0.26]);
    b.part(cyl(20), gold, m.hat, [0, 0.1, 0], [0.265, 0.08, 0.265], [0, 0, 0], false);
    // Moustache
    for (const s of [-1, 1]) b.part(capsule(), b.mat('#4a2a18'), m.head, [s * 0.1, -0.1, 0.3], [0.04, 0.07, 0.04], [0, 0, s * 1.2], false);
    // Monocle
    b.part(torus(), gold, m.head, [0.13, 0.04, 0.33], [0.085, 0.085, 0.085], [0, 0, 0], false);
    // Plastron et boutons dorés
    b.part(box(), b.mat('#ffffff'), m.body, [0, 1.0, 0.27], [0.18, 0.3, 0.05], [0.1, 0, 0], false);
    for (let i = 0; i < 3; i++) b.part(sphere(8), gold, m.body, [0, 0.62 + i * 0.12, 0.33], [0.035, 0.035, 0.035], [0, 0, 0], false);
    // Basques de la redingote
    b.part(box(), r.cloth, m.body, [0, 0.45, -0.22], [0.44, 0.42, 0.05], [-0.18, 0, 0]);
    addMouth(b, b.m.head, [0, -0.17, 0.27], 0.05, 0.55);
  },
  pepita(b) {
    const r = baseBody(b, { skin: '#d99b74', cloth: '#3b6fb6', torso: [0.4, 0.42, 0.36], head: [0.35, 0.33, 0.33], legColor: '#2d5590', shoe: '#5a3418' });
    const m = b.m;
    const helmet = b.mat('#f59a1b', { rough: 0.35, metal: 0.1 });
    b.part(hemi(28), helmet, m.head, [0, 0.03, -0.01], [0.385, 0.37, 0.38]);
    b.part(cyl(28), helmet, m.head, [0, 0.04, 0.03], [0.43, 0.035, 0.45]);
    b.part(cyl(14), b.mat('#ffffff', { emissive: '#fff4b0', ei: 2.2 }), m.head, [0, 0.2, 0.36], [0.08, 0.06, 0.08], [Math.PI / 2, 0, 0], false);
    // Couettes
    for (const s of [-1, 1]) b.part(sphere(12), b.mat('#5a2e14'), m.head, [s * 0.36, -0.12, -0.08], [0.1, 0.14, 0.1]);
    // Salopette et bretelles
    b.part(box(), r.cloth, m.body, [0, 0.78, 0.3], [0.38, 0.3, 0.06], [0.1, 0, 0], false);
    // Pioche sur le dos
    const pick = b.pivot(m.body, [0, 0.85, -0.4]);
    pick.rotation.set(0, 0, 0.7);
    b.part(cyl(8), b.mat('#7a4a22'), pick, [0, 0, 0], [0.04, 0.85, 0.04], [0, 0, 0], false);
    b.part(cone(8), b.mat('#cfd6e0', { metal: 0.8, rough: 0.3 }), pick, [0.16, 0.4, 0], [0.06, 0.34, 0.06], [0, 0, -Math.PI / 2], false);
    b.part(cone(8), b.mat('#cfd6e0', { metal: 0.8, rough: 0.3 }), pick, [-0.16, 0.4, 0], [0.06, 0.34, 0.06], [0, 0, Math.PI / 2], false);
    addMouth(b, b.m.head, [0, -0.13, 0.31], 0.075, 0.42);
  },
  bandelette(b) {
    const r = baseBody(b, { skin: '#efe2c0', cloth: '#efe2c0', torso: [0.38, 0.44, 0.34], head: [0.35, 0.36, 0.34], noEyes: true, shoe: '#d8c8a0', skinRough: 0.9 });
    const m = b.m;
    const band = b.mat('#d6c49a', { rough: 0.95 });
    for (let i = 0; i < 4; i++) b.part(torus(), band, m.body, [0, 0.45 + i * 0.16, 0], [0.38 - Math.abs(i - 1.5) * 0.04, 0.38 - Math.abs(i - 1.5) * 0.04, 0.35], [Math.PI / 2 + (i % 2 ? 0.15 : -0.15), 0, 0], false);
    for (let i = 0; i < 3; i++) b.part(torus(), band, m.head, [0, -0.16 + i * 0.15, 0], [0.33, 0.33, 0.3], [Math.PI / 2 + (i % 2 ? 0.2 : -0.1), 0, 0], false);
    // Yeux luisants
    const glow = b.mat('#7ff3ff', { emissive: '#2fd8ff', ei: 2.5 });
    m.eyes = [];
    for (const s of [-1, 1]) {
      const e = b.pivot(m.head, [s * 0.12, 0.05, 0.3]);
      b.part(sphere(10), glow, e, [0, 0, 0], [0.07, 0.07, 0.04], [0, 0, 0], false);
      m.eyes.push(e);
    }
    // Collier égyptisant (original : simple col doré)
    b.part(cyl(24), b.mat('#2fb4e8', { metal: 0.6, rough: 0.3 }), m.body, [0, 1.05, 0], [0.4, 0.06, 0.36], [0, 0, 0], false);
    b.part(cyl(24), b.mat('#ffcf4a', { metal: 1, rough: 0.25 }), m.body, [0, 1.0, 0], [0.42, 0.04, 0.38], [0, 0, 0], false);
    m.tail = b.part(box(), band, m.body, [0.25, 0.7, -0.25], [0.06, 0.35, 0.02], [0.3, 0, -0.3], false);
  },
  krokus(b) {
    // Capitaine Krokus : crocodile pirate. Gueule allongée et dentue, œil
    // reptilien et bandeau, tricorne à plume, long manteau galonné, sabre,
    // jambe de bois et longue queue à écailles.
    const scale = '#4f9a3a', belly = '#e6d49a';
    const r = baseBody(b, {
      skin: scale, cloth: '#efe3c4', torso: [0.4, 0.44, 0.36], head: [0.3, 0.25, 0.3], headY: 1.43,
      noEyes: true, armColor: '#6a1d26', hand: scale, legColor: '#3a2a26', shoe: '#2a1810', armR: 0.1,
    });
    const m = b.m;
    const skin = r.skin;
    const cream = b.mat(belly, { rough: 0.6, role: 'skin' });
    const dark = b.mat('#2a1418', { rough: 0.9 });
    const tooth = b.mat('#fffbea', { rough: 0.3 });
    const gold = b.mat('#ffcf4a', { metal: 1, rough: 0.25 });
    const coat = b.mat('#6a1d26', { rough: 0.75 });
    const leather = b.mat('#4a2c1c', { rough: 0.7 });
    // --- Tête de crocodile ---
    m.headMesh.position.set(0, 0.02, -0.02);
    // Mâchoire du haut (longue, aplatie) et du bas (crème, entrouverte)
    b.part(capsule(), skin, m.head, [0, -0.02, 0.36], [0.19, 0.14, 0.085], [Math.PI / 2 - 0.06, 0, 0]);
    m.jaw = b.pivot(m.head, [0, -0.1, 0.1]);
    b.part(capsule(), cream, m.jaw, [0, -0.04, 0.24], [0.165, 0.13, 0.05], [Math.PI / 2 + 0.14, 0, 0]);
    b.part(sphere(16), b.mat('#8a1f2a', { rough: 0.8 }), m.head, [0, -0.1, 0.32], [0.14, 0.035, 0.2], [0.06, 0, 0], false);
    // Dents : en haut vers le bas, en bas vers le haut, en quinconce
    for (let i = 0; i < 6; i++) for (const sx of [-1, 1]) {
      const z = 0.2 + i * 0.07, w = 0.155 - i * 0.012;
      b.part(cone(6), tooth, m.head, [sx * w, -0.075, z], [0.02, 0.05, 0.02], [Math.PI, 0, 0], false);
      if (i < 5) b.part(cone(6), tooth, m.jaw, [sx * (w - 0.01), 0.01, 0.17 + i * 0.07], [0.018, 0.045, 0.018], [0.14, 0, 0], false);
    }
    b.part(cone(6), tooth, m.head, [0, -0.08, 0.6], [0.025, 0.06, 0.025], [Math.PI, 0, 0], false);
    // Narines et bosses du museau
    for (const sx of [-1, 1]) {
      b.part(sphere(10), skin, m.head, [sx * 0.06, 0.06, 0.56], [0.045, 0.035, 0.045], [0, 0, 0], false);
      b.part(sphere(8), dark, m.head, [sx * 0.06, 0.09, 0.575], [0.015, 0.01, 0.012], [0, 0, 0], false);
    }
    for (let i = 0; i < 4; i++) b.part(sphere(8), b.mat('#3f8530', { rough: 0.6 }), m.head, [((i % 2) - 0.5) * 0.12, 0.055, 0.22 + i * 0.07], [0.025, 0.012, 0.03], [0, 0, 0], false);
    // Yeux en relief : œil reptilien à droite, bandeau à gauche
    m.eyes = [];
    for (const sx of [-1, 1]) {
      b.part(sphere(16), skin, m.head, [sx * 0.12, 0.17, 0.1], [0.1, 0.085, 0.1]);
      b.part(sphere(12), skin, m.head, [sx * 0.12, 0.235, 0.12], [0.11, 0.03, 0.09], [0.25, 0, sx * -0.25], false);
    }
    const eye = b.pivot(m.head, [0.12, 0.175, 0.175]);
    b.part(sphere(14), b.mat('#ffd23a', { rough: 0.25, role: 'eye' }), eye, [0, 0, 0], [0.065, 0.06, 0.045], [0, 0, 0], false);
    b.part(sphere(10), b.mat('#120a08', { role: 'eye' }), eye, [0, 0, 0.035], [0.016, 0.05, 0.015], [0, 0, 0], false);
    b.part(sphere(8), b.mat('#ffffff', { emissive: '#ffffff', ei: 0.6, role: 'eye' }), eye, [0.018, 0.022, 0.042], [0.012, 0.012, 0.008], [0, 0, 0], false);
    m.eyes.push(eye);
    b.part(cyl(20), dark, m.head, [-0.12, 0.175, 0.19], [0.075, 0.02, 0.07], [Math.PI / 2 - 0.2, 0, 0], false);
    b.part(sphere(8), gold, m.head, [-0.12, 0.175, 0.205], [0.014, 0.014, 0.01], [0, 0, 0], false);
    // Crête d'écailles sur la nuque
    const ridge = b.mat('#3c7a2c', { rough: 0.6 });
    for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) b.part(cone(5), ridge, m.head, [sx * 0.07, 0.1 - i * 0.09, -0.25 - i * 0.03], [0.035, 0.07, 0.035], [-0.6, 0, 0], false);
    // --- Tricorne à plume ---
    m.hat = b.pivot(m.head, [0, 0.27, -0.02]);
    const hatMat = b.mat('#2e1d16', { rough: 0.7 });
    hatMat.side = THREE.DoubleSide;
    b.part(hemi(24), hatMat, m.hat, [0, -0.02, 0], [0.25, 0.2, 0.25]);
    b.part(cyl(24), hatMat, m.hat, [0, -0.02, 0], [0.3, 0.025, 0.3], [0, 0, 0], false);
    for (const phi of [Math.PI, Math.PI / 3, -Math.PI / 3]) {
      b.part(geo('tricorn', () => flapGeometry()), hatMat, m.hat, [0, 0, 0], [1, 1, 1], [0, phi, 0], false);
      b.part(geo('tricornTrim', () => flapTrim()), gold, m.hat, [0, 0, 0], [1, 1, 1], [0, phi, 0], false);
    }
    // Tête de mort sur le devant
    const bone = b.mat('#f4ecd6', { rough: 0.5 });
    b.part(sphere(12), bone, m.hat, [0, 0.07, 0.25], [0.045, 0.042, 0.02], [0, 0, 0], false);
    for (const sx of [-1, 1]) {
      b.part(sphere(6), dark, m.hat, [sx * 0.016, 0.075, 0.268], [0.011, 0.011, 0.005], [0, 0, 0], false);
      b.part(capsule(), bone, m.hat, [0, 0.03, 0.255], [0.008, 0.03, 0.008], [0, 0, sx * 1.0], false);
    }
    // Plume
    m.plume = b.pivot(m.hat, [-0.22, 0.06, -0.04]);
    const pl = b.mat('#f2ead8', { rough: 0.8 });
    const pl2 = b.mat('#c0392b', { rough: 0.8 });
    for (let i = 0; i < 6; i++) b.part(sphere(10), i % 3 === 2 ? pl2 : pl, m.plume, [-0.04 - i * 0.03, 0.06 + i * 0.07, -0.05 - i * 0.045], [0.045, 0.1, 0.018], [-0.5 - i * 0.12, 0, 0.5 + i * 0.05], false);
    // --- Manteau long galonné ---
    const ts = r.ts, ty = r.torsoY;
    b.part(geo('coatTop', () => new THREE.SphereGeometry(1, 28, 18, Math.PI / 2 + 0.5, TAU - 1.0, 0.25, 2.35)), coat, m.body, [0, ty, 0], [ts[0] * 1.06, ts[1] * 1.04, ts[2] * 1.08]);
    m.cape = b.part(geo('coatSkirt', () => new THREE.CylinderGeometry(0.4, 0.5, 0.42, 28, 1, true, Math.PI / 2 + 0.5, TAU - 1.0)), coat, m.body, [0, ty - ts[1] * 0.62, -0.02], [1, 1, 0.92], [0, 0, 0], false);
    coat.side = THREE.DoubleSide;
    // Galons d'or le long de l'ouverture et boutons
    for (const sx of [-1, 1]) {
      const a = sx * 0.5;
      b.part(capsule(), gold, m.body, [Math.sin(a) * ts[0] * 1.05, ty + 0.05, Math.cos(a) * ts[2] * 1.05], [0.016, 0.17, 0.016], [0.25, 0, sx * -0.05], false);
      for (let k = 0; k < 3; k++) b.part(sphere(8), gold, m.body, [Math.sin(a + sx * 0.12) * ts[0] * 1.07, ty + 0.2 - k * 0.14, Math.cos(a + sx * 0.12) * ts[2] * 1.03], [0.025, 0.025, 0.018], [0, 0, 0], false);
    }
    // Jabot de chemise et baudrier
    for (let k = 0; k < 3; k++) b.part(sphere(10), b.mat('#fff6e2'), m.body, [0, ty + 0.3 - k * 0.07, ts[2] * 0.95 - k * 0.01], [0.07 - k * 0.012, 0.045, 0.04], [0, 0, 0], false);
    b.part(beltTorus(), leather, m.body, [0, ty + 0.04, 0.01], [ts[0] * 1.08, ts[1] * 1.0, 0.9], [0, 0, 0.62], false);
    b.part(box(), gold, m.body, [0.1, ty + 0.13, ts[2] * 1.02], [0.06, 0.06, 0.02], [0, 0, 0.62], false);
    // Ceinture d'or (la touche Midas) avec ceinture de tissu rouge qui pend
    m.belt.scale.set(ts[0] * 1.04, ts[2] * 1.08, 0.8);
    b.part(sphere(10), b.mat('#b3262c', { rough: 0.8 }), m.body, [-0.25, ty - 0.24, 0.2], [0.05, 0.13, 0.03], [0.2, 0, 0.25], false);
    // Manches : revers dorés, griffes
    for (const [p, sx] of [[m.armL, -1], [m.armR, 1]]) {
      b.part(cyl(16), gold, p, [sx * 0.085, -0.31, 0], [0.105, 0.04, 0.105], [0, 0, sx * 0.18], false);
      for (let k = 0; k < 3; k++) b.part(cone(5), tooth, p, [sx * 0.1 + (k - 1) * 0.045, -0.5, 0.06], [0.015, 0.045, 0.015], [Math.PI + 0.4, 0, 0], false);
    }
    // Sabre d'abordage dans la main droite
    m.saber = b.pivot(m.armR, [0.1, -0.42, 0.02]);
    b.part(cyl(10), leather, m.saber, [0, 0, 0], [0.03, 0.16, 0.03], [Math.PI / 2, 0, 0], false);
    b.part(geo('saberGuard', () => new THREE.TorusGeometry(1, 0.22, 8, 20, Math.PI * 1.2)), gold, m.saber, [0.0, -0.03, 0.06], [0.09, 0.09, 0.09], [0, Math.PI / 2, Math.PI * 0.9], false);
    b.part(geo('saberBlade', () => saberGeometry()), b.mat('#d8dee6', { metal: 0.9, rough: 0.2 }), m.saber, [0, 0, 0.08], [1, 1, 1], [0, 0, 0]);
    // --- Jambes : botte à gauche, jambe de bois à droite ---
    m.legL.children[1].scale.set(0.13, 0.1, 0.2);
    b.part(cyl(16), leather, m.legL, [0, -0.2, 0.01], [0.11, 0.2, 0.11], [0, 0, 0], false);
    b.part(cyl(16), b.mat('#5a3a24'), m.legL, [0, -0.1, 0.01], [0.125, 0.035, 0.125], [0, 0, 0], false);
    for (const c of m.legR.children.slice()) c.visible = false;
    const wood = b.mat('#8a5a32', { rough: 0.85 });
    b.part(capsule(), b.mat('#3a2a26'), m.legR, [0, -0.06, 0], [0.1, 0.05, 0.1], [0, 0, 0], false);
    b.part(geo('peg', () => new THREE.CylinderGeometry(0.06, 0.035, 1, 12)), wood, m.legR, [0, -0.25, 0], [1, 0.3, 1]);
    b.part(cyl(12), b.mat('#5a3a24'), m.legR, [0, -0.13, 0], [0.075, 0.03, 0.075], [0, 0, 0], false);
    // --- Queue à écailles, posée au sol ---
    m.tail = b.pivot(m.body, [0, 0.36, -0.3]);
    let px = 0, py = 0, pz = 0;
    for (let i = 0; i < 5; i++) {
      const rr = 0.14 - i * 0.024;
      pz -= 0.13; py -= i < 2 ? 0.08 : 0.02;
      b.part(sphere(14), skin, m.tail, [px, py, pz], [rr, rr * 0.8, rr * 1.4], [0, 0, 0], i === 0);
      b.part(cone(5), ridge, m.tail, [px, py + rr * 0.75, pz], [0.03, 0.06, 0.03], [-0.3, 0, 0], false);
    }
    b.part(cone(10), skin, m.tail, [0, py - 0.01, pz - 0.14], [0.04, 0.16, 0.035], [-Math.PI / 2, 0, 0], false);
    // Ventre clair sous le menton
    b.part(sphere(14), cream, m.head, [0, -0.17, 0.08], [0.18, 0.06, 0.16], [0, 0, 0], false);
  },
  selena(b) {
    const r = baseBody(b, { skin: '#c9b8ff', cloth: '#3d6ef0', torso: [0.36, 0.44, 0.32], head: [0.34, 0.33, 0.32], shoe: '#1c2a6a', legColor: '#1c2a6a' });
    const m = b.m;
    const hatMat = b.mat('#23306e', { rough: 0.6 });
    m.hat = b.pivot(m.head, [0, 0.22, 0]);
    b.part(cyl(24), hatMat, m.hat, [0, 0, 0], [0.55, 0.03, 0.55]);
    const tip = b.part(cone(18), hatMat, m.hat, [0, 0.38, -0.05], [0.28, 0.75, 0.28], [-0.2, 0, 0]);
    tip.castShadow = true;
    // Lune dorée sur le chapeau
    const moon = b.part(torus(), b.mat('#ffd75a', { metal: 1, rough: 0.2, emissive: '#5a3a00', ei: 0.6 }), m.hat, [0, 0.3, 0.22], [0.1, 0.1, 0.1], [0, 0, 0.6], false);
    moon.geometry = geo('moon', () => new THREE.TorusGeometry(1, 0.35, 8, 20, Math.PI * 1.3));
    // Cheveux
    const hairM = b.mat('#f2f4ff', { rough: 0.55 });
    b.part(sphere(24), hairM, m.head, [0, 0.01, -0.01], [0.36, 0.355, 0.34]).geometry = geo('hairback', () => new THREE.SphereGeometry(1, 28, 18, Math.PI * 1.5 - 1.5, 3.0, 0, 2.3));
    b.part(sphere(16), hairM, m.head, [0, 0.2, 0.12], [0.3, 0.12, 0.2], [0.3, 0, 0], false);
    b.part(sphere(16), hairM, m.head, [0, -0.2, -0.16], [0.3, 0.2, 0.2], [0, 0, 0], false);
    // Cape
    m.cape = b.part(cone(16), b.mat('#1c2a6a', { rough: 0.7 }), m.body, [0, 0.62, -0.12], [0.48, 0.85, 0.3]);
    // Robe évasée
    b.part(cone(18), r.cloth, m.body, [0, 0.4, 0], [0.46, 0.62, 0.42]);
    addMouth(b, b.m.head, [0, -0.13, 0.3], 0.065, 0.42);
  },
  rouage(b) {
    const m = b.m;
    const metal = b.mat('#9bb3c6', { metal: 0.8, rough: 0.35 });
    const dark = b.mat('#43566a', { metal: 0.6, rough: 0.4 });
    const r = baseBody(b, { skin: '#9bb3c6', cloth: '#9bb3c6', torso: [0.4, 0.42, 0.36], head: [0.3, 0.3, 0.3], noEyes: true, shoe: '#43566a', legColor: '#43566a', armColor: '#43566a', hand: '#cfa64a' });
    m.torso.visible = false;
    m.headMesh.visible = false;
    b.part(box(), metal, m.body, [0, 0.72, 0], [0.72, 0.7, 0.6]);
    b.part(box(), metal, m.head, [0, 0.02, 0], [0.56, 0.46, 0.5]);
    b.part(box(), dark, m.head, [0, 0.02, 0.24], [0.44, 0.26, 0.05], [0, 0, 0], false);
    const eye = b.mat('#7affd9', { emissive: '#22ffc4', ei: 2.6 });
    m.eyes = [b.pivot(m.head, [0, 0.03, 0.27])];
    b.part(cyl(16), eye, m.eyes[0], [0, 0, 0], [0.1, 0.03, 0.1], [Math.PI / 2, 0, 0], false);
    // Antenne
    m.antenna = b.pivot(m.head, [0, 0.24, 0]);
    b.part(cyl(6), dark, m.antenna, [0, 0.15, 0], [0.025, 0.3, 0.025], [0, 0, 0], false);
    m.bulb = b.part(sphere(10), b.mat('#ff5a7a', { emissive: '#ff2a5a', ei: 2 }), m.antenna, [0, 0.32, 0], [0.07, 0.07, 0.07], [0, 0, 0], false);
    // Clé de remontage dans le dos
    m.key = b.pivot(m.body, [0, 0.8, -0.32]);
    b.part(cyl(6), b.mat('#ffcf4a', { metal: 1, rough: 0.25 }), m.key, [0, 0, -0.08], [0.03, 0.16, 0.03], [Math.PI / 2, 0, 0], false);
    for (const s of [-1, 1]) b.part(torus(), b.mat('#ffcf4a', { metal: 1, rough: 0.25 }), m.key, [s * 0.1, 0, -0.17], [0.08, 0.08, 0.08], [0, Math.PI / 2, 0], false);
    // Rivets
    for (const s of [-1, 1]) b.part(sphere(8), b.mat('#ffcf4a', { metal: 1, rough: 0.25 }), m.body, [s * 0.25, 0.95, 0.31], [0.04, 0.04, 0.04], [0, 0, 0], false);
    void r;
  },
  // ---------- Vrai modèle 3D (essai) ----------
  // ---------- Nouveaux aventuriers ----------
  seraphin(b) {
    const r = baseBody(b, { skin: '#ffe2cc', cloth: '#fbf6ff', torso: [0.38, 0.44, 0.34], head: [0.35, 0.34, 0.33], legColor: '#efe6ff', shoe: '#e8c25a' });
    const m = b.m;
    // Boucles blondes
    const hair = b.mat('#ffe07a', { rough: 0.5 });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 1.6 - Math.PI * 0.3;
      b.part(sphere(14), hair, m.head, [Math.cos(a) * 0.27, 0.2 + Math.sin(a) * 0.06, -0.05 + Math.sin(a + 1) * 0.12], [0.12, 0.11, 0.12], [0, 0, 0], false);
    }
    b.part(sphere(20), hair, m.head, [0, 0.14, -0.08], [0.33, 0.24, 0.3], [0, 0, 0], false);
    // Auréole d'or flottante
    m.halo = b.pivot(m.head, [0, 0.5, -0.02]);
    b.part(beltTorus(), b.mat('#ffd95a', { metal: 1, rough: 0.15, emissive: '#ffb000', ei: 0.9 }), m.halo, [0, 0, 0], [0.24, 0.24, 0.35], [Math.PI / 2 - 0.15, 0, 0], false);
    // Tunique : col doré et pans évasés
    b.part(cone(20), r.cloth, m.body, [0, 0.42, 0], [0.44, 0.56, 0.4]);
    b.part(beltTorus(), b.mat('#ffcf4a', { metal: 1, rough: 0.25 }), m.body, [0, 1.06, 0], [0.24, 0.22, 1], [Math.PI / 2, 0, 0], false);
    // Ailes à plumes
    const feather = b.mat('#ffffff', { rough: 0.6 });
    const tip = b.mat('#ffe9a8', { rough: 0.5 });
    m.wings = [];
    for (const s of [-1, 1]) {
      const w = b.pivot(m.body, [s * 0.12, 0.92, -0.3]);
      for (let i = 0; i < 4; i++) {
        b.part(sphere(14), i === 3 ? tip : feather, w, [s * (0.16 + i * 0.13), 0.06 - i * 0.07, -0.02], [0.17 - i * 0.02, 0.07, 0.3 - i * 0.04], [0.2, 0, s * (0.3 + i * 0.12)]);
      }
      w.userData.side = s;
      m.wings.push(w);
    }
    addMouth(b, b.m.head, [0, -0.13, 0.31], 0.07, 0.42);
  },
  ombrax(b) {
    const r = baseBody(b, { skin: '#e2403e', cloth: '#2a1a2e', torso: [0.4, 0.42, 0.36], head: [0.36, 0.34, 0.34], legColor: '#2a1a2e', shoe: '#1a0e12', eyeH: 0.13 });
    const m = b.m;
    // Sourcils méchants mais rigolos
    for (const s of [-1, 1]) b.part(box(), b.mat('#4a0a14'), m.head, [s * 0.13, 0.17, 0.3], [0.13, 0.03, 0.03], [0, 0, s * -0.35], false);
    // Petites cornes recourbées
    const horn = b.mat('#fff0d0', { rough: 0.35 });
    for (const s of [-1, 1]) {
      const h = b.pivot(m.head, [s * 0.2, 0.25, 0]);
      b.part(cone(12), horn, h, [0, 0.1, 0], [0.07, 0.24, 0.07], [0, 0, s * -0.35]);
      b.part(cone(10), horn, h, [s * 0.07, 0.26, 0], [0.04, 0.12, 0.04], [0, 0, s * -1.1], false);
    }
    // Sourire pointu
    b.part(box(), b.mat('#4a0a14'), m.head, [0, -0.12, 0.31], [0.16, 0.035, 0.03], [0, 0, 0], false);
    for (const s of [-1, 1]) b.part(cone(4), b.mat('#ffffff'), m.head, [s * 0.05, -0.14, 0.32], [0.022, 0.05, 0.02], [Math.PI, 0, 0], false);
    // Gilet sombre à boutons d'or
    for (let i = 0; i < 2; i++) b.part(sphere(8), b.mat('#ffcf4a', { metal: 1, rough: 0.2 }), m.body, [0, 0.66 + i * 0.16, 0.35], [0.04, 0.04, 0.04], [0, 0, 0], false);
    // Queue terminée en flèche
    m.tail = b.pivot(m.body, [0, 0.45, -0.32]);
    const tailMat = b.mat('#e2403e');
    b.part(capsule(), tailMat, m.tail, [0, -0.05, -0.18], [0.04, 0.16, 0.04], [-1.2, 0, 0], false);
    b.part(capsule(), tailMat, m.tail, [0, 0.12, -0.4], [0.04, 0.12, 0.04], [-0.4, 0, 0], false);
    b.part(cone(4), b.mat('#2a1a2e'), m.tail, [0, 0.3, -0.46], [0.09, 0.16, 0.04], [0, 0, 0]);
    // Petites ailes de chauve-souris
    const wingM = b.mat('#3a1a3e', { rough: 0.6 });
    m.wings = [];
    for (const s of [-1, 1]) {
      const w = b.pivot(m.body, [s * 0.15, 0.95, -0.3]);
      for (let i = 0; i < 3; i++) b.part(cone(3), wingM, w, [s * (0.12 + i * 0.1), 0.05 - i * 0.04, 0], [0.09, 0.28 - i * 0.04, 0.02], [0, 0, s * (1.2 + i * 0.35)]);
      w.userData.side = s;
      m.wings.push(w);
    }
  },
  bambou(b) {
    const r = baseBody(b, { skin: '#fbfbf6', cloth: '#fbfbf6', torsoSkin: true, torso: [0.46, 0.46, 0.42], head: [0.38, 0.35, 0.35], legColor: '#1e1e24', shoe: '#1e1e24', armColor: '#1e1e24', hand: '#1e1e24', armR: 0.11 });
    const m = b.m;
    const black = b.mat('#1e1e24', { rough: 0.7 });
    // Oreilles rondes et taches autour des yeux
    for (const s of [-1, 1]) b.part(sphere(14), black, m.head, [s * 0.26, 0.26, -0.02], [0.11, 0.11, 0.07]);
    for (const s of [-1, 1]) b.part(sphere(14), black, m.head, [s * 0.13, 0.03, 0.27], [0.1, 0.12, 0.06], [0, 0, s * -0.5], false);
    for (const e of m.eyes) { e.position.z = 0.32; e.scale.setScalar(0.8); }
    b.part(sphere(10), black, m.head, [0, -0.08, 0.34], [0.05, 0.035, 0.03], [0, 0, 0], false);
    // Épaules noires (comme une veste naturelle)
    b.part(beltTorus(), black, m.body, [0, 1.0, 0], [0.32, 0.28, 3.2], [Math.PI / 2, 0, 0], false);
    // Bandeau vert et bâton de bambou sur le dos
    b.part(beltTorus(), b.mat('#4cbf5a'), m.head, [0, 0.16, 0], [0.37, 0.355, 0.9], [Math.PI / 2 - 0.1, 0, 0], false);
    const st = b.pivot(m.body, [0, 0.85, -0.42]);
    st.rotation.set(0, 0, -0.6);
    const bam = b.mat('#7fd06a', { rough: 0.45 });
    b.part(cyl(10), bam, st, [0, 0, 0], [0.045, 1.2, 0.045], [0, 0, 0], false);
    for (let i = -2; i <= 2; i++) b.part(cyl(10), b.mat('#4e9a40'), st, [0, i * 0.24, 0], [0.052, 0.03, 0.052], [0, 0, 0], false);
    b.part(cone(6), bam, st, [0.08, 0.45, 0], [0.04, 0.16, 0.01], [0, 0, -0.9], false);
    void r;
    addMouth(b, b.m.head, [0, -0.17, 0.315], 0.065, 0.5);
  },
  gorgo(b) {
    const r = baseBody(b, { skin: '#4a4048', cloth: '#4a4048', torsoSkin: true, torso: [0.56, 0.52, 0.46], torsoY: 0.74, head: [0.34, 0.33, 0.33], headY: 1.38, armR: 0.15, legColor: '#4a4048', shoe: '#2a2228', eyeY: 0.08 });
    const m = b.m;
    const face = b.mat('#a8918a', { rough: 0.7 });
    // Visage clair, gros museau, arcade marquée
    b.part(sphere(20), face, m.head, [0, -0.02, 0.17], [0.27, 0.25, 0.2], [0, 0, 0], false);
    b.part(sphere(16), face, m.head, [0, -0.13, 0.27], [0.2, 0.12, 0.13], [0, 0, 0], false);
    for (const s of [-1, 1]) b.part(sphere(8), b.mat('#2a2228'), m.head, [s * 0.05, -0.09, 0.39], [0.025, 0.02, 0.02], [0, 0, 0], false);
    b.part(box(), r.skin, m.head, [0, 0.16, 0.26], [0.42, 0.07, 0.12], [0.3, 0, 0], false);
    for (const e of m.eyes) e.position.z = 0.33;
    // Torse clair
    b.part(sphere(20), face, m.body, [0, 0.8, 0.22], [0.36, 0.36, 0.26], [0, 0, 0], false);
    // Gros bras et mains
    for (const p of [m.armL, m.armR]) { p.children[0].scale.set(0.16, 0.24, 0.16); p.children[0].position.y = -0.24; p.children[1].scale.setScalar(0.18); p.children[1].position.y = -0.55; }
    // Collier d'or et médaillon
    b.part(beltTorus(), b.mat('#ffcf4a', { metal: 1, rough: 0.2 }), m.body, [0, 1.12, 0.06], [0.3, 0.27, 0.8], [Math.PI / 2 - 0.35, 0, 0], false);
    b.part(cyl(20), b.mat('#ffcf4a', { metal: 1, rough: 0.2 }), m.body, [0, 0.98, 0.42], [0.09, 0.025, 0.09], [Math.PI / 2 - 0.35, 0, 0], false);
    addMouth(b, b.m.head, [0, -0.19, 0.37], 0.1, 0.55);
  },
  nanou(b) {
    const r = baseBody(b, { skin: '#ffe14a', cloth: '#ffe14a', torso: [0.3, 0.3, 0.3], head: [0.3, 0.3, 0.3], legColor: '#5a3a1a', shoe: '#ff4d6d', armColor: '#5a3a1a', hand: '#ffffff', armR: 0.05, eyeY: 0.0 });
    const m = b.m;
    m.torso.visible = false;
    m.headMesh.visible = false;
    m.belt.visible = false;
    // Le corps est une banane courbée (tube effilé aux deux bouts)
    const g = geo('banana', () => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.12, -0.05, -0.05), new THREE.Vector3(0.0, 0.35, 0.04), new THREE.Vector3(-0.02, 0.8, 0.06), new THREE.Vector3(0.06, 1.25, 0.0), new THREE.Vector3(0.2, 1.55, -0.12),
      ]);
      const tg = new THREE.TubeGeometry(curve, 40, 1, 18, false);
      const pos = tg.attributes.position;
      const pt = new THREE.Vector3(), v = new THREE.Vector3();
      for (let i = 0; i <= 40; i++) {
        const t = i / 40;
        curve.getPointAt(t, pt);
        const rad = 0.06 + 0.26 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.7);
        for (let j = 0; j <= 18; j++) {
          const k = i * 19 + j;
          v.fromBufferAttribute(pos, k).sub(pt).multiplyScalar(rad).add(pt);
          pos.setXYZ(k, v.x, v.y, v.z);
        }
      }
      tg.computeVertexNormals();
      return tg;
    });
    m.banana = b.part(g, r.skin, m.body, [0, 0.1, 0], [1, 1, 1]);
    // Bouts bruns et petite tige
    const brown = b.mat('#6a4420', { rough: 0.7 });
    b.part(sphere(10), brown, m.body, [0.12, 0.06, -0.05], [0.06, 0.05, 0.06], [0, 0, 0], false);
    b.part(cyl(8), brown, m.body, [0.24, 1.72, -0.15], [0.04, 0.18, 0.04], [0.4, 0, -0.6], false);
    // Taches de mûrissement
    for (const [x, y, z] of [[0.24, 0.55, 0.12], [-0.25, 0.9, 0.05], [0.2, 1.2, -0.12]]) b.part(sphere(8), brown, m.body, [x, y, z], [0.03, 0.04, 0.02], [0, 0, 0], false);
    // Visage sur la banane
    m.head.position.set(0, 1.0, 0.16);
    for (const e of m.eyes) e.position.z = 0.2;
    b.part(beltTorus(), b.mat('#6a2a1a'), m.head, [0, -0.16, 0.22], [0.08, 0.06, 0.6], [0.3, 0, Math.PI], false).geometry = geo('smile', () => new THREE.TorusGeometry(1, 0.18, 8, 16, Math.PI));
    // Bras et jambes plus haut sur le fruit
    m.armL.position.set(-0.3, 0.75, 0.05);
    m.armR.position.set(0.3, 0.75, 0.05);
    void r;
  },
  moutardo(b) {
    const r = baseBody(b, { skin: '#d9633a', cloth: '#e8b06a', torso: [0.3, 0.3, 0.3], head: [0.3, 0.3, 0.3], legColor: '#d9633a', shoe: '#3a2a6a', armColor: '#d9633a', hand: '#ffffff', eyeY: 0.02 });
    const m = b.m;
    m.torso.visible = false;
    m.headMesh.visible = false;
    m.belt.visible = false;
    // Pain : deux moitiés de chaque côté, saucisse au milieu, debout
    const bun = b.mat('#e8a65a', { rough: 0.6 });
    const bunTop = b.mat('#c97a34', { rough: 0.5 });
    for (const s of [-1, 1]) {
      b.part(capsule(), bun, m.body, [s * 0.2, 0.82, 0], [0.2, 0.42, 0.3], [0, 0, s * 0.04]);
      b.part(capsule(), bunTop, m.body, [s * 0.27, 0.82, 0], [0.13, 0.4, 0.26], [0, 0, s * 0.04], false);
    }
    m.sausage = b.part(capsule(), r.skin, m.body, [0, 0.9, 0.04], [0.2, 0.5, 0.2]);
    b.part(sphere(10), b.mat('#b04a2a'), m.body, [0, 1.55, 0.04], [0.08, 0.05, 0.08], [0, 0, 0], false);
    // Moutarde en zigzag sur le devant
    const mus = b.mat('#ffd21a', { rough: 0.35 });
    const pts = [];
    for (let i = 0; i <= 8; i++) pts.push(new THREE.Vector3(i % 2 ? 0.1 : -0.1, 0.45 + i * 0.1, 0.235 - Math.abs(i - 4) * 0.004));
    b.part(geo('mustard', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.03, 8)), mus, m.body, [0, 0, 0], [1, 1, 1], [0, 0, 0], false);
    // Visage sur la saucisse
    m.head.position.set(0, 1.22, 0.1);
    for (const e of m.eyes) e.position.z = 0.15;
    b.part(beltTorus(), b.mat('#5a1a0a'), m.head, [0, -0.13, 0.17], [0.07, 0.05, 0.6], [0.2, 0, Math.PI], false).geometry = geo('smile', () => new THREE.TorusGeometry(1, 0.18, 8, 16, Math.PI));
    // Petite toque de chef dorée
    m.hat = b.pivot(m.head, [0, 0.4, -0.04]);
    b.part(cyl(16), b.mat('#ffffff'), m.hat, [0, 0, 0], [0.13, 0.12, 0.13]);
    b.part(sphere(14), b.mat('#ffffff'), m.hat, [0, 0.12, 0], [0.18, 0.11, 0.18]);
    m.armL.position.set(-0.4, 0.95, 0.02);
    m.armR.position.set(0.4, 0.95, 0.02);
  },

};

export class CharacterModel {
  constructor(def, skin = null) {
    this.def = def;
    this.mats = [];
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    const b = new Builder(this);
    // Vrai modèle 3D s'il est chargé, sinon le modèle en formes simples.
    this.asset = !!MODELS[def.id];
    if (this.asset) buildAsset(b, def.id);
    else (BUILDERS[def.id] || BUILDERS.orso)(b);
    this.base = this.mats.map((m) => ({ ...m.userData.orig, color: m.userData.orig.color.clone(), emissive: m.userData.orig.emissive.clone() }));
    // Étoiles d'étourdissement
    this.stars = new THREE.Group();
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(star(), starMat);
      s.scale.setScalar(0.09);
      this.stars.add(s);
    }
    this.stars.visible = false;
    this.root.add(this.stars);

    this.phase = 0;
    this.t = nativeRandom() * 10;
    this.squash = 0;
    this.squashV = 0;
    this.gold = 0;
    this.goldTarget = 0;
    this.flash = 0;
    this.blinkT = 2 + nativeRandom() * 3;
    this.swingT = 0;
    this.lean = 0;
    this.airK = 0;
    this.carryK = 0;
    this.headLook = 0;
    // Hauteur du sommet de la tête (chapeaux compris) pour poser les accessoires.
    this.root.updateMatrixWorld(true);
    const hb = new THREE.Box3().setFromObject(this.head);
    this.headTop = Math.min(0.9, hb.max.y - this.head.getWorldPosition(new THREE.Vector3()).y - 0.05);
    this.headTop0 = this.headTop;
    this.headOff = new THREE.Vector3();
    if (skin && skin !== 'base') this.setSkin(skin);
  }

  // Repères du joueur en jeu : anneau au sol, et contour coloré pour un humain.
  setPlayer(color, human) {
    if (this.ring) this.ring.removeFromParent();
    this.ring = groundRing(color, human);
    this.root.add(this.ring);
    this.lineColor = human ? color : null;
    if (this.outline) this.outline.material = skinnedOutlineMat(this.lineColor);
    if (this.headwear) this.headwear.setOutline(hatOutlineMat(this.lineColor, this.headwear.scale));
  }

  // Vu de près (podium) : contour sombre d'origine, sans anneau.
  clearPlayer() {
    if (this.ring) { this.ring.removeFromParent(); this.ring = null; }
    this.lineColor = null;
    if (this.outline) this.outline.material = skinnedOutlineMat();
    if (this.headwear) this.headwear.setOutline(hatOutlineMat(null, this.headwear.scale));
  }

  // Chapeau (hats.js) : suit l'os de la tête, donc toutes les animations.
  setHat(id) {
    const def = hatById(id);
    if ((this.headwear ? this.headwear.def.id : '') === (def ? def.id : '')) return;
    if (this.headwear) { this.headwear.dispose(); this.headwear = null; }
    if (this.skull) { this.skull.removeFromParent(); this.skull.material.dispose(); this.skull = null; }
    const A = this.asset ? assetCache[this.def.id] : null, meshes = A ? [this.assetMesh, this.outline] : [];
    this.headTop = this.headTop0; this.headOff.set(0, 0, 0);
    if (!def) { for (const m of meshes) m.geometry = A.g; return; }
    const H = A && A.bones && HEADS[this.def.id];
    // Formes simples (modèles pas chargés) : posé au sommet de la tête.
    const perch = def.pose === 'pose' || !H;
    const c = H ? (perch ? [H.c[0], H.top, H.c[2]] : H.c) : [0, this.headTop0 - 0.2, 0];
    const s = (H ? (perch ? H.tk : H.r) : 0.36) * (def.k || 1);
    const hat = (this.headwear = new HatModel(def.id, s, hatOutlineMat(this.lineColor || null, s)));
    hat.y = c[1]; hat.tilt = H && !perch ? H.t : 0;
    hat.group.position.set(c[0], c[1], c[2]); hat.group.rotation.x = hat.tilt; hat.group.scale.setScalar(s);
    this.head.add(hat.group);
    this.headTop = c[1] + def.top * s; this.headOff.set(c[0], 0, c[2] + Math.sin(hat.tilt) * def.top * s);
    if (H) {
      const g = headGeometry(this.def.id, A.g, A.bones[2].p, def, this.headTop);
      for (const m of meshes) m.geometry = g;
      if (H.cap && (!perch || H.bare)) {
        const k = H.r * 0.97 * (perch || def.open ? H.cap.k || 1 : 1);
        this.skull = new THREE.Mesh(capGeometry(!!H.cap.hair), new THREE.MeshStandardMaterial({ roughness: 0.8 }));
        this.skull.position.set(H.c[0], H.c[1] + (perch || def.open ? H.cap.y || 0 : 0), H.c[2]); this.skull.rotation.x = H.t; this.skull.scale.set(k, k * 0.9, k);
        const line = new THREE.Mesh(this.skull.geometry, hatOutlineMat(null, k)); line.userData.sharedMat = true; this.skull.add(line);
        this.skull.castShadow = true;
        this.head.add(this.skull);
      }
    }
    this.tintCap();
    this._applyGold();
  }

  tintCap() {
    if (!this.skull) return;
    const H = HEADS[this.def.id].cap, look = lookOf(this.skin), z = look && H.zone && look[H.zone];
    paintCap(this.skull.material, look, this.bodyMat);
    this.capColor = new THREE.Color(z ? (z.p && !look.pc ? look.tone || PAT_TONE[look.pat] : z.c || z) : H.c);
  }

  dispose() {
    this.mats.forEach((m) => m.dispose());
    if (this.headwear) this.headwear.dispose();
    if (this.aura) this.aura.dispose();
    if (this.skull) this.skull.material.dispose();
  }

  // Tenue : vraie matière (texture, reflets, lueur) sur les tissus et
  // accessoires, peau teintée, et un accessoire qui change la silhouette.
  // Les yeux et la ceinture d'or ne changent pas.
  // outfit : « couleur » ou « couleur+chapeau ».
  setSkin(outfit) {
    const id = splitOutfit(outfit);
    this.outfit = outfit;
    this._setColor(id.skin);
    this.setHat(id.hat);
    this.tintCap();
    this._applyGold();
  }

  _setColor(id) {
    let sk = skinById(id);
    if (sk.char && sk.char !== this.def.id) sk = skinById('base'); // couleur d'un autre perso
    this.skin = sk.id;
    const aura = (lookOf(sk.id) || {}).aura || '';
    if ((this.aura ? this.aura.kind : '') !== aura) {
      if (this.aura) this.aura.dispose();
      this.aura = aura ? new Aura(aura) : null;
      if (aura) this.root.add(this.aura.group);
    }
    // Vrais modèles : couleurs, matières et motifs par zones (looks.js).
    if (this.bodyMat) { paintAsset(this.bodyMat, this.def.id, lookOf(sk.id), vivid); return; }
    const look = SKIN_LOOKS[sk.id] || (sk.look && { tint: sk.look });
    if (this.skinAcc) { this.head.remove(this.skinAcc.group); this.skinAcc.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); this.skinAcc = null; }
    const hsl = {};
    this.mats.forEach((m, i) => {
      const o = this.base[i];
      const u = (m.userData.orig = { ...o, color: o.color.clone(), emissive: o.emissive.clone() });
      m.map = m.userData.baseMap || null; m.emissiveMap = null; m.transparent = false; m.opacity = 1; m.flatShading = false; m.depthWrite = true;
      m.userData.pulse = false;
      m.needsUpdate = true;
      const role = m.userData.role;
      if (!look || role === 'eye' || role === 'gold') return;
      o.color.getHSL(hsl);
      if (hsl.l < 0.09) return; // détails très sombres (bouche, nez)
      if (look.tint) { const z = look.tint[role === 'skin' ? 'A' : 'B']; if (z) u.color.set(z.c || z); return; }
      if (role === 'skin') {
        u.color.set(look.face);
        u.metal = look.faceMetal ?? 0.05; u.rough = 0.5;
        if (look.ghost) { m.transparent = true; m.opacity = 0.82; }
        return;
      }
      // Garde les nuances d'origine : parties claires plus claires.
      const k = 0.72 + hsl.l * 0.55;
      u.color.setRGB(k, k, k);
      m.map = getTex(look.map);
      u.metal = look.metal; u.rough = look.rough;
      if (look.emap) { m.emissiveMap = getTex(look.emap); u.emissive = new THREE.Color('#ffffff'); u.ei = look.ei; }
      else if (look.emissive) { u.emissive = new THREE.Color(look.emissive); u.ei = look.ei; }
      if (look.ghost) { m.transparent = true; m.opacity = 0.72; m.depthWrite = false; }
      if (look.flat) m.flatShading = true;
      m.userData.pulse = !!look.pulse;
    });
    if (look && look.acc) {
      this.skinAcc = buildAccessory(look.acc, this.headTop ?? 0.36);
      this.head.add(this.skinAcc.group);
    }
    this._applyGold();
  }

  setGold(target, instant = false) {
    this.goldTarget = target;
    if (instant) { this.gold = target; this._applyGold(); }
  }

  _applyGold() {
    const k = this.gold;
    const f = this.flash;
    if (this.bodyMat && this.bodyMat.userData.paint) this.bodyMat.userData.paint.uFade.value = 1 - Math.min(1, k * 2);
    if (this.headwear) this.headwear.setGold(k, f);
    if (this.skull && this.capColor) { this.skull.material.color.copy(this.capColor).lerp(GOLD, k); this.skull.material.metalness = k; this.skull.material.emissive.setRGB(f, f, f); }
    for (const m of this.mats) {
      const o = m.userData.orig;
      m.color.copy(o.color).lerp(GOLD, k);
      m.metalness = lerp(o.metal, 1, k);
      m.roughness = lerp(o.rough, 0.2, k);
      m.emissive.copy(o.emissive).multiplyScalar(1 - k);
      m.emissiveIntensity = o.ei;
      // Matière texturée : en statue d'or, la texture s'efface.
      if (m.userData.baseMap) { const want = k > 0.5 ? null : m.userData.skinMap || m.userData.baseMap; if (m.map !== want) { m.map = want; m.needsUpdate = true; } }
      if (f > 0) { m.emissive.setRGB(f, f, f); m.emissiveIntensity = 1; }
    }
  }

  hitFlash() { this.flash = 1; }
  land(power = 1) { this.squashV -= 6 * power; }
  swing() { this.swingT = 0.28; }

  // s : { speed, air, vy, stun, dash, carry, dive, victory, statue, dt }
  update(dt, s = {}) {
    this.t += dt;
    const body = this.body;
    if (this.gold !== this.goldTarget || this.flash > 0) {
      this.gold = damp(this.gold, this.goldTarget, 3.2, dt);
      if (Math.abs(this.gold - this.goldTarget) < 0.01) this.gold = this.goldTarget;
      this.flash = Math.max(0, this.flash - dt * 6);
      this._applyGold();
    }
    // Accessoires animés et lave qui pulse
    if (this.skinAcc) for (const a of this.skinAcc.anim) {
      if (a.spin) a.o.rotation.y += a.spin * dt;
      if (a.bob) a.o.position.y += Math.sin(this.t * 3) * a.bob * dt * 3;
      if (a.flick) a.o.children.forEach((c, i) => { c.scale.y = 0.8 + 0.35 * Math.abs(Math.sin(this.t * 9 + i * 1.7)); });
    }
    const pu = this.bodyMat && this.bodyMat.userData.look && this.bodyMat.userData.look.pulse;
    if (this.bodyMat && this.bodyMat.userData.paint && !s.statue) this.bodyMat.userData.paint.uTime.value = this.t;
    if (this.aura) this.aura.update(dt, s.statue || this.gold > 0.5, this.airK);
    if (pu) this.bodyMat.userData.paint.uPulse.value = 0.8 + 0.3 * Math.sin(this.t * 3);
    if (this.skin === 'lave' && this.gold < 0.5) for (const m of this.mats) if (m.userData.pulse) m.emissiveIntensity = m.userData.orig.ei * (0.75 + 0.35 * Math.sin(this.t * 3));
    if (this.headwear) this.headwear.update(dt, { frozen: s.statue, speed: s.speed || 0 });
    // Ressort de squash & stretch
    this.squashV += (-this.squash * 220 - this.squashV * 14) * dt;
    this.squash += this.squashV * dt;
    if (s.statue) {
      // Une statue d'or reste figée dans sa dernière pose.
      this.stars.visible = false;
      body.scale.set(1, 1, 1);
      return;
    }
    const sq = clamp(this.squash, -0.35, 0.35);
    body.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5);

    const speed = s.speed || 0;
    this.phase += dt * (6 + speed * 9) * Math.min(1, speed * 1.6);
    this.airK = damp(this.airK, s.air ? 1 : 0, 14, dt);
    this.carryK = damp(this.carryK, s.carry ? 1 : 0, 14, dt);
    const targetLean = s.dash || s.dive ? 0.55 : speed * 0.18;
    this.lean = damp(this.lean, targetLean, 12, dt);

    const sw = Math.sin(this.phase);
    const run = Math.min(1, speed) * (1 - this.airK);
    body.position.y = Math.abs(Math.sin(this.phase)) * 0.09 * run + Math.sin(this.t * 2.2) * 0.012;
    body.rotation.x = this.lean;
    body.rotation.z = 0;
    body.rotation.y = 0;
    body.position.x = 0;
    if (!this.rigBones) {
      this.legL.rotation.x = sw * 0.9 * run - this.airK * 0.7;
      this.legR.rotation.x = -sw * 0.9 * run - this.airK * 0.3;
    }
    let aL = -sw * 0.8 * run - this.airK * 2.2;
    let aR = sw * 0.8 * run - this.airK * 2.2;
    let zL = 0.12 + this.airK * 0.5;
    let zR = -0.12 - this.airK * 0.5;
    if (s.dash || s.dive) { aL = 1.1; aR = 1.1; }
    if (this.carryK > 0.01) {
      aL = lerp(aL, -2.9, this.carryK); aR = lerp(aR, -2.9, this.carryK);
      zL = lerp(zL, -0.25, this.carryK); zR = lerp(zR, 0.25, this.carryK);
    }
    if (this.swingT > 0) {
      this.swingT -= dt;
      const k = 1 - this.swingT / 0.28;
      aR = lerp(-2.2, 1.4, Math.min(1, k * 1.6));
      body.rotation.y = Math.sin(k * Math.PI) * -0.6;
    }
    if (!this.rigBones) {
      this.armL.rotation.set(aL, 0, zL);
      this.armR.rotation.set(aR, 0, zR);
      this.head.rotation.set(-this.lean * 0.5, 0, 0);
    }
    if (this.tail) this.tail.rotation.y = Math.sin(this.t * 6) * 0.3 * (0.4 + run);
    if (this.cape) this.cape.rotation.x = 0.1 + run * 0.35;
    if (this.antenna) this.antenna.rotation.z = Math.sin(this.t * 9) * 0.15 * (0.3 + run);
    if (this.key) this.key.rotation.z += dt * 3;
    if (this.wings) for (const w of this.wings) w.rotation.y = w.userData.side * (0.55 + Math.sin(this.t * (5 + run * 8)) * (0.15 + this.airK * 0.3));
    if (this.halo) { this.halo.position.y = 0.5 + Math.sin(this.t * 2.5) * 0.03; this.halo.rotation.y += dt * 0.8; }

    // Clignement des yeux
    this.blinkT -= dt;
    const blink = this.blinkT < 0.1;
    if (this.blinkT < 0) this.blinkT = 2 + nativeRandom() * 3.5;
    for (const e of this.eyes) e.scale.y = blink ? 0.1 : 1;

    // Étourdi : étoiles qui tournent autour de la tête
    if (s.stun) {
      this.stars.visible = true;
      const hy = this.head.position.y + (this.headBase || 0) + 0.55;
      this.stars.children.forEach((st, i) => {
        const a = this.t * 7 + (i / 3) * TAU;
        const sr = this.headwear ? 0.6 : 0.38; // plus large autour d'un chapeau
        st.position.set(Math.cos(a) * sr, hy + Math.sin(this.t * 5 + i) * 0.05, Math.sin(a) * sr);
        st.rotation.y = a;
      });
      body.rotation.z = Math.sin(this.t * 14) * 0.12;
    } else this.stars.visible = false;

    if (this.rigBones) { poseRig(this, dt, s, { run, airK: this.airK, carryK: this.carryK, lean: this.lean, phase: this.phase }); return; }
    if (s.defeat != null) this._defeat(s.defeat);
    else if (s.victory != null) this._victory(s.victory);
    // Vrais modèles : un seul bloc sculpté, sans coude ni genou. Des gestes plus
    // retenus évitent que la peau s'étire entre le bras et le corps.
    if (this.asset) {
      // Certains modèles (cape, robe, objet tenu contre le corps) bougent encore moins.
      const R = MODELS[this.def.id], ka = R.arms ?? 0.5, kl = R.legs ?? 0.75;
      for (const a of [this.armL, this.armR]) { a.rotation.x *= ka; a.rotation.y *= ka; a.rotation.z *= ka; }
      for (const l of [this.legL, this.legR]) { l.rotation.x *= kl; l.rotation.z *= kl; }
    }
  }

  // Réactions de perdant, pour rire un peu sur le podium.
  _defeat(t) {
    const body = this.body;
    let h = 0;
    for (const ch of this.def.id) h += ch.charCodeAt(0);
    switch (h % 3) {
      case 0: { // Boude : bras croisés, tête basse, gros soupir
        const sigh = Math.max(0, Math.sin(t * 1.4)) ** 4;
        body.rotation.x = 0.18 + sigh * 0.12;
        body.position.y = -sigh * 0.06;
        this.armL.rotation.set(-1.2, 0, -1.1); this.armR.rotation.set(-1.2, 0, 1.1);
        this.head.rotation.x = 0.35 + sigh * 0.15;
        this.head.rotation.y = Math.sin(t * 0.7) * 0.4;
        break;
      }
      case 1: { // Trépigne : tape du pied et secoue les poings
        const st = Math.abs(Math.sin(t * 9));
        this.legL.rotation.x = -st * 0.6; this.legR.rotation.x = 0;
        body.position.y = st * 0.05;
        this.armL.rotation.set(-0.3 - st * 0.5, 0, 0.5); this.armR.rotation.set(-0.3 - (1 - st) * 0.5, 0, -0.5);
        this.head.rotation.x = -0.15;
        body.rotation.z = Math.sin(t * 9) * 0.06;
        break;
      }
      default: { // Désespoir : mains sur la tête, genoux qui flanchent
        const w = Math.sin(t * 3);
        body.rotation.x = 0.1;
        body.position.y = -0.08 - Math.abs(w) * 0.05;
        body.rotation.z = w * 0.1;
        this.armL.rotation.set(-2.6, 0, -0.5); this.armR.rotation.set(-2.6, 0, 0.5);
        this.head.rotation.x = -0.25 + Math.abs(w) * 0.1;
      }
    }
  }

  _victory(t) {
    const body = this.body;
    const bounce = Math.abs(Math.sin(t * 5));
    // Chaque aventurier a sa propre célébration (les doublons ont la leur).
    let pose = VICTORY_OF[this.def.id] || this.def.victory;
    // Vrais modèles : pas de roulade ni de vol allongé (le corps sculpté se lit mal à plat).
    if (this.asset && ['roll', 'float', 'backflip', 'spin'].includes(pose)) pose = 'hop';
    switch (pose) {
      case 'devil': // Ombrax : plane, bras écartés, queue qui fouette
        body.position.y = 0.35 + Math.sin(t * 4) * 0.12;
        body.rotation.y = Math.sin(t * 1.5) * 0.6;
        this.armL.rotation.set(-0.4, 0, 1.6 + Math.sin(t * 8) * 0.15);
        this.armR.rotation.set(-0.4, 0, -1.6 - Math.sin(t * 8) * 0.15);
        if (this.tail) this.tail.rotation.y = Math.sin(t * 12) * 0.7;
        break;
      case 'chest': { // Gorgo : se frappe le torse
        const k = Math.sin(t * 12);
        body.position.y = Math.max(0, Math.sin(t * 3)) * 0.15;
        this.armL.rotation.set(-1.0 - Math.max(0, k) * 0.5, 0, -0.25);
        this.armR.rotation.set(-1.0 - Math.max(0, -k) * 0.5, 0, 0.25);
        this.head.rotation.x = -0.3;
        break;
      }
      case 'pinch': // JL Crabs : pinces qui claquent au-dessus de la tête
        body.position.y = bounce * 0.15;
        this.armL.rotation.set(-2.7, 0, 0.35 + Math.sin(t * 16) * 0.25);
        this.armR.rotation.set(-2.7, 0, -0.35 - Math.sin(t * 16) * 0.25);
        body.rotation.z = Math.sin(t * 4) * 0.12;
        break;
      case 'roll': { // Bambou : roulade avant
        const c = (t % 2) / 2, k = clamp((c - 0.1) / 0.6, 0, 1);
        body.rotation.x = k * TAU;
        body.position.y = Math.sin(k * Math.PI) * 0.5;
        this.armL.rotation.set(-1.2, 0, 0.4); this.armR.rotation.set(-1.2, 0, -0.4);
        break;
      }
      case 'wiggle': // Nanou : se trémousse
        body.rotation.z = Math.sin(t * 14) * 0.25;
        body.position.y = bounce * 0.2;
        this.squash = Math.sin(t * 10) * 0.08;
        this.armL.rotation.set(-2.4, 0, 0.6 + Math.sin(t * 14) * 0.3); this.armR.rotation.set(-2.4, 0, -0.6 + Math.sin(t * 14) * 0.3);
        break;
      case 'squirt': // Moutardo : lève le bras et s'arrose de moutarde
        body.rotation.x = -0.25 + Math.sin(t * 6) * 0.05;
        this.armR.rotation.set(-2.9, 0, -0.3);
        this.armL.rotation.set(-0.8 + Math.sin(t * 6) * 0.4, 0, 0.6);
        body.position.y = bounce * 0.1;
        break;
      case 'ascend': // Séraphin : s'élève en tournant, bras ouverts
        body.position.y = 0.7 + Math.sin(t * 2) * 0.2;
        body.rotation.y = Math.sin(t * 1.2) * 0.8;
        this.armL.rotation.set(-2.2, 0, 1.0); this.armR.rotation.set(-2.2, 0, -1.0);
        this.legL.rotation.x = 0.3; this.legR.rotation.x = -0.2;
        break;
      case 'flex':
        body.position.y = bounce * 0.2;
        this.armL.rotation.set(-1.6, 0, 1.2 + Math.sin(t * 10) * 0.2);
        this.armR.rotation.set(-1.6, 0, -1.2 - Math.sin(t * 10) * 0.2);
        break;
      case 'backflip': {
        const c = (t % 1.6) / 1.6;
        const k = clamp((c - 0.2) / 0.6, 0, 1);
        body.position.y = Math.sin(k * Math.PI) * 1.4;
        body.rotation.x = -k * TAU;
        this.armL.rotation.set(-2.8, 0, 0.3); this.armR.rotation.set(-2.8, 0, -0.3);
        break;
      }
      case 'bow': {
        const c = (t % 2.2) / 2.2;
        const k = Math.sin(clamp(c * 1.6, 0, 1) * Math.PI);
        body.rotation.x = k * 0.7;
        this.armR.rotation.set(-0.5 - k * 1.2, 0, -0.6);
        this.armL.rotation.set(0.6, 0, 0.6);
        if (this.headwear) this.headwear.position.y = 0.27 + k * 0.25;
        break;
      }
      case 'hop': // Sauts de joie : tout le corps rebondit et se balance
        body.position.y = bounce * 0.55;
        body.rotation.z = Math.sin(t * 5) * 0.18;
        body.rotation.y = Math.sin(t * 2.5) * 0.5;
        this.armL.rotation.set(-1.4, 0, 0.4); this.armR.rotation.set(-1.4, 0, -0.4);
        break;
      case 'spin':
        body.position.y = bounce * 0.6;
        body.rotation.y = t * 9;
        this.armL.rotation.set(-2.6, 0, 0.5); this.armR.rotation.set(-2.6, 0, -0.5);
        break;
      case 'dance':
        body.rotation.z = Math.sin(t * 7) * 0.3;
        body.position.x = Math.sin(t * 7) * 0.15;
        this.armL.rotation.set(-1.6 + Math.sin(t * 7) * 0.8, 0, 0.4);
        this.armR.rotation.set(-1.6 - Math.sin(t * 7) * 0.8, 0, -0.4);
        this.head.rotation.z = Math.sin(t * 7 + 1) * 0.3;
        break;
      case 'sword':
        body.position.y = bounce * 0.25;
        this.armR.rotation.set(-3.0, 0, -0.2 + Math.sin(t * 8) * 0.2);
        this.armL.rotation.set(0.3, 0, 0.9);
        if (this.headwear) this.headwear.rotation.y = Math.sin(t * 4) * 0.3;
        break;
      case 'float':
        body.position.y = 0.5 + Math.sin(t * 3) * 0.15;
        body.rotation.y = t * 2.4;
        this.armL.rotation.set(-1.5, 0, 1.3); this.armR.rotation.set(-1.5, 0, -1.3);
        this.legL.rotation.x = 0.4; this.legR.rotation.x = 0.2;
        break;
      case 'robot': {
        const st = Math.floor(t * 4) % 2;
        this.armL.rotation.set(st ? -1.6 : 0, 0, 0.1);
        this.armR.rotation.set(st ? 0 : -1.6, 0, -0.1);
        this.head.rotation.y = Math.floor(t * 2) * (Math.PI / 2);
        body.position.y = st * 0.08;
        if (this.bulb) this.bulb.material.emissiveIntensity = st ? 4 : 0.5;
        break;
      }
      default:
        body.position.y = bounce * 0.3;
    }
  }
}

const VICTORY_OF = { ombrax: 'devil', gorgo: 'chest', jlcrabs: 'pinch', bambou: 'roll', nanou: 'wiggle', moutardo: 'squirt', seraphin: 'ascend' };

// Petite file d'attente pour rendre les portraits des personnages (interface).
export function renderPortraits(defs, size = 192) {
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  let r;
  try {
    r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch {
    return {};
  }
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff0e0, 0x553366, 1.6));
  const d = new THREE.DirectionalLight(0xffffff, 2.4);
  d.position.set(2, 3, 4);
  scene.add(d);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  cam.position.set(0.25, 1.35, 3.0);
  cam.lookAt(0, 1.0, 0);
  const out = {};
  for (const def of defs) {
    const m = new CharacterModel(def);
    m.root.rotation.y = -0.35;
    m.update(0.016, {});
    scene.add(m.root);
    r.render(scene, cam);
    out[def.id] = canvas.toDataURL('image/png');
    scene.remove(m.root);
    m.dispose();
  }
  r.dispose();
  r.forceContextLoss?.();
  return out;
}

// Vignettes des chapeaux pour la boutique (une seule fois, une image par chapeau).
export function renderHats(ids, size = 132) {
  const out = {};
  let r;
  try { r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch { return out; }
  r.setSize(size, size, false);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff4e6, 0x8a6a9a, 2.6));
  const d = new THREE.DirectionalLight(0xffffff, 3); d.position.set(-2, 4, 5); scene.add(d);
  // Petit ciel dégradé : sans reflets, l'or et l'acier seraient noirs.
  const env = new THREE.Scene(); env.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 p; void main(){ float k = normalize(p).y; gl_FragColor = vec4(mix(vec3(.32,.2,.3), vec3(1.5,1.4,1.3), smoothstep(-.3,.7,k)), 1.0); }' })));
  const pm = new THREE.PMREMGenerator(r), tex = pm.fromScene(env, 0.02); scene.environment = tex.texture;
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 50), box3 = new THREE.Box3(), c = new THREE.Vector3(), s = new THREE.Vector3();
  for (const id of ids) {
    const hat = new HatModel(id, 1, hatOutlineMat(null, 0.55)); hat.y = 0; hat.tilt = 0;
    scene.add(hat.group);
    hat.group.updateMatrixWorld(true);
    box3.setFromObject(hat.group); box3.getCenter(c); box3.getSize(s);
    const dist = Math.max(s.x, s.y, s.z * 0.8) / 2 / Math.tan((13 * Math.PI) / 180) * 1.12 + 0.4;
    cam.position.set(c.x + dist * 0.36, c.y + dist * 0.2, c.z + dist * 0.9); cam.lookAt(c);
    r.render(scene, cam);
    out[id] = r.domElement.toDataURL('image/png');
    hat.dispose();
  }
  tex.dispose(); pm.dispose(); r.dispose(); r.forceContextLoss?.();
  return out;
}

// Outil de test : un personnage vu de face, de trois quarts, de profil et de dos.
export function renderTurnaround(renderer, env, def, w = 1200, h = 400, state = null) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#5a3a8e');
  scene.environment = env;
  scene.environmentIntensity = 0.8;
  scene.add(new THREE.HemisphereLight(0xfff0d0, 0x6b4a8e, 1.1));
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
  sun.position.set(-4, 8, 6);
  scene.add(sun);
  [0, -0.8, -Math.PI / 2, Math.PI].forEach((ang, i) => {
    const m = new CharacterModel(def);
    if (state) for (let k = 0; k < 8 + i * 5; k++) m.update(0.03, state); else m.update(0.016, { speed: 0 });
    if (state && state.gold) m.setGold(1, true);
    m.root.position.set((i - 1.5) * 1.25, 0, 0);
    m.root.rotation.y = ang;
    scene.add(m.root);
  });
  const cam = new THREE.PerspectiveCamera(30, w / h, 0.1, 100);
  cam.position.set(0, 1.05, 4.9);
  cam.lookAt(0, 0.85, 0);
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  renderer.render(scene, cam);
}

// Planche d'animation (outil) : 7 gestes en lignes, 8 instants en colonnes.
export function renderPoses(renderer, env, def, ang = 0.5) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#5a3a8e');
  scene.environment = env; scene.environmentIntensity = 0.8;
  scene.add(new THREE.HemisphereLight(0xfff0d0, 0x6b4a8e, 1.1));
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.6); sun.position.set(-4, 8, 6); scene.add(sun);
  const rows = [() => ({}), () => ({ speed: 1 }), (t, c) => (c < 3 ? { air: 1 } : c < 5 ? { carry: 1 } : c < 6 ? { stun: 1 } : { punch: 1 }), (t) => ({ victory: t }), (t) => ({ victory: t }), (t) => ({ defeat: t })];
  const step = [0.28, 0.055, 0.06, 0.25, 0.25, 0.6];
  rows.forEach((f, r) => { for (let c = 0; c < 8; c++) {
    const m = new CharacterModel(def), pre = r === 4 ? 2.05 : r > 2 ? 0.05 : r ? 0.6 : 0, end = pre + c * step[r] + 0.1;
    if (r === 0) { m.update(0.001, {}); if (m.rigPose) m.t = (m.rigPose.st.fidgetTime || [0, 5.5])[1] * (1 - m.rigPose.seed) - 0.1; } // la ligne d'attente montre le petit geste
    for (let t = 0; t < end; t += 0.0166) m.update(0.0166, f(t, c));
    if (f(0, c).punch) { m.swingT = 0.28; for (let t = 0; t < (c === 6 ? 0.06 : 0.16); t += 0.0166) m.update(0.0166, {}); }
    m.root.position.set((c - 3.5) * 2.1, -r * 2.15, 0); m.root.rotation.y = ang; scene.add(m.root);
  } });
  const cam = new THREE.OrthographicCamera(-8.6, 8.6, 2.2, -11.4, 0.1, 100);
  cam.position.set(0, 0, 30); cam.lookAt(0, 0, 0);
  renderer.setPixelRatio(1); renderer.setSize(1600, 1265, false); renderer.render(scene, cam);
}

// Petit film d'animation (outil) : une image du perso à chaque appel.
let clip = null;
export function renderClip(renderer, env, def, state, dt, w, h, ang = 0.35, fresh = false) {
  if (!clip || fresh) {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#5a3a8e');
    scene.environment = env; scene.environmentIntensity = 0.8;
    scene.add(new THREE.HemisphereLight(0xfff0d0, 0x6b4a8e, 1.1));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.6); sun.position.set(-4, 8, 6); scene.add(sun);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(0.9, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4a2e78 })); scene.add(floor);
    const cam = new THREE.PerspectiveCamera(30, w / h, 0.1, 100); cam.position.set(0, 1.5, 5.4); cam.lookAt(0, 1.05, 0);
    const m = new CharacterModel(def, state.outfit); scene.add(m.root);
    clip = { scene, cam, m };
    if (renderer) { renderer.setPixelRatio(1); renderer.setSize(w, h, false); }
  }
  if (state.punch) clip.m.swingT = 0.28;
  clip.m.root.rotation.y = ang; clip.m.root.position.y = state.y || 0;
  clip.m.update(dt, state);
  if (!renderer) return;
  if (fresh || renderer.domElement.width !== w) { renderer.setPixelRatio(1); renderer.setSize(w, h, false); }
  renderer.render(clip.scene, clip.cam);
}

// Cabine d'essayage (outil) : planche de persos habillés, [[id, tenue, angle], ...].
export function renderWardrobe(renderer, env, defs, list, { cols = 5, w = 300, h = 360, y = 0.95, dist = 4.1, warm = 0.4 } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#5a3a8e');
  scene.environment = env; scene.environmentIntensity = 0.8;
  scene.add(new THREE.HemisphereLight(0xfff0d0, 0x6b4a8e, 1.1));
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.6); sun.position.set(-4, 8, 6); scene.add(sun);
  const rows = Math.ceil(list.length / cols), cam = new THREE.PerspectiveCamera(30, w / h, 0.1, 100);
  renderer.setPixelRatio(1); renderer.setSize(w * cols, h * rows, false); renderer.setScissorTest(true);
  list.forEach(([id, outfit, ang = 0.35], i) => {
    const m = new CharacterModel(defs.find((d) => d.id === id), outfit);
    for (let t = 0; t < warm; t += 0.0166) m.update(0.0166, {});
    m.root.rotation.y = ang; scene.add(m.root);
    const k = MODELS[id] ? MODELS[id].height / 1.65 : 1;
    cam.position.set(0, (y + 0.15) * k, dist); cam.lookAt(0, y * k, 0);
    const X = (i % cols) * w, Y = (rows - 1 - Math.floor(i / cols)) * h;
    renderer.setViewport(X, Y, w, h); renderer.setScissor(X, Y, w, h); renderer.render(scene, cam);
    scene.remove(m.root);
  });
  renderer.setScissorTest(false);
}
export const clipModel = () => clip && clip.m;
