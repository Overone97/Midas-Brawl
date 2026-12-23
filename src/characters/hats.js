// Chapeaux 3D, modelés en code (aucun fichier à télécharger). Unités : le rayon
// du crâne vaut 1, le bord du chapeau est à y = 0, l'avant est vers +z.
// Chaque chapeau est fondu en quelques maillages colorés par sommet, partagés
// entre les joueurs ; seules les matières sont propres à chacun (statue d'or).
//
// Pose : 'tete' (enfilé, le crâne est ajusté dessous) ou 'pose' (en équilibre).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const { sin, cos, abs, PI, max, min, pow, hypot } = Math;
const TAU = PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const C = new THREE.Color(), C2 = new THREE.Color();
const mix = (a, b, k) => '#' + C.set(a).lerp(C2.set(b), min(1, max(0, k))).getHexString();
const ss = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Bruit doux et stable (pas de hasard : même chapeau chez tout le monde).
const wob = (x, y, z) => sin(x * 3.1 + y * 1.7) * 0.5 + sin(y * 4.3 + z * 2.9 + 1) * 0.3 + sin(z * 5.7 + x * 3.7 + 2) * 0.2;

// ---------- Atelier ----------
const GLOW = { lum: 1, rayon: 1, verre: 1 }; // matières sans contour ni ombre
class Hat {
  constructor() { this.groups = { base: [] }; this.movers = []; this.cur = 'base'; }
  // Matières : mat (feutre, tissu), sat (satiné), or (métal), lum (lumineux).
  add(kind, g, color, { p = [0, 0, 0], r = [0, 0, 0], s = 1, warp = null, line = true } = {}) {
    g = g.index ? g : mergeVertices(g);
    if (warp) { const a = g.attributes.position, v = V(); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); warp(v); a.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); fixSeam(g); }
    // La couleur peut dépendre de la place du point, avant la mise en place.
    const a = g.attributes.position, n = a.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { C.set(typeof color === 'function' ? color(a.getX(i), a.getY(i), a.getZ(i)) : color); col[i * 3] = C.r; col[i * 3 + 1] = C.g; col[i * 3 + 2] = C.b; }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', a); out.setAttribute('normal', g.attributes.normal); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.setIndex(g.index);
    const m = new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), typeof s === 'number' ? V(s, s, s) : V(...s));
    out.applyMatrix4(m);
    this.groups[this.cur].push([kind, out, line]);
    return this;
  }
  // Morceau mobile autour d'un pivot ; how : comment il bouge (voir HatModel.update).
  mover(name, pivot, how, build) {
    const was = this.cur; this.cur = name; this.groups[name] = [];
    this.movers.push({ name, pivot, ...how }); build(); this.cur = was; return this;
  }
  bake() {
    const out = {};
    for (const k in this.groups) {
      const byKind = {};
      for (const [kind, g] of this.groups[k]) (byKind[kind] = byKind[kind] || []).push(g);
      out[k] = Object.entries(byKind).map(([kind, list]) => [kind, share(mergeGeometries(list))]);
      const solid = this.groups[k].filter(([kind, , line]) => !GLOW[kind] && line).map(([, g]) => { const c = g.clone(); c.deleteAttribute('color'); return c; });
      if (solid.length) out[k].hull = share(hull(mergeGeometries(solid)));
    }
    return { groups: out, movers: this.movers };
  }
}
const share = (g) => { g.userData.shared = true; return g; };
// Couture d'un objet tourné : les normales des deux bords sont accordées.
function fixSeam(g) {
  const p = g.attributes.position, n = g.attributes.normal, m = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    const e = m.get(k); if (e) e.push(i); else m.set(k, [i]);
  }
  const a = V(), b = V();
  for (const l of m.values()) if (l.length > 1) { a.set(0, 0, 0); for (const i of l) a.add(b.fromBufferAttribute(n, i)); a.normalize(); for (const i of l) n.setXYZ(i, a.x, a.y, a.z); }
}
// Coque du contour : normales lissées, pour un trait sans trou aux arêtes.
function hull(g) { fixSeam(g); return g; }

const ball = (r = 1, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b);
const cyl = (a, b, h, n = 28, m = 1, open = false) => new THREE.CylinderGeometry(a, b, h, n, m, open);
const cone = (r, h, n = 20, m = 1) => new THREE.ConeGeometry(r, h, n, m);
const torus = (R, r, a = 10, b = 40, arc = TAU) => new THREE.TorusGeometry(R, r, a, b, arc).rotateX(PI / 2);
const lathe = (pts, n = 48, d = 5) => { const g = new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(pts.length * d), n); fixSeam(g); return g; };
const latheHard = (pts, n = 48) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
const tube = (pts, r, n = 24, k = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), n, r, k);
// Tube effilé (cornes, tiges) : rayon r(t) le long de la courbe.
function horn(pts, r, n = 26, k = 12) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), g = new THREE.TubeGeometry(c, n, 1, k), a = g.attributes.position, v = V();
  for (let i = 0; i <= n; i++) { const o = c.getPointAt(i / n), q = r(i / n); for (let j = 0; j <= k; j++) { const x = i * (k + 1) + j; v.fromBufferAttribute(a, x).sub(o).multiplyScalar(q).add(o); a.setXYZ(x, v.x, v.y, v.z); } }
  g.computeVertexNormals(); fixSeam(g); return g;
}
function starGeo(r, k = 0.46, n = 5, depth = 0.06) {
  const s = new THREE.Shape();
  for (let i = 0; i < n * 2; i++) { const q = i % 2 ? r * k : r, a = (i / (n * 2)) * TAU + PI / 2; i ? s.lineTo(cos(a) * q, sin(a) * q) : s.moveTo(cos(a) * q, sin(a) * q); }
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
}
// Calotte : du bord (rayon r) au sommet (hauteur h).
const dome = (r = 1.05, h = 0.95, n = 48, e = 1) => { const p = []; for (let i = 0; i <= 18; i++) { const a = (i / 18) * PI / 2; p.push(new THREE.Vector2(max(0.0001, cos(a) * r), pow(sin(a), e) * h)); } const g = new THREE.LatheGeometry(p, n); return g; };
// Bord : anneau plat à deux faces, de r0 à r1, épaisseur th.
const brim = (r0, r1, th = 0.05, n = 64) => { const p = [[r0, -th / 2]]; for (let i = 1; i <= 6; i++) p.push([r0 + (r1 - r0) * i / 6, -th / 2]); p.push([r1 + th * 0.45, 0]); for (let i = 6; i >= 0; i--) p.push([r0 + (r1 - r0) * i / 6, th / 2]); return latheHard(p, n); };
const fluff = (R, r, n = 72) => torus(R, r, 12, n);

const GOLD = '#ffc52e', GOLD2 = '#ffe07a';
const coin = (h, p, r, s = 0.2) => { h.add('or', cyl(s, s, 0.06, 28).rotateX(PI / 2), GOLD, { p, r }); h.add('or', torus(s * 0.86, 0.022, 8, 28).rotateX(PI / 2), GOLD2, { p: [p[0], p[1] + sin(-r[0]) * 0.03, p[2] + 0.03], r }); };

// ---------- Modèles ----------
const MODELS = {
  casquette(h) {
    const red = '#e8323c', dark = '#b01f30';
    h.add('mat', dome(1.07, 0.92, 96), (x, y, z) => { const a = abs(Math.atan2(x, z)); return y > 0.9 ? red : a < 0.62 ? '#fff6ea' : red; });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.62; h.add('mat', new THREE.TorusGeometry(1.075, 0.014, 5, 24, PI / 2 - 0.08), dark, { r: [0, PI / 2 - a + PI, 0], s: [1, 0.86, 1], line: false }); }
    h.add('mat', torus(1.06, 0.05), dark, { p: [0, 0.03, 0] });
    h.add('sat', ball(0.1, 14, 10), GOLD, { p: [0, 0.93, 0], s: [1, 0.6, 1] });
    // Visière bombée
    const n = 28, m = 6, pos = [], idx = [];
    for (const [dy, side] of [[0.03, 0], [-0.03, 1]]) for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const a = (i / n - 0.5) * 2.3, k = j / m, L = 0.82 * pow(max(0, cos(a / 1.15 * PI / 2)), 0.55);
      const r = 1.0 + L * k; pos.push(sin(a) * r, dy * (1 - k * 0.3) - pow(abs(sin(a)), 2) * 0.2 * (0.4 + k) + k * 0.02 - k * k * 0.12, cos(a) * r);
      if (i < n && j < m) { const q = side * (n + 1) * (m + 1) + j * (n + 1) + i, u = q + n + 1; side ? idx.push(q, u, q + 1, q + 1, u, u + 1) : idx.push(q, q + 1, u, q + 1, u + 1, u); }
    }
    const e = (n + 1) * (m + 1), l = m * (n + 1); for (let i = 0; i < n; i++) idx.push(l + i, l + i + 1, e + l + i, l + i + 1, e + l + i + 1, e + l + i);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    // Le sens des faces dépend du côté : on garde des normales vers l'extérieur.
    h.add('mat', flipIfDown(g), (x, y, z) => (hypot(x, z) > 1.7 ? dark : red));
    coin(h, [0, 0.45, 0.99], [-0.42, 0, 0], 0.25);
    h.add('sat', starGeo(0.13, 0.46, 5, 0.03), dark, { p: [0, 0.455, 1.015], r: [-0.42, 0, 0] });
  },
  noel(h) {
    const red = '#d8202c';
    const bend = (v) => { const k = max(0, v.y - 0.45); v.x += k * k * 0.62; v.y -= k * k * 0.36; v.z -= k * k * 0.12; const w = 1 + wob(v.x * 2, v.y * 2.5, v.z * 2) * 0.05; v.x *= w; v.z *= w; };
    h.add('mat', lathe([[1.03, 0], [1.02, 0.3], [0.86, 0.72], [0.62, 1.1], [0.38, 1.5], [0.2, 1.85], [0.1, 2.05], [0.001, 2.1]], 44), (x, y) => mix('#b01424', red, y), { warp: bend });
    const white = (x, y, z) => mix('#dfe6f2', '#ffffff', 0.5 + wob(x * 6, y * 6, z * 6) * 0.7);
    h.add('mat', fluff(1.05, 0.2), white, { p: [0, 0.06, 0], warp: (v) => { const w = 1 + wob(v.x * 5, v.y * 8, v.z * 5) * 0.05; v.multiplyScalar(w); } });
    const tip = V(0, 2.1, 0); bend(tip);
    h.mover('pompon', [tip.x - 0.12, tip.y + 0.12, tip.z], { sway: 0.5 }, () => h.add('mat', ball(0.27, 22, 16), white, { p: [0.12, -0.12, 0], warp: (v) => v.multiplyScalar(1 + wob(v.x * 22, v.y * 22, v.z * 22) * 0.08) }));
    h.add('sat', new THREE.SphereGeometry(0.1, 12, 10), '#e02838', { p: [0.42, 0.24, 1.08] });
    h.add('sat', new THREE.SphereGeometry(0.1, 12, 10), '#e02838', { p: [0.6, 0.2, 1.0] });
    for (const [x, a] of [[0.28, 0.7], [0.74, -0.6]]) h.add('mat', ball(1, 12, 8), '#1f8a3e', { p: [x, 0.27, 1.02], s: [0.21, 0.09, 0.05], r: [0, 0.4, a] });
  },
  hautforme(h) {
    const blue = '#27357e', band = '#e02848';
    h.add('sat', brim(0.9, 1.62, 0.07), blue, { warp: (v) => { v.y += v.x * v.x * 0.13 - v.z * v.z * 0.03; } });
    h.add('sat', latheHard([[1.02, 0], [0.98, 0.25], [0.96, 0.7], [1.0, 1.2], [1.1, 1.62], [1.12, 1.68], [1.06, 1.72], [0.6, 1.7], [0.001, 1.69]], 48), (x, y) => (hypot(x, 0) >= 0 && y > 1.69 ? '#35469c' : blue));
    h.add('sat', latheHard([[1.035, 0.04], [1.0, 0.24], [0.985, 0.42]], 48), band);
    h.add('or', torus(1.0, 0.03), GOLD, { p: [0, 0.44, 0] }); h.add('or', torus(1.045, 0.03), GOLD, { p: [0, 0.05, 0] });
    // Boucle et plume
    h.add('or', new THREE.TorusGeometry(0.17, 0.04, 8, 4).rotateZ(PI / 4), GOLD, { p: [0, 0.24, 1.04] });
    h.mover('plume', [0.92, 0.25, 0.35], { sway: 0.25 }, () => {
      h.add('mat', horn([[0, 0, 0], [0.18, 0.5, 0], [0.22, 1.0, -0.12], [0.05, 1.45, -0.35]], (t) => 0.03 + 0.17 * sin(PI * pow(t, 0.7)) * (1 - t * 0.3), 30, 12), (x, y) => mix('#ffffff', '#38d8c8', y / 1.1), { s: [0.5, 1, 1] });
    });
  },
  cowboy(h) {
    const tan = '#b8763a', dark = '#7a4520';
    h.add('mat', brim(0.9, 1.85, 0.07), (x, y, z) => (hypot(x, z) > 1.78 ? dark : tan), { warp: (v) => { const r = hypot(v.x, v.z), k = max(0, r - 1); v.y += pow(abs(v.x) / 1.85, 3) * 0.85 - k * k * abs(v.z) / r * 0.28; v.x *= 1 - pow(abs(v.x) / 1.85, 3) * 0.12; v.z *= 1.05; } });
    h.add('mat', lathe([[1.03, -0.02], [0.99, 0.4], [0.94, 0.85], [0.84, 1.14], [0.55, 1.24], [0.25, 1.2], [0.001, 1.17]], 56), (x, y) => mix(dark, tan, 0.35 + y), { warp: (v) => { const t = ss(0.45, 1.15, v.y); v.y -= t * 0.3 * Math.exp(-pow(v.x / 0.22, 2)) * (0.6 + 0.4 * v.z); const pz = Math.exp(-pow((abs(v.x) - 0.45) / 0.2, 2)) * max(0, v.z) * t; v.z -= pz * 0.24; v.x *= 1 - t * 0.12; } });
    h.add('sat', latheHard([[1.05, 0.03], [1.03, 0.2], [1.015, 0.26]], 48), '#4a2412');
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; if (i) h.add('or', ball(0.05, 10, 8), GOLD, { p: [sin(a) * 1.045, 0.145, cos(a) * 1.045] }); }
    h.add('or', starGeo(0.26, 0.5, 5, 0.05), GOLD, { p: [0, 0.32, 1.0], r: [-0.12, 0, 0] });
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + PI / 2; h.add('or', ball(0.045, 8, 6), GOLD2, { p: [cos(a) * 0.27, 0.32 + sin(a) * 0.27, 1.05 - sin(a) * 0.03] }); }
  },
  viking(h) {
    h.add('acier', dome(1.07, 1.0, 48), (x, y) => mix('#8d99ac', '#c8d2e0', y));
    const strip = (ry) => h.add('or', new THREE.TorusGeometry(1.08, 0.07, 6, 40, PI), GOLD, { r: [0, ry, 0], s: [1, 0.94, 1.6] });
    strip(0); strip(PI / 2);
    h.add('or', torus(1.09, 0.1, 8, 48), GOLD, { p: [0, 0.03, 0], s: [1, 1.3, 1] });
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + 0.2; h.add('acier', ball(0.055, 10, 8), '#f4f8ff', { p: [sin(a) * 1.18, 0.04, cos(a) * 1.18] }); }
    h.add('or', cone(0.13, 0.34, 16), GOLD, { p: [0, 1.15, 0] });
    for (const s of [-1, 1]) {
      h.add('sat', horn([[s * 0.92, 0.32, 0], [s * 1.45, 0.42, 0.02], [s * 1.78, 0.85, 0.08], [s * 1.68, 1.45, 0.16]], (t) => 0.27 * pow(1 - t, 0.72) + 0.012), (x, y) => mix('#a87a48', '#fff4da', ss(0.35, 0.95, y)));
      h.add('or', torus(0.29, 0.06, 8, 24), GOLD, { p: [s * 1.02, 0.34, 0], r: [0, 0, PI / 2 + s * 0.1] });
    }
  },
  sorcier(h) {
    const c = '#4a2a9a', d = '#2e1868';
    h.add('mat', brim(0.9, 1.9, 0.06, 72), (x, y, z) => (hypot(x, z) > 1.84 ? GOLD : d), { warp: (v) => { const a = Math.atan2(v.x, v.z), k = max(0, hypot(v.x, v.z) - 1); v.y += sin(a * 3 + 0.6) * 0.12 * k - k * 0.12; } });
    const bend = (v) => { const k = max(0, v.y - 0.7); v.x -= k * k * 0.3; v.z -= k * k * 0.16; v.y -= k * k * 0.1; const cr = 1 + sin(v.y * 9) * 0.035 * ss(0.4, 1, v.y); v.x *= cr; };
    h.add('mat', lathe([[1.03, -0.02], [0.9, 0.45], [0.68, 1.0], [0.44, 1.55], [0.22, 2.05], [0.08, 2.35], [0.001, 2.42]], 44), (x, y) => mix(d, '#7a4ad8', y / 2.2), { warp: bend });
    h.add('sat', latheHard([[1.05, 0.02], [0.99, 0.26]], 48), '#ff8a2a');
    h.add('or', new THREE.TorusGeometry(0.2, 0.05, 8, 4).rotateZ(PI / 4), GOLD, { p: [0, 0.15, 1.04], r: [-0.2, 0, 0] });
    for (const [y, a, s] of [[0.62, 0.35, 0.16], [0.95, -0.55, 0.13], [0.55, -1.25, 0.12], [1.25, 0.5, 0.11], [0.8, 1.5, 0.15], [0.7, 2.6, 0.17], [1.15, 3.6, 0.13]]) {
      const r = 1.09 - y * 0.41, p = V(sin(a) * r, y, cos(a) * r); bend(p);
      h.add('lum', starGeo(s, 0.45, 5, 0.03), '#ffd84a', { p: [p.x, p.y, p.z], r: [-0.35, a, 0.2] });
    }
  },
  chef(h) {
    h.add('mat', latheHard([[1.05, -0.04], [1.07, 0.3], [1.09, 0.66], [1.04, 0.7]], 96), (x, y, z) => (sin(Math.atan2(x, z) * 30) > 0 ? '#ffffff' : '#dfe4ee'), { warp: (v) => { const a = Math.atan2(v.x, v.z), k = 1 + sin(a * 30) * 0.012; v.x *= k; v.z *= k; } });
    h.add('mat', lathe([[1.0, 0.62], [1.38, 0.85], [1.5, 1.15], [1.36, 1.45], [0.95, 1.6], [0.4, 1.58], [0.001, 1.52]], 80), (x, y, z) => mix('#d4dae6', '#ffffff', 0.75 + 0.25 * cos(Math.atan2(x, z) * 9)), { warp: (v) => { const a = Math.atan2(v.x, v.z), k = 1 + cos(a * 9) * 0.075 * ss(0.65, 1.1, v.y); v.x *= k; v.z *= k; v.y += sin(a * 2 + 1) * 0.07 * ss(0.8, 1.5, v.y); } });
    h.add('sat', torus(1.08, 0.035), '#e8323c', { p: [0, 0.06, 0] });
    // Petite louche d'or croisée avec une cuillère
    for (const s of [-1, 1]) { h.add('or', cyl(0.028, 0.028, 0.44, 8), GOLD, { p: [0, 0.36, 1.12], r: [0, 0, s * 0.7] }); h.add('or', ball(0.085, 12, 8), GOLD2, { p: [s * -0.15, 0.55, 1.12], s: [1, 1.2, 0.5] }); }
  },
  sombrero(h) {
    const col = (r, a) => { const zz = r + abs(((a / TAU * 24) % 1 + 1) % 1 - 0.5) * 0.13; return zz > 2.12 ? '#e8323c' : zz > 1.98 ? '#ffd23a' : zz > 1.86 ? '#18a890' : zz > 1.45 && zz < 1.55 ? '#e8323c' : '#f0c46a'; };
    // Beaucoup de points : les zigzags sont peints sur les sommets.
    const p = [[0.9, -0.03]]; for (let i = 1; i <= 26; i++) p.push([0.9 + 1.3 * i / 26, -0.03]); p.push([2.24, 0]); for (let i = 26; i >= 0; i--) p.push([0.9 + 1.3 * i / 26, 0.03]);
    const up = (v) => { const k = max(0, hypot(v.x, v.z) - 1.15); v.y += k * k * 0.5 - k * 0.16; };
    h.add('mat', latheHard(p, 192), (x, y, z) => { const r = hypot(x, z); return col(r, Math.atan2(x, z)); }, { warp: up });
    h.add('mat', lathe([[1.03, -0.02], [0.96, 0.4], [0.78, 0.95], [0.55, 1.35], [0.32, 1.52], [0.001, 1.56]], 96, 14), (x, y, z) => { const q = y + abs(((Math.atan2(x, z) / TAU * 14) % 1 + 1) % 1 - 0.5) * 0.18; return q > 0.24 && q < 0.36 ? '#18a890' : q >= 0.36 && q < 0.47 ? '#e8323c' : q > 1.25 ? '#ffd23a' : '#f0c46a'; });
    h.add('mat', torus(1.04, 0.06), '#e8323c', { p: [0, 0.05, 0] });
    h.mover('pompons', [0, 0.05, 0], { sway: 0.06 }, () => { for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, v = V(sin(a) * 2.2, 0, cos(a) * 2.2); up(v); h.add('mat', ball(0.105, 12, 9), ['#e8323c', '#ffffff', '#18a890'][i % 3], { p: [v.x, v.y - 0.13, v.z] }); } });
  },
  bonnet(h) {
    const cols = ['#2f7fe0', '#ffffff', '#2f7fe0', '#ff6a3a'], rib = (k0) => (v) => { const a = Math.atan2(v.x, v.z), k = 1 + pow(abs(cos(a * 16)), 0.6) * k0; v.x *= k; v.z *= k; };
    h.add('mat', dome(1.03, 1.12, 160, 0.95), (x, y) => cols[y > 0.98 ? 0 : Math.floor((y + 0.02) * 4.4) % 4], { warp: rib(0.05) });
    h.add('mat', lathe([[1.0, -0.12], [1.12, -0.1], [1.17, 0.06], [1.14, 0.22], [1.03, 0.25]], 160), '#1c5cb4', { warp: rib(0.05) });
    h.mover('pompon', [0, 1.1, 0], { sway: 0.35 }, () => h.add('mat', new THREE.IcosahedronGeometry(0.36, 5), (x, y, z) => mix('#ff6a3a', '#ffd0a0', hypot(x, y, z) * 6 - 1.9), { p: [0, 0.24, 0], warp: (v) => v.multiplyScalar(1 + sin(v.x * 40) * sin(v.y * 40 + 1) * sin(v.z * 40 + 2) * 0.16) }));
  },
  fete(h) {
    const cols = ['#ff3a7a', '#ffd23a', '#2fb4ff', '#ffffff'];
    h.add('sat', latheHard(Array.from({ length: 41 }, (_, i) => [0.86 * (1 - i / 40) + 0.001, i / 40 * 1.75]), 72), (x, y, z) => cols[Math.floor((((Math.atan2(x, z) / TAU) * 4 + y * 2.2) % 4 + 4) % 4)]);
    h.add('mat', torus(0.88, 0.09, 8, 60), '#ffffff', { warp: (v) => { v.y += sin(Math.atan2(v.x, v.z) * 18) * 0.06; } });
    h.mover('pompon', [0, 1.72, 0], { sway: 0.4 }, () => { for (let i = 0; i < 34; i++) { const y = 1 - (i / 33) * 2, a = i * 2.4, r = Math.sqrt(1 - y * y); h.add('sat', cone(0.035, 0.42, 5), cols[i % 3], { p: [cos(a) * r * 0.17, 0.1 + y * 0.17, sin(a) * r * 0.17], r: [Math.atan2(sin(a) * r, 0.001 + abs(y)) * (y < 0 ? 1 : 1), 0, -Math.asin(cos(a) * r)] }); } h.add('sat', ball(0.17, 14, 10), '#ffd23a', { p: [0, 0.1, 0] }); });
  },
  canard(h) {
    const y0 = '#ffc000', y1 = '#ffd834';
    const yel = (x, y) => mix('#ff9c00', y1, y + 0.45);
    h.add('sat', ball(1, 32, 22), yel, { p: [0, 0.52, -0.08], s: [0.84, 0.58, 1.0], warp: (v) => { if (v.z < 0) { const k = pow(-v.z, 2.2); v.y += k * 0.75; v.x *= 1 - k * 0.55; } } });
    h.add('sat', ball(0.56, 28, 20), yel, { p: [0, 1.38, 0.42] });
    h.add('sat', ball(1, 18, 12), '#ff8a1e', { p: [0, 1.27, 0.98], s: [0.27, 0.09, 0.27], warp: (v) => { v.y += v.z * 0.5; } });
    h.add('sat', ball(1, 18, 12), '#e86a10', { p: [0, 1.2, 0.93], s: [0.21, 0.06, 0.2] });
    for (const s of [-1, 1]) {
      h.add('sat', ball(1, 20, 14), (x, y) => mix(y0, y1, y), { p: [s * 0.8, 0.66, -0.12], s: [0.16, 0.32, 0.55], r: [0.25, 0, s * -0.15] });
      h.add('sat', ball(0.12, 14, 10), '#1c1420', { p: [s * 0.24, 1.52, 0.88], s: [0.85, 1.15, 0.5] });
      h.add('lum', ball(0.036, 8, 6), '#ffffff', { p: [s * 0.21, 1.57, 0.95] });
      h.add('mat', ball(0.1, 12, 8), '#ffab4a', { p: [s * 0.39, 1.33, 0.78], s: [1, 0.6, 0.4], r: [0, s * 0.6, 0] });
    }
    h.add('sat', horn([[0, 1.86, 0.4], [0.02, 2.05, 0.36], [0.05, 2.12, 0.22]], (t) => 0.07 * (1 - t) + 0.02, 12, 8), y0);
  },
  spartiate(h) {
    const br = '#e0a040', bd = '#a86a20';
    h.add('or', dome(1.08, 1.02, 56), (x, y) => mix(bd, br, 0.4 + y));
    h.add('or', torus(1.09, 0.06), GOLD, { p: [0, 0.02, 0] });
    h.add('or', new THREE.TorusGeometry(0.98, 0.05, 8, 40, 2.3).rotateZ(PI / 2 - 1.15).rotateX(-PI / 2 + PI), GOLD2, { p: [0, 0.3, 0.05], s: [1, 1, 1.03] });
    // Cimier : support et brosse rouge d'un seul tenant, striée
    const arc = (r0, r1, w, a0, a1) => { const g = new THREE.BoxGeometry(w, 1, 1, 2, 6, 72), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const k = q.getZ(i) + 0.5, a = a0 + (a1 - a0) * k, top = r0 + (r1 - r0) * (0.72 + 0.28 * sin(PI * pow(k, 0.8))), r = r0 + (top - r0) * (q.getY(i) + 0.5); q.setXYZ(i, q.getX(i) * (1 + (q.getY(i) + 0.5) * 0.35), cos(a) * r, -sin(a) * r); } g.computeVertexNormals(); return g; };
    h.add('mat', arc(1.1, 1.78, 0.26, -0.75, 2.05), (x, y, z) => { const a = Math.atan2(-z, y), q = (hypot(y, z) - 1.1) / 0.68; return mix(mix('#8a0f20', '#ff3036', q), '#5a0814', sin(a * 60) > 0.55 ? 0.45 : 0); }, { s: [1, 0.96, 1] });
    h.add('or', arc(1.0, 1.14, 0.3, -0.8, 2.1), bd, { s: [1, 0.96, 1] });
    // Joues : deux plaques d'or qui descendent le long du visage
    for (const s of [-1, 1]) h.add('or', new THREE.CylinderGeometry(1.1, 1.14, 0.62, 10, 4, true, s * 1.35 - 0.32, 0.64), br, { p: [0, -0.3, 0], line: false, warp: (v) => { const k = max(0, -v.y + 0.1); v.x *= 1 - k * 0.12; v.z += k * 0.1; } });
    h.add('sat', new THREE.OctahedronGeometry(0.13), '#e0283a', { p: [0, 0.34, 1.05], s: [0.8, 1.2, 0.5] });
    for (const s of [-1, 1]) h.add('or', ball(1, 14, 8), GOLD2, { p: [s * 0.26, 0.4, 1.02], s: [0.17, 0.06, 0.05], r: [0, s * 0.25, s * 0.5] });
  },
  helice(h) {
    const cols = ['#ff3a4a', '#ffd23a', '#2fb4ff', '#3ac86a', '#ff8a2a', '#9a5aff'];
    h.add('mat', dome(1.05, 0.9, 96), (x, y, z) => { const k = ((Math.atan2(x, z) / TAU) * 6 + 6.5) % 6; return cols[Math.floor(k + 0.001) % 6]; });
    h.add('mat', torus(1.05, 0.07), '#ffffff', { p: [0, 0.02, 0] });
    h.add('or', cyl(0.045, 0.06, 0.42, 12), GOLD, { p: [0, 1.06, 0] });
    h.mover('helice', [0, 1.3, 0], { spin: 1 }, () => {
      for (const s of [0, 1]) h.add('sat', ball(1, 20, 10), s ? '#ffd23a' : '#ff3a4a', { p: [s ? 0.5 : -0.5, 0, 0], s: [0.5, 0.035, 0.17], r: [s ? 0.45 : -0.45, 0, 0] });
      h.add('or', ball(0.12, 14, 10), GOLD);
    });
  },
  lapin(h) {
    const w = '#fff8f4', pk = '#ff9ab8';
    h.add('sat', new THREE.TorusGeometry(1.06, 0.07, 10, 40, PI), '#ff5a8a', { s: [1, 0.93, 1.7] });
    for (const s of [-1, 1]) h.mover('oreille' + (s > 0 ? 'R' : 'L'), [s * 0.45, 0.85, 0], { sway: 0.5, side: s }, () => {
      const pts = [[0, 0, 0], [s * 0.12, 0.6, -0.02], [s * 0.22, 1.15, 0], s > 0 ? [s * 0.62, 1.42, 0.2] : [s * 0.28, 1.75, 0.02]], fl = (v) => { v.z = v.z * 0.42; };
      h.add('mat', horn(pts, (t) => 0.13 + 0.17 * sin(PI * min(1, t * 1.05)) * (1 - t * 0.25) - 0.09 * ss(0.85, 1, t), 34, 16), w, { warp: fl });
      h.add('mat', horn(pts.map(([x, y, z]) => [x, y, z + 0.16]), (t) => 0.02 + 0.13 * sin(PI * t), 34, 14), pk, { warp: (v) => { v.z = v.z * 0.42 + 0.035; } });
    });
    // Nœud
    for (const s of [-1, 1]) h.add('sat', ball(1, 18, 12), '#ff3a7a', { p: [s * 0.24, 1.04, 0.16], s: [0.23, 0.15, 0.08], r: [0, 0, s * 0.35] });
    h.add('sat', ball(0.085, 12, 10), GOLD, { p: [0, 1.03, 0.22] });
  },
  volcan(h) {
    const rock = (x, y, z) => mix(mix('#3a2830', '#6a4a48', 0.5 + wob(x * 4, y * 4, z * 4)), '#2c1c22', ss(0.9, 1.35, y));
    h.add('mat', lathe([[0.9, -0.14], [1.24, -0.14], [1.3, -0.08], [1.12, 0.12], [0.88, 0.5], [0.66, 0.95], [0.52, 1.32], [0.42, 1.4], [0.34, 1.24], [0.001, 1.18]], 40), rock, { warp: (v) => { const a = Math.atan2(v.x, v.z), k = 1 + (sin(a * 7) * 0.05 + sin(a * 4 + 1) * 0.05 + wob(v.x * 5, v.y * 5, v.z * 5) * 0.05) * (1 - ss(1.1, 1.5, v.y) * 0.5); v.x *= k; v.z *= k; } });
    h.add('lum', cyl(0.4, 0.36, 0.04, 28), '#ffb42a', { p: [0, 1.28, 0] });
    for (const [a, L, r] of [[0.25, 1.15, 0.11], [1.7, 0.75, 0.085], [-1.35, 0.95, 0.1], [2.9, 1.0, 0.1], [-2.4, 0.6, 0.07]]) {
      const pts = []; for (let i = 0; i <= 6; i++) { const y = 1.38 - L * i / 6, R = 0.5 + pow(max(0, 1.38 - y) / 1.4, 1.15) * 0.72 + (i ? 0.03 : -0.08), q = a + sin(i * 1.4 + a) * 0.1; pts.push([sin(q) * R, y, cos(q) * R]); }
      h.add('lum', horn(pts, (t) => r * (0.75 + 0.5 * pow(t, 3)) * (t > 0.96 ? 0.6 : 1), 26, 10), (x, y) => mix('#ff3a0a', '#ffc030', ss(0.4, 1.4, y)));
    }
    h.mover('jet', [0, 1.25, 0], { flick: 1 }, () => { for (const [x, z, H, r] of [[0, 0, 0.62, 0.24], [0.18, 0.05, 0.4, 0.14], [-0.17, 0.07, 0.44, 0.14], [0.02, -0.17, 0.36, 0.13]]) h.add('lum', cone(r, H, 14, 4), (a, y) => mix('#ff5a0a', '#ffe45a', y / H + 0.5), { p: [x, H / 2, z] }); });
    for (let i = 0; i < 5; i++) h.mover('braise' + i, [0, 1.35, 0], { ember: i / 5, dir: i * 2.4 }, () => h.add('lum', new THREE.OctahedronGeometry(0.075), i % 2 ? '#ffd23a' : '#ff6a1a'));
  },
  nuage(h) {
    const cl = (x, y) => mix('#5a6488', '#c4d0ea', y * 1.1 + 0.35);
    h.mover('nuage', [0, 0.75, 0], { float: 0.09 }, () => {
      for (const [x, y, z, r] of [[0, 0.1, 0, 0.72], [0.68, 0, 0.05, 0.5], [-0.7, 0.02, 0, 0.52], [0.3, 0.38, -0.05, 0.5], [-0.32, 0.42, 0.05, 0.46], [0.05, 0, 0.48, 0.45], [0, 0.02, -0.5, 0.45], [1.05, -0.08, 0, 0.3], [-1.08, -0.06, 0.02, 0.3]]) h.add('mat', ball(r, 22, 16), cl, { p: [x, y, z], s: [1, 0.82, 1] });
    });
    const bolt = () => { const s = new THREE.Shape(); [[0.1, 0.5], [-0.25, -0.08], [-0.03, -0.08], [-0.16, -0.62], [0.27, 0.1], [0.05, 0.1], [0.28, 0.5]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); return new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 }); };
    h.mover('eclair', [0, 0.42, 0], { bolt: 1 }, () => { h.add('lum', bolt(), '#ffe83a', { p: [0.62, -0.05, 0.4], s: 0.85 }); h.add('lum', bolt(), '#ffe83a', { p: [-0.72, 0.0, 0.32], s: 0.62, r: [0, 0, -0.2] }); });
    for (let i = 0; i < 6; i++) h.mover('goutte' + i, [cos(i * 2.4) * (0.5 + (i % 3) * 0.22), 0.5, sin(i * 2.4) * (0.45 + (i % 2) * 0.3)], { drop: i / 6 }, () => h.add('lum', ball(0.05, 8, 8), '#7ac8ff', { s: [1, 2, 1] }));
  },
  laurier(h) {
    h.add('or', torus(1.05, 0.035, 8, 60, TAU), '#d89a20', { p: [0, 0.1, 0] });
    // Feuilles pointues, par paires, de la nuque vers le front
    const leaf = () => { const g = ball(1, 12, 10); const q = g.attributes.position; for (let i = 0; i < q.count; i++) { const z = q.getZ(i), k = 1 - 0.55 * max(0, z); q.setXYZ(i, q.getX(i) * k, q.getY(i) * k + (1 - z * z) * 0.0, z + 1); } g.computeVertexNormals(); return g; };
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
      const a = PI - 0.15 - i * 0.29, o = new THREE.Object3D();
      for (const k of [0, 1]) {
        o.position.set(s * sin(a) * 1.08, 0.1, cos(a) * 1.08);
        // Vers l'avant le long du cercle, relevée ou baissée, un peu ouverte.
        o.lookAt(o.position.x - s * cos(a) * 1 + s * sin(a) * 0.35, 0.1 + (k ? 0.75 : -0.4), o.position.z + sin(a) * 1 + cos(a) * 0.35);
        h.add('or', leaf(), k ? (i % 2 ? '#ffe07a' : GOLD) : '#e09a18', { p: o.position.toArray(), r: [o.rotation.x, o.rotation.y, o.rotation.z], s: [k ? 0.1 : 0.085, 0.045, k ? 0.24 : 0.19] });
      }
    }
    h.add('sat', new THREE.OctahedronGeometry(0.15, 0), '#e0283a', { p: [0, 0.17, 1.12], s: [0.9, 1.15, 0.6] });
    h.add('or', torus(0.17, 0.04, 8, 24).rotateX(PI / 2), GOLD, { p: [0, 0.17, 1.1] });
  },
  gateau(h) {
    h.add('or', cyl(1.2, 1.12, 0.07, 48), GOLD, { p: [0, 0.03, 0] });
    const layer = (r, y, H, cake, ice) => {
      h.add('mat', cyl(r, r, H, 48), (x, yy) => (abs(yy) < H * 0.12 ? '#fff0d0' : cake), { p: [0, y + H / 2, 0] });
      h.add('sat', lathe([[r * 1.035, 0], [r * 1.05, 0.1], [r * 0.98, 0.17], [r * 0.5, 0.18], [0.001, 0.18]], 96), ice, { p: [0, y + H - 0.12, 0], warp: (v) => { const a = Math.atan2(v.x, v.z); if (v.y < 0.06) v.y -= max(0, sin(a * 9) * 0.6 + sin(a * 5 + 1) * 0.5) * 0.24 * H / 0.5; } });
    };
    layer(1.0, 0.06, 0.52, '#c8803c', '#ff8ab8'); layer(0.66, 0.62, 0.44, '#c8803c', '#fff6ee');
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; h.add('mat', ball(0.105, 12, 9), '#ffffff', { p: [sin(a) * 0.86, 0.68, cos(a) * 0.86], s: [1, 1.1, 1] }); if (i % 3 === 0) h.add('sat', ball(0.1, 14, 10), '#e01838', { p: [sin(a) * 0.86, 0.83, cos(a) * 0.86] }); }
    const cs = ['#2fb4ff', '#ffd23a', '#3ac86a', '#ff5a8a', '#9a5aff'];
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU, x = sin(a) * 0.4, z = cos(a) * 0.4; h.add('sat', cyl(0.05, 0.05, 0.34, 10, 8), (q, y) => (Math.floor((y + 0.2) * 14) % 2 ? '#ffffff' : cs[i]), { p: [x, 1.28, z] }); h.mover('flamme' + i, [x, 1.46, z], { flick: 1 + i }, () => h.add('lum', ball(0.075, 10, 10), (q, y) => mix('#ff7a1a', '#fff08a', 0.4 - y * 5), { p: [0, 0.1, 0], s: [1, 1.7, 1], warp: (v) => { if (v.y > 0) { v.x *= 1 - v.y * 9; v.z *= 1 - v.y * 9; } } })); }
    for (let i = 0; i < 26; i++) { const a = i * 2.4, y = 0.16 + (i % 4) * 0.07; h.add('sat', new THREE.CapsuleGeometry(0.018, 0.05, 3, 6), cs[i % 5], { p: [sin(a) * 1.01, y, cos(a) * 1.01], r: [0, a, i] }); }
  },
  poule(h) {
    // Nid de paille et poule d'or
    for (let i = 0; i < 7; i++) h.add('mat', torus(0.78 + (i % 3) * 0.09, 0.085, 6, 40), ['#d8a84a', '#b8862e', '#e8c06a'][i % 3], { p: [0, 0.04 + i * 0.05, 0], r: [sin(i * 2) * 0.09, i, cos(i * 3) * 0.09], warp: (v) => { v.y += sin(Math.atan2(v.x, v.z) * 13) * 0.03; } });
    h.add('mat', cyl(0.78, 0.6, 0.14, 24), '#a87828', { p: [0, 0.12, 0] });
    for (let i = 0; i < 22; i++) { const a = i * 2.4; h.add('mat', cyl(0.014, 0.014, 0.42, 5), i % 2 ? '#f0d080' : '#c89a3a', { p: [sin(a) * 0.92, 0.2 + (i % 4) * 0.05, cos(a) * 0.92], r: [cos(a) * 1.1 + 0.4, a, sin(a * 3) * 0.8] }); }
    h.add('or', ball(0.17, 16, 12), GOLD2, { p: [0.62, 0.4, 0.42], s: [0.85, 1.1, 0.85] });
    h.mover('poule', [0, 0.35, 0], { peck: 1 }, () => {
      h.add('or', ball(1, 32, 22), (x, y) => mix('#e89a14', '#ffd650', y + 0.6), { p: [0, 0.42, -0.05], s: [0.58, 0.52, 0.7], warp: (v) => { if (v.z < 0) { const k = pow(-v.z, 2); v.y += k * 0.7; v.x *= 1 - k * 0.45; } } });
      for (let i = -2; i <= 2; i++) h.add('or', ball(1, 14, 10), i % 2 ? '#fff0a0' : '#ffb820', { p: [i * 0.09, 0.95 - abs(i) * 0.05, -0.72], s: [0.075, 0.32, 0.12], r: [-0.5, 0, -i * 0.22] });
      h.add('or', ball(0.3, 24, 18), '#ffd650', { p: [0, 1.02, 0.4], s: [1, 1.12, 1] });
      h.add('or', ball(0.3, 18, 12), '#ffcf40', { p: [0, 0.78, 0.36], s: [1.05, 0.9, 0.95] });
      h.add('sat', cone(0.09, 0.2, 10), '#ff8a1e', { p: [0, 1.0, 0.76], r: [PI / 2, 0, 0] });
      for (const [y, z, r] of [[1.4, 0.5, 0.1], [1.44, 0.37, 0.12], [1.38, 0.24, 0.1]]) h.add('sat', ball(r, 14, 10), '#e8283a', { p: [0, y, z], s: [0.55, 1.15, 0.9] });
      h.add('sat', ball(0.075, 12, 10), '#e8283a', { p: [0, 0.85, 0.7], s: [0.8, 1.5, 0.7] });
      for (const s of [-1, 1]) { h.add('sat', ball(0.06, 12, 10), '#1c1420', { p: [s * 0.17, 1.1, 0.64] }); h.add('lum', ball(0.02, 8, 6), '#ffffff', { p: [s * 0.165, 1.13, 0.695] }); h.add('or', ball(1, 18, 12), '#f0a818', { p: [s * 0.55, 0.45, -0.05], s: [0.1, 0.28, 0.42], r: [0.35, 0, s * -0.12] }); }
    });
  },
};
function flipIfDown(g) { // visière : dessus vers le haut, dessous vers le bas
  const n = g.attributes.normal, half = n.count / 2; let up = 0;
  for (let i = 0; i < half; i++) up += n.getY(i);
  if (up < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } g.computeVertexNormals(); }
  return g;
}

// ---------- Légendaires ----------
Object.assign(MODELS, {
  // Bébé dragon : il bat des ailes, regarde autour de lui et crache du feu.
  dragon(h) {
    const body = '#18b88a', dk = '#0b6a62', lt = '#5cf0b0', belly = '#ffe08a', wing = '#8a3ae0', wing2 = '#ff5ab0';
    const skin = (x, y, z) => mix(dk, y > 0.3 ? lt : body, 0.62 + y * 0.45 + wob(x * 5, y * 5, z * 5) * 0.16);
    // Corps assis, ventre doré à écailles
    h.add('sat', ball(1, 32, 24), skin, { p: [0, 0.58, -0.05], s: [0.6, 0.62, 0.62], warp: (v) => { v.z -= max(0, v.y) * 0.12; } });
    h.add('sat', ball(1, 28, 24), (x, y) => (sin(y * 24) > 0.55 ? '#e8a83a' : belly), { p: [0, 0.54, 0.1], s: [0.43, 0.54, 0.54] });
    h.add('sat', horn([[0, 0.85, 0], [0, 1.15, 0.05], [0, 1.4, 0.16]], (t) => 0.36 - t * 0.08, 14, 18), skin);
    for (const s of [-1, 1]) {
      h.add('sat', ball(1, 20, 14), skin, { p: [s * 0.5, 0.3, 0.12], s: [0.26, 0.32, 0.42] });
      h.add('sat', ball(1, 18, 12), body, { p: [s * 0.52, 0.09, 0.5], s: [0.2, 0.11, 0.28] });
      for (const q of [-1, 0, 1]) h.add('sat', cone(0.05, 0.15, 8), '#fff6dc', { p: [s * 0.52 + q * 0.11, 0.07, 0.79], r: [PI / 2, 0, 0] });
      h.add('sat', horn([[s * 0.42, 0.85, 0.32], [s * 0.5, 0.68, 0.6], [s * 0.3, 0.62, 0.72]], (t) => 0.1 - t * 0.025, 12, 10), body);
    }
    // Queue enroulée autour de la tête, pointe en cœur
    const tail = []; for (let i = 0; i <= 12; i++) { const a = PI + i / 12 * 4.3; tail.push([sin(a) * (0.62 + 0.42 * ss(0, 4, i)), 0.24 - 0.16 * ss(0, 5, i) + 0.3 * ss(9, 12, i), cos(a) * (0.62 + 0.42 * ss(0, 4, i))]); }
    h.add('sat', horn(tail, (t) => 0.25 * (1 - t) + 0.055, 60, 14), (x, y) => mix(dk, body, 0.55 + y));
    const e = tail[12]; h.add('sat', cone(0.2, 0.4, 4), wing2, { p: [e[0], e[1] + 0.12, e[2]], r: [0, 0.6, 0], s: [1, 1, 0.45] });
    // Crête dorée du dos
    for (const [y, z, r, a] of [[1.32, -0.2, 0.12, -0.7], [1.08, -0.4, 0.15, -0.95], [0.78, -0.62, 0.17, -1.25], [0.46, -0.66, 0.14, -1.7]]) h.add('or', cone(r, r * 2.1, 4), GOLD, { p: [0, y, z], r: [a, 0, 0], s: [0.45, 1, 1] });
    // Tête
    const at = [0, 1.42, 0.14];
    h.mover('tete', at, { look: 1 }, () => {
      h.add('sat', ball(1, 32, 24), skin, { p: [0, 0.26, 0.08], s: [0.5, 0.45, 0.48] });
      h.add('sat', ball(1, 28, 20), (x, y) => (y < -0.05 ? belly : mix(body, lt, 0.4 + y)), { p: [0, 0.13, 0.5], s: [0.36, 0.24, 0.34] });
      h.add('sat', tube([[-0.27, 0.13, 0.68], [-0.13, 0.06, 0.81], [0, 0.08, 0.84], [0.13, 0.06, 0.81], [0.27, 0.13, 0.68]], 0.018, 20, 6), '#0a3a3a', { line: false });
      for (const s of [-1, 1]) {
        h.add('sat', ball(0.05, 10, 8), '#0a3a3a', { p: [s * 0.12, 0.26, 0.8], s: [1, 0.7, 0.6], line: false });
        h.add('sat', ball(1, 20, 16), '#ffffff', { p: [s * 0.25, 0.42, 0.4], s: [0.165, 0.2, 0.13], r: [0, s * 0.35, 0] });
        h.add('sat', ball(1, 18, 14), '#ff7a1a', { p: [s * 0.255, 0.41, 0.485], s: [0.115, 0.15, 0.07], r: [0, s * 0.35, 0], line: false });
        h.add('sat', ball(1, 14, 12), '#1a0a20', { p: [s * 0.255, 0.41, 0.53], s: [0.05, 0.125, 0.04], r: [0, s * 0.35, 0], line: false });
        h.add('lum', ball(0.036, 8, 6), '#ffffff', { p: [s * 0.255 - 0.045, 0.48, 0.555] });
        h.add('or', horn([[s * 0.24, 0.62, 0], [s * 0.36, 0.86, -0.12], [s * 0.34, 1.06, -0.34]], (t) => 0.09 * (1 - t) + 0.012, 14, 10), GOLD2);
        h.add('sat', cone(0.15, 0.46, 4), wing2, { p: [s * 0.58, 0.32, -0.06], r: [-0.4, 0, -s * 1.25], s: [1, 1, 0.35] });
        h.add('sat', cone(0.035, 0.11, 8), '#ffffff', { p: [s * 0.17, 0.02, 0.76], r: [PI, 0, 0] });
      }
      for (const [y, z, r] of [[0.72, 0.16, 0.09], [0.7, -0.08, 0.11], [0.54, -0.32, 0.12]]) h.add('or', cone(r, r * 2.2, 4), GOLD, { p: [0, y, z], r: [-0.5 + z * 0.8, 0, 0], s: [0.45, 1, 1] });
    });
    h.mover('feu', at, { look: 1, fire: [0, 0.1, 0.86] }, () => {
      for (const [r, L, c0, c1] of [[0.25, 1.05, '#ff3a0a', '#ff8a1a'], [0.17, 0.8, '#ff9a1a', '#ffd23a'], [0.09, 0.55, '#fff0a0', '#ffffff']]) h.add('lum', horn([[0, 0.1, 0.86], [0, 0.06, 0.86 + L * 0.5], [0, 0.14, 0.86 + L]], (t) => r * sin(PI * pow(min(1, t * 0.94 + 0.06), 0.75)) + 0.004, 16, 12), (x, y, z) => mix(c1, c0, (z - 0.86) / L), { p: [0, 0, r * 0.12] });
    });
    // Ailes de chauve-souris : membrane, doigts, griffe
    for (const s of [-1, 1]) h.mover('aile' + (s > 0 ? 'R' : 'L'), [s * 0.3, 1.0, -0.32], { flap: s }, () => {
      const P = [[0, 0], [0.62, 0.72], [1.55, 0.86], [1.42, 0.22], [1.12, -0.28], [0.55, -0.3]], q = ([x, y]) => new THREE.Vector2(x * s, y);
      const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(s * 0.2, 0.55, s * 0.62, 0.72); sh.quadraticCurveTo(s * 1.15, 0.98, s * 1.55, 0.86);
      for (const [a, b] of [[P[2], P[3]], [P[3], P[4]], [P[4], P[5]], [P[5], P[0]]]) sh.quadraticCurveTo(s * ((a[0] + b[0]) / 2 * 0.86), (a[1] + b[1]) / 2 * 0.86 + 0.08, q(b).x, q(b).y);
      const r = [0, s * 0.5, 0];
      h.add('mat', new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false, curveSegments: 10 }), (x, y) => mix(wing2, wing, 0.15 + abs(x) * 0.75), { r });
      for (const k of [2, 3, 4]) h.add('sat', horn([[s * 0.62, 0.72, 0.015], [s * (0.62 + P[k][0]) / 2, (0.72 + P[k][1]) / 2 + 0.05, 0.05], [P[k][0] * s, P[k][1], 0.015]], (t) => 0.045 * (1 - t) + 0.014, 10, 8), body, { r });
      h.add('sat', horn([[0, 0, 0.015], [s * 0.22, 0.48, 0.05], [s * 0.62, 0.72, 0.015]], (t) => 0.085 - t * 0.035, 12, 10), body, { r });
      h.add('or', cone(0.05, 0.2, 8), GOLD2, { p: [s * 0.62 * cos(0.5), 0.84, -0.62 * sin(0.5) + 0.02] });
    });
  },
  // Soucoupe volante qui enlève une vache, pilotée par un petit extraterrestre.
  ovni(h) {
    // Pré miniature d'où part la vache
    h.add('mat', lathe([[1.0, -0.1], [1.06, 0.0], [0.9, 0.12], [0.45, 0.2], [0.001, 0.22]], 48), (x, y, z) => mix('#3f9a34', '#8fe04a', 0.5 + wob(x * 6, y * 3, z * 6)));
    for (let i = 0; i < 16; i++) { const a = i * 2.4, R = 0.62 + (i % 3) * 0.13, y = 0.13 - (i % 3) * 0.05; if (i % 4) h.add('mat', cone(0.035, 0.18, 5), '#5cc83a', { p: [sin(a) * R, y + 0.07, cos(a) * R], r: [cos(a) * 0.25, 0, -sin(a) * 0.25], line: false }); else { h.add('sat', ball(0.055, 10, 8), ['#ff6aa8', '#ffffff', '#ffd23a'][i % 3], { p: [sin(a) * R, y + 0.07, cos(a) * R], s: [1, 0.6, 1] }); } }
    h.mover('vache', [0, 0.78, 0], { lift: 1 }, () => {
      const hide = (x, y, z) => (wob(x * 5 + 1.4, y * 5, z * 4) > 0.22 ? '#2a2230' : '#fffaf2');
      h.add('sat', ball(1, 36, 26), hide, { s: [0.25, 0.23, 0.38] });
      h.add('sat', ball(1, 24, 18), '#fffaf2', { p: [0, 0.18, 0.4], s: [0.165, 0.175, 0.17] });
      h.add('sat', ball(1, 20, 14), '#ff9ab8', { p: [0, 0.1, 0.53], s: [0.135, 0.095, 0.09] });
      h.add('sat', ball(1, 14, 10), '#ff9ab8', { p: [0, -0.21, -0.12], s: [0.11, 0.08, 0.12] });
      for (const s of [-1, 1]) {
        h.add('sat', ball(0.022, 8, 6), '#8a3050', { p: [s * 0.05, 0.12, 0.613], line: false });
        h.add('sat', ball(1, 12, 10), '#ffffff', { p: [s * 0.08, 0.25, 0.525], s: [0.055, 0.065, 0.035], line: false });
        h.add('sat', ball(0.028, 10, 8), '#1c1420', { p: [s * 0.078, 0.255, 0.555], line: false });
        h.add('sat', ball(1, 12, 8), '#2a2230', { p: [s * 0.21, 0.24, 0.37], s: [0.09, 0.045, 0.035], r: [0, 0, s * -0.3] });
        h.add('sat', cone(0.03, 0.12, 8), '#ffe9b8', { p: [s * 0.09, 0.38, 0.38], r: [0, 0, -s * 0.35] });
        for (const z of [-1, 1]) { h.add('sat', horn([[s * 0.14, -0.12, z * 0.22], [s * 0.2, -0.26, z * 0.3], [s * 0.23, -0.38, z * 0.33]], () => 0.055, 8, 10), '#fffaf2'); h.add('sat', cyl(0.06, 0.066, 0.07, 12), '#2a2230', { p: [s * 0.235, -0.4, z * 0.335], r: [z * -0.2, 0, s * 0.2] }); }
      }
      h.add('sat', horn([[0, 0.06, -0.36], [0.05, 0.16, -0.5], [0.14, 0.1, -0.58]], (t) => 0.022 + (t > 0.8 ? 0.03 : 0), 14, 8), '#2a2230');
      h.add('or', ball(0.05, 10, 8), GOLD, { p: [0, 0.0, 0.45] });
    });
    const Y = 1.72;
    h.mover('rayon', [0, 0, 0], { beam: 1 }, () => h.add('rayon', cyl(0.34, 0.92, 1.5, 40, 1, true), (x, y) => mix('#5affb0', '#eaffc0', y / 1.5 + 0.5), { p: [0, 0.88, 0] }));
    for (let i = 0; i < 3; i++) h.mover('onde' + i, [0, 0, 0], { wave: i / 3 }, () => h.add('lum', torus(1, 0.02, 6, 48), '#c8ffd8'));
    h.mover('soucoupe', [0, Y, 0], { hover: 1 }, () => {
      h.add('acier', lathe([[0.001, -0.2], [0.42, -0.2], [0.75, -0.13], [1.22, -0.02], [1.3, 0.05], [1.18, 0.12], [0.85, 0.22], [0.58, 0.3]], 64), (x, y, z) => { const r = hypot(x, z); return r > 1.23 ? '#ff4ac8' : y > 0.03 ? mix('#9a7aff', '#d8c8ff', y * 3.4) : '#5a48a8'; });
      h.add('or', torus(0.58, 0.05, 8, 48), GOLD, { p: [0, 0.29, 0] });
      h.add('lum', cyl(0.36, 0.36, 0.05, 32), '#d8ffc0', { p: [0, -0.2, 0] });
      // Pilote
      h.add('sat', ball(1, 24, 18), (x, y) => mix('#4ac83a', '#a8f05a', y + 0.4), { p: [0, 0.52, 0], s: [0.27, 0.27, 0.24] });
      h.add('sat', ball(1, 16, 12), '#58d040', { p: [0, 0.28, 0], s: [0.2, 0.14, 0.17] });
      for (const s of [-1, 1]) {
        h.add('sat', ball(1, 16, 12), '#140a24', { p: [s * 0.115, 0.54, 0.2], s: [0.09, 0.125, 0.06], r: [0, 0, s * 0.35], line: false });
        h.add('lum', ball(0.027, 8, 6), '#ffffff', { p: [s * 0.115 - 0.025, 0.59, 0.255] });
      }
      h.add('sat', tube([[-0.07, 0.4, 0.21], [0, 0.375, 0.225], [0.07, 0.4, 0.21]], 0.013, 10, 6), '#1a4a18', { line: false });
      h.add('verre', new THREE.SphereGeometry(0.56, 36, 18, 0, TAU, 0, PI / 2), '#a8f0ff', { p: [0, 0.3, 0], s: [1, 1.05, 1] });
      h.add('or', cyl(0.018, 0.018, 0.2, 8), GOLD, { p: [0, 0.97, 0] }); h.add('lum', ball(0.06, 12, 10), '#ff5a8a', { p: [0, 1.09, 0] });
    });
    for (const k of [0, 1]) h.mover('feux' + k, [0, Y, 0], { hover: 1, blink: k }, () => { for (let i = 0; i < 6; i++) { const a = ((i * 2 + k) / 12) * TAU; h.add('lum', ball(0.075, 12, 10), ['#ffe83a', '#3af0ff', '#ff5ac8'][(i + k) % 3], { p: [sin(a) * 1.03, 0.175, cos(a) * 1.03] }); } });
  },
});

// ---------- Catalogue ----------
// top : hauteur où se pose la couronne de Midas ; k : taille ; pose : voir plus haut.
export const HATS = [
  { id: 'casquette', name: 'Casquette Midas', price: 0, cur: 'or', top: 0.95 },
  { id: 'noel', name: 'Bonnet de Noël', price: 100, cur: 'or', top: 1.15 },
  { id: 'bonnet', name: 'Bonnet à pompon', price: 150, cur: 'or', top: 1.6 },
  { id: 'fete', name: 'Chapeau de fête', price: 150, cur: 'or', top: 1.2, pose: 'pose', k: 0.72 },
  { id: 'cowboy', name: 'Chapeau de shérif', price: 250, cur: 'or', top: 1.12 },
  { id: 'chef', name: 'Toque de chef', price: 250, cur: 'or', top: 1.55 },
  { id: 'lapin', name: 'Oreilles de lapin', price: 300, cur: 'or', top: 1.0, open: true },
  { id: 'helice', name: 'Casquette à hélice', price: 300, cur: 'or', top: 1.38 },
  { id: 'sombrero', name: 'Sombrero', price: 350, cur: 'or', top: 1.5 },
  { id: 'hautforme', name: 'Haut-de-forme', price: 350, cur: 'or', top: 1.7 },
  { id: 'canard', name: 'Canard de bain', price: 400, cur: 'or', top: 1.9, pose: 'pose', k: 0.82 },
  { id: 'viking', name: 'Casque viking', price: 450, cur: 'or', top: 1.12 },
  { id: 'sorcier', name: 'Chapeau d\'enchanteur', price: 450, cur: 'or', top: 1.3 },
  { id: 'gateau', name: 'Gâteau d\'anniversaire', price: 5, cur: 'cr', top: 1.55, pose: 'pose', k: 0.86 },
  { id: 'laurier', name: 'Lauriers d\'or', price: 6, cur: 'cr', top: 0.62, open: true },
  { id: 'spartiate', name: 'Casque de gladiateur', price: 8, cur: 'cr', top: 1.6 },
  { id: 'poule', name: 'Poule aux œufs d\'or', price: 12, cur: 'cr', top: 1.75, pose: 'pose', k: 0.95 },
  { id: 'nuage', name: 'Nuage d\'orage', price: 14, cur: 'cr', top: 1.65, pose: 'pose', k: 0.95 },
  { id: 'volcan', name: 'Volcan en éruption', price: 18, cur: 'cr', top: 1.45 },
  // Légendaires : 99 victoires en Coupe de Midas ; le prix en euros est seulement affiché (aucun paiement).
  { id: 'dragon', name: 'Dragon de poche', price: 99, cur: 'coupes', eur: '2,99 €', luxe: 'Il bat des ailes, surveille tes rivaux et crache du feu.', top: 2.35, pose: 'pose', k: 1.0 },
  { id: 'ovni', name: 'Enlèvement de vache', price: 99, cur: 'coupes', eur: '2,99 €', luxe: 'Une soucoupe volante, son pilote et une vache qui n\'a rien demandé.', top: 2.9, pose: 'pose', k: 0.95 },
];
export const hatById = (id) => HATS.find((h) => h.id === id) || null;

const baked = {};
const bakeHat = (id) => { if (!baked[id]) { const h = new Hat(); MODELS[id](h); baked[id] = h.bake(); } return baked[id]; };
const KIND = { mat: [0.88, 0], sat: [0.42, 0.02], or: [0.22, 1], acier: [0.3, 0.9] };
const GOLDC = new THREE.Color('#ffc83d'), WHITE = new THREE.Color('#ffffff');

// Chapeau porté par un perso. outline(échelle) rend la matière du contour.
export class HatModel {
  constructor(id, scale, outline) {
    this.def = hatById(id);
    this.group = new THREE.Group();
    this.mats = {};
    this.outlines = [];
    this.scale = scale;
    const B = bakeHat(id);
    this.t = id.length; this.lag = V(0, 0, 0); this.vel = V(0, 0, 0); this.prev = null;
    this.movers = B.movers.map((m) => ({ ...m, g: this.part(B.groups[m.name], outline) }));
    for (const m of this.movers) m.g.position.set(...m.pivot);
    this.part(B.groups.base, outline);
  }
  mat(kind) {
    if (this.mats[kind]) return this.mats[kind];
    const [rough, metal] = KIND[kind] || [0.5, 0];
    const m = kind === 'rayon' ? new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.BackSide })
      : kind === 'verre' ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false })
      : kind === 'lum' ? new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal });
    if (kind === 'mat' || kind === 'or') m.side = THREE.DoubleSide;
    return (this.mats[kind] = m);
  }
  part(list, outline) {
    const g = new THREE.Group();
    for (const [kind, geo] of list) { const mesh = new THREE.Mesh(geo, this.mat(kind)); mesh.castShadow = !GLOW[kind]; g.add(mesh); }
    if (list.hull) { const o = new THREE.Mesh(list.hull, outline); o.userData.sharedMat = true; g.add(o); this.outlines.push(o); }
    this.group.add(g);
    return g;
  }
  setOutline(mat) { for (const o of this.outlines) o.material = mat; }
  // Statue d'or (k de 0 à 1) et éclair blanc des coups (f).
  setGold(k, f) {
    for (const kind in this.mats) {
      const m = this.mats[kind], [rough, metal] = KIND[kind] || [0.5, 0], on = k > 0.5;
      if (m.vertexColors === on) { m.vertexColors = !on; m.needsUpdate = true; }
      m.color.copy(WHITE).lerp(GOLDC, k);
      if (kind === 'lum' || kind === 'rayon') continue;
      m.roughness = rough + (0.2 - rough) * k; m.metalness = metal + (1 - metal) * k;
      m.emissive.setRGB(f, f, f);
    }
  }
  // Petit retard élastique sur les mouvements de la tête, et pièces mobiles.
  update(dt, { frozen = false, speed = 0 } = {}) {
    if (frozen || dt <= 0) return;
    const t = (this.t += dt), g = this.group, p = g.parent.getWorldPosition(_a);
    if (!this.prev) this.prev = p.clone();
    _b.subVectors(p, this.prev).divideScalar(max(dt, 1 / 120)); this.prev.copy(p);
    if (_b.lengthSq() > 900) _b.set(0, 0, 0); // téléportation (début de manche)
    g.parent.getWorldQuaternion(_q).invert(); _b.applyQuaternion(_q).clampLength(0, 9);
    const step = min(dt, 1 / 30);
    this.vel.addScaledVector(_c.copy(_b).multiplyScalar(-0.022).sub(this.lag), 150 * step).multiplyScalar(Math.exp(-9 * step));
    this.lag.addScaledVector(this.vel, step).clampLength(0, 0.4);
    const L = this.lag, k = this.def.pose === 'pose' ? 1 : 0.55;
    g.rotation.x = this.tilt + L.z * k; g.rotation.z = -L.x * k; g.position.y = this.y + max(0, L.y) * 0.5 * this.scale;
    for (const m of this.movers) {
      const o = m.g;
      if (m.sway) { o.rotation.x = L.z * m.sway * 4 + sin(t * 2.3 + (m.side || 0)) * 0.04 * m.sway; o.rotation.z = -L.x * m.sway * 4 + sin(t * 1.7 + (m.side || 0) * 2) * 0.05 * m.sway; }
      if (m.spin) o.rotation.y += dt * (3 + speed * 26 + abs(L.y) * 60);
      if (m.float) { o.position.y = m.pivot[1] + sin(t * 1.8) * m.float; o.rotation.y = sin(t * 0.7) * 0.15; }
      if (m.flick) { o.scale.y = 0.85 + 0.3 * abs(sin(t * 8 + m.flick * 1.9)); o.scale.x = o.scale.z = 0.94 + 0.1 * sin(t * 11 + m.flick); }
      if (m.bolt) { const c = t % 2.6; o.visible = c < 0.12 || (c > 0.2 && c < 0.5) || (c > 1.5 && c < 1.62); }
      if (m.drop != null) { const c = (t * 1.1 + m.drop * 1) % 1; o.position.y = m.pivot[1] - c * 0.55; o.scale.setScalar(sin(c * PI)); }
      if (m.ember != null) { const c = (t * 0.7 + m.ember) % 1, d = m.dir + Math.floor(t * 0.7 + m.ember) * 1.3; o.position.set(sin(d) * c * 0.6, m.pivot[1] + sin(c * PI * 0.75) * 0.95, cos(d) * c * 0.6); o.scale.setScalar(max(0.01, 1 - c)); o.rotation.y = t * 5; }
      // Dragon : regard, ailes, feu toutes les quatre secondes.
      const c4 = t % 4, blow = c4 > 2.7 && c4 < 3.7 ? sin((c4 - 2.7) * PI) : 0;
      if (m.look) { o.rotation.y = (sin(t * 0.9) * 0.4 + sin(t * 2.1) * 0.12) * (1 - blow); o.rotation.x = (c4 > 2.2 && c4 <= 2.7 ? -sin((c4 - 2.2) * TAU) * 0.22 : 0) + sin(t * 2) * 0.03; }
      if (m.fire) { o.visible = blow > 0.02; const f = max(0.02, pow(blow, 0.6)) * (0.92 + 0.12 * sin(t * 47)); o.scale.set(f, f, f); _a.set(...m.fire).multiplyScalar(1 - f).applyEuler(o.rotation); o.position.set(...m.pivot).add(_a); }
      if (m.flap) { const w = 4 + min(1, speed) * 9 + min(1, abs(L.y) * 6) * 12; m.ph = (m.ph || 0) + dt * w; o.rotation.z = m.flap * (0.12 + sin(m.ph) * 0.42); o.rotation.y = -m.flap * sin(m.ph - 0.8) * 0.16; }
      // Soucoupe : flottement, feux, faisceau, vache aspirée.
      if (m.hover) { o.position.y = m.pivot[1] + sin(t * 1.6) * 0.05; o.rotation.set(sin(t * 1.1) * 0.06, m.blink == null ? sin(t * 0.8) * 0.5 : t * 0.9, cos(t * 1.3) * 0.06); }
      if (m.blink != null) o.visible = Math.floor(t * 4) % 2 === m.blink;
      if (m.beam) o.scale.x = o.scale.z = 1 + sin(t * 9) * 0.03;
      if (m.wave != null) { const c = (t * 0.55 + m.wave) % 1; o.position.y = 0.16 + c * 1.4; o.scale.set(0.9 - c * 0.55, 1, 0.9 - c * 0.55); }
      if (m.lift) { o.position.y = m.pivot[1] + sin(t * 1.4) * 0.1; o.rotation.set(sin(t * 1.9) * 0.18, t * 0.8, sin(t * 1.5) * 0.24); o.scale.setScalar(1.25); }
      if (m.peck) { const c = t % 3.4; o.rotation.x = c > 2.6 ? sin((c - 2.6) / 0.8 * PI * 2) * 0.16 : 0; o.position.y = m.pivot[1] + abs(sin(t * 3)) * 0.03; o.rotation.y = sin(t * 0.9) * 0.18; }
    }
  }
  dispose() { this.group.removeFromParent(); for (const k in this.mats) this.mats[k].dispose(); }
}
const _a = V(0, 0, 0), _b = V(0, 0, 0), _c = V(0, 0, 0), _q = new THREE.Quaternion();
