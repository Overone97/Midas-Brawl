// Où se pose un chapeau sur chaque tête (repère de l'os « head », unités du jeu).
//  c  centre du bord du chapeau · r rayon du crâne · t inclinaison (vers l'arrière si < 0)
//  top  sommet pour les chapeaux posés en équilibre · tk leur taille
//  cut  morceau d'origine retiré sous le chapeau (tricorne, haut-de-forme, casque...)
//  cap  crâne ajouté à la place : couleur, ou zone de la tenue (looks.js)
//  halo morceau qui flotte et remonte au-dessus du chapeau
import * as THREE from 'three';

export const HEADS = {
  jlcrabs: { c: [0.04, 0.56, -0.03], r: 0.335, t: -0.06, top: 0.74, tk: 0.3 },
  orso: { c: [0.07, 0.38, -0.15], r: 0.235, t: -0.12, top: 0.49, tk: 0.24 },
  gorgo: { c: [-0.03, 0.5, 0], r: 0.3, t: -0.06, top: 0.69, tk: 0.28 },
  nixie: { c: [0.05, 0.36, 0.03], r: 0.285, t: -0.2, top: 0.535, tk: 0.26, cut: (x, y, z) => y > 0.27 + 0.24 * z || (y > 0.13 && Math.hypot(x - 0.05, z - 0.03) > 0.33), cap: { zone: 'B', c: '#6fc4cc', y: -0.09, k: 1.12, hair: 1 }, bare: true },
  clinquant: { c: [0.075, 0.17, 0.05], r: 0.162, t: -0.32, top: 0.5, tk: 0.19, cut: (x, y, z) => y > 0.13 + 0.38 * z, cap: { c: '#4a3a34', hair: 1 } },
  pepita: { c: [0.03, 0.22, -0.02], r: 0.225, t: -0.1, top: 0.43, tk: 0.22, cut: (x, y, z) => y > 0.2 && !(x > 0.24 || z < -0.24), cap: { zone: 'C', c: '#a8481e', y: 0.015, k: 1.03, hair: 1 } },
  bandelette: { c: [0.04, 0.4, 0], r: 0.31, t: -0.12, top: 0.62, tk: 0.27 },
  krokus: { c: [0.0, 0.235, -0.03], r: 0.225, t: -0.04, top: 0.42, tk: 0.22, cut: (x, y, z) => y > 0.225, cap: { zone: 'A', c: '#5c7a34' }, bare: true },
  selena: { c: [0.02, 0.24, 0], r: 0.22, t: -0.2, top: 0.43, tk: 0.22 },
  rouage: { c: [0.01, 0.27, 0.04], r: 0.272, t: -0.06, top: 0.43, tk: 0.25, cut: (x, y) => y > 0.445 },
  seraphin: { c: [0.03, 0.42, 0], r: 0.34, t: -0.1, top: 0.63, tk: 0.29, halo: 0.67 },
  ombrax: { c: [0.02, 0.47, -0.04], r: 0.285, t: -0.1, top: 0.64, tk: 0.24 },
  bambou: { c: [-0.04, 0.57, -0.04], r: 0.37, t: -0.05, top: 0.73, tk: 0.31 },
  nanou: { c: [0.0, 0.1, -0.05], r: 0.215, t: -0.12, top: 0.29, tk: 0.22, cut: (x, y, z) => y > 0.27 || (y > 0.2 && z > 0.08), cap: { zone: 'A', c: '#ffdf5a' }, bare: true },
  moutardo: { c: [0.1, 0.31, -0.06], r: 0.185, t: -0.06, top: 0.47, tk: 0.22 },
};

const cache = {};
// Maillage du perso préparé pour un chapeau : morceaux retirés, crâne rentré
// sous la calotte (les mèches ne traversent pas), auréole remontée.
export function headGeometry(id, g, head, hat, y) {
  const H = HEADS[id], worn = hat.pose !== 'pose' || H.bare;
  const cut = worn && H.cut ? H.cut : id === 'rouage' || id === 'nanou' ? H.cut : null;
  const fit = hat.pose !== 'pose' && !hat.open;
  const key = id + (cut ? 'c' : '') + (fit ? 'f' : '') + (H.halo ? hat.id : '');
  if (cache[key]) return cache[key];
  if (!cut && !fit && !H.halo) return (cache[key] = g);
  const out = new THREE.BufferGeometry();
  for (const k in g.attributes) out.setAttribute(k, g.attributes[k]);
  const P = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = P.count;
  const pos = new Float32Array(P.array), gone = new Uint8Array(n);
  const ct = Math.cos(-H.t), st = Math.sin(-H.t), lift = H.halo ? Math.max(0.04, y - H.halo + 0.09) : 0;
  for (let i = 0; i < n; i++) {
    let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === 2) w += sw.getComponent(i, k);
    if (w < 0.5) continue; // seulement ce qui suit la tête
    const x = pos[i * 3] - head.x, yy = pos[i * 3 + 1] - head.y, z = pos[i * 3 + 2] - head.z;
    if (H.halo && yy > H.halo) { pos[i * 3 + 1] += lift; continue; }
    if (cut && cut(x, yy, z)) gone[i] = 1;
    if (!fit) continue;
    const lx = (x - H.c[0]) / H.r, y1 = yy - H.c[1], z1 = z - H.c[2], ly = (y1 * ct - z1 * st) / H.r, lz = (y1 * st + z1 * ct) / H.r;
    if (ly < -0.05) continue;
    const e = Math.hypot(lx, lz, ly / 0.84);
    if (e < 0.96 || e > 1.42) continue; // oreilles et cornes dépassent
    const f = 0.96 / e, a = lx * f * H.r, b = ly * f * H.r, c = lz * f * H.r;
    pos[i * 3] = head.x + H.c[0] + a; pos[i * 3 + 1] = head.y + H.c[1] + b * ct + c * st; pos[i * 3 + 2] = head.z + H.c[2] - b * st + c * ct;
  }
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (cut || H.halo) {
    // Retiré : ce qui est coupé, et les fils qui reliaient l'auréole aux mèches.
    const a = g.index.array, keep = [], up = (i) => H.halo && P.getY(i) - head.y > H.halo;
    for (let i = 0; i < a.length; i += 3) if (!(gone[a[i]] && gone[a[i + 1]] && gone[a[i + 2]]) && up(a[i]) === up(a[i + 1]) && up(a[i]) === up(a[i + 2])) keep.push(a[i], a[i + 1], a[i + 2]);
    out.setIndex(new THREE.BufferAttribute(a.constructor.from(keep), 1));
  } else out.setIndex(g.index);
  out.boundingSphere = g.boundingSphere;
  out.userData.shared = true;
  return (cache[key] = out);
}
