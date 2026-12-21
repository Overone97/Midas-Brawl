// Matériaux des arènes : textures procédurales soignées (marbre veiné, joints
// d'or en relief, pierre taillée, rosaces), avec carte de relief (normales)
// et carte rugosité/métal. Chaque texture n'est dessinée qu'une fois puis
// réutilisée d'une manche à l'autre (le GPU ne la charge qu'une fois).
import * as THREE from 'three';
import { TAU, nativeRandom } from './util.js';

const cache = new Map();
const rnd = (a = 0, b = 1) => a + nativeRandom() * (b - a);

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function toTex(c, srgb) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.userData.shared = true;
  return t;
}

// Carte de normales à partir d'une carte de hauteur (niveaux de gris).
function normalFromHeight(hc, strength = 2.5) {
  const w = hc.width, h = hc.height;
  const src = hc.getContext('2d').getImageData(0, 0, w, h).data;
  const out = canvas(w, h);
  const og = out.getContext('2d');
  const img = og.createImageData(w, h);
  const d = img.data;
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      d[i] = (-dx / l * 0.5 + 0.5) * 255;
      d[i + 1] = (dy / l * 0.5 + 0.5) * 255;
      d[i + 2] = (1 / l * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  og.putImageData(img, 0, 0);
  return out;
}

function shade(hex, k) {
  const c = new THREE.Color(hex);
  const hsl = {};
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + k)));
  return '#' + c.getHexString();
}

// Veines de marbre douces dans un rectangle.
function veins(g, x, y, w, h, col, n = 3) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.strokeStyle = col;
  g.lineCap = 'round';
  for (let k = 0; k < n; k++) {
    g.globalAlpha = rnd(0.08, 0.2);
    g.lineWidth = rnd(0.8, 2.4) * (w / 128);
    g.beginPath();
    let px = x + rnd(-0.2, 0.4) * w, py = y + rnd(0, 1) * h;
    g.moveTo(px, py);
    for (let s = 0; s < 4; s++) {
      const nx = px + w * rnd(0.2, 0.45), ny = py + h * rnd(-0.35, 0.35);
      g.quadraticCurveTo((px + nx) / 2 + rnd(-0.15, 0.15) * w, (py + ny) / 2 + rnd(-0.15, 0.15) * h, nx, ny);
      px = nx; py = ny;
    }
    g.stroke();
  }
  g.restore();
  g.globalAlpha = 1;
}

function speckle(g, w, h, n, cols) {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = rnd(0.04, 0.12);
    g.fillStyle = cols[i % cols.length];
    g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 3), rnd(1, 3));
  }
  g.globalAlpha = 1;
}

// ---------- Dallage : marbre veiné, joints d'or en relief ----------
function tileSet(a, b, line, tiles) {
  const key = ['tile', a, b, line, tiles].join('|');
  if (cache.has(key)) return cache.get(key);
  const S = 1024, s = S / tiles, grout = Math.max(3, s * 0.045), bev = s * 0.07;
  const col = canvas(S, S), g = col.getContext('2d');
  const hc = canvas(512, 512), hg = hc.getContext('2d');
  const orm = canvas(512, 512), og = orm.getContext('2d');
  const k = 512 / S;
  hg.fillStyle = '#000'; hg.fillRect(0, 0, 512, 512);
  og.fillStyle = 'rgb(0,75,255)'; og.fillRect(0, 0, 512, 512); // joints d'or : lisses et métalliques
  g.fillStyle = line; g.fillRect(0, 0, S, S);
  for (let i = 0; i < tiles; i++) for (let j = 0; j < tiles; j++) {
    const base = (i + j) % 2 ? a : b;
    const x = i * s + grout / 2, y = j * s + grout / 2, w = s - grout, hh = s - grout;
    // Couleur : léger dégradé, veines, mouchetures.
    const grd = g.createLinearGradient(x, y, x + w, y + hh);
    grd.addColorStop(0, shade(base, 0.035));
    grd.addColorStop(1, shade(base, -0.035));
    g.fillStyle = grd;
    g.fillRect(x, y, w, hh);
    veins(g, x, y, w, hh, shade(base, -0.32), 3);
    veins(g, x, y, w, hh, '#ffffff', 1);
    // Biseau éclairé : liseré clair en haut à gauche, sombre en bas à droite.
    g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x, y, w, bev * 0.35); g.fillRect(x, y, bev * 0.35, hh);
    g.fillStyle = 'rgba(60,20,0,.14)'; g.fillRect(x, y + hh - bev * 0.35, w, bev * 0.35); g.fillRect(x + w - bev * 0.35, y, bev * 0.35, hh);
    // Hauteur : plateau avec biseau.
    for (let r = 0; r < 6; r++) {
      const v = Math.round(90 + (r / 5) * 165);
      hg.fillStyle = `rgb(${v},${v},${v})`;
      const inset = (bev * (r / 5)) * k;
      hg.fillRect(x * k + inset, y * k + inset, w * k - 2 * inset, hh * k - 2 * inset);
    }
    // Rugosité : la pierre polie, non métallique.
    og.fillStyle = `rgb(0,${Math.round(rnd(95, 120))},0)`;
    og.fillRect(x * k, y * k, w * k, hh * k);
  }
  // Reflet sur les joints d'or.
  g.globalAlpha = 0.5; g.strokeStyle = '#fff4c0'; g.lineWidth = Math.max(1, grout * 0.25);
  for (let i = 0; i <= tiles; i++) {
    g.beginPath(); g.moveTo(i * s - grout * 0.2, 0); g.lineTo(i * s - grout * 0.2, S); g.stroke();
    g.beginPath(); g.moveTo(0, i * s - grout * 0.2); g.lineTo(S, i * s - grout * 0.2); g.stroke();
  }
  g.globalAlpha = 1;
  speckle(g, S, S, 2500, ['#ffffff', '#5a3a20']);
  const set = { map: toTex(col, true), normalMap: toTex(normalFromHeight(hc, 3), false), orm: toTex(orm, false) };
  cache.set(key, set);
  return set;
}

function cloneT(t, rx, ry) {
  const c = t.clone();
  c.repeat.set(rx, ry);
  c.userData = {};
  c.needsUpdate = true;
  return c;
}

function matFromSet(set, { rx = 1, ry = 1, normal = 1, rough = 1, metal = 1, color } = {}) {
  const m = new THREE.MeshStandardMaterial({
    map: cloneT(set.map, rx, ry),
    normalMap: cloneT(set.normalMap, rx, ry),
    roughnessMap: cloneT(set.orm, rx, ry),
    metalnessMap: null,
    roughness: rough,
    metalness: metal,
  });
  m.metalnessMap = m.roughnessMap;
  m.normalScale.set(normal, normal);
  if (color) m.color.set(color);
  return m;
}

// Sol dallé (dessus d'une boîte ou d'un plan). rx/ry : répétitions.
export function floorMaterial({ a = '#ffd2a6', b = '#f4b98e', line = '#e0a83a', tiles = 8, rx = 1, ry = 1, normal = 1 } = {}) {
  return matFromSet(tileSet(a, b, line, tiles), { rx, ry, normal });
}

// ---------- Rosace : dessus des arènes rondes ----------
function radialSet(a, b, line, rings) {
  const key = ['rad', a, b, line, rings].join('|');
  if (cache.has(key)) return cache.get(key);
  const S = 1024, C = S / 2;
  const col = canvas(S, S), g = col.getContext('2d');
  const hc = canvas(512, 512), hg = hc.getContext('2d');
  const orm = canvas(512, 512), og = orm.getContext('2d');
  const k = 512 / S;
  g.fillStyle = shade(a, -0.1); g.fillRect(0, 0, S, S);
  hg.fillStyle = '#000'; hg.fillRect(0, 0, 512, 512);
  og.fillStyle = 'rgb(0,75,255)'; og.fillRect(0, 0, 512, 512);
  const grout = 7;
  const radii = [];
  for (let r = 0; r <= rings; r++) radii.push(C * (0.16 + 0.84 * (r / rings)));
  // Anneaux de dalles, de l'extérieur vers l'intérieur.
  for (let r = rings - 1; r >= 0; r--) {
    const r0 = radii[r], r1 = radii[r + 1];
    const n = Math.max(8, Math.round((TAU * (r0 + r1) / 2) / ((r1 - r0) * 1.25)));
    for (let q = 0; q < n; q++) {
      const t0 = (q / n) * TAU + (r % 2) * (Math.PI / n), t1 = ((q + 1) / n) * TAU + (r % 2) * (Math.PI / n);
      const base = (q + r) % 2 ? a : b;
      const path = (ctx, kk, ins) => {
        const g0 = (grout / 2 + ins) / r1;
        ctx.beginPath();
        ctx.arc(C * kk, C * kk, (r1 - grout / 2 - ins) * kk, t0 + g0, t1 - g0);
        ctx.arc(C * kk, C * kk, (r0 + grout / 2 + ins) * kk, t1 - (grout / 2 + ins) / r0, t0 + (grout / 2 + ins) / r0, true);
        ctx.closePath();
      };
      path(g, 1, 0);
      const grd = g.createRadialGradient(C, C, r0, C, C, r1);
      grd.addColorStop(0, shade(base, -0.03));
      grd.addColorStop(1, shade(base, 0.04));
      g.fillStyle = grd;
      g.fill();
      g.save(); path(g, 1, 0); g.clip();
      const mx = C + Math.cos((t0 + t1) / 2) * (r0 + r1) / 2, my = C + Math.sin((t0 + t1) / 2) * (r0 + r1) / 2;
      veins(g, mx - (r1 - r0), my - (r1 - r0), (r1 - r0) * 2, (r1 - r0) * 2, shade(base, -0.3), 2);
      g.restore();
      for (let st = 0; st < 5; st++) {
        const v = Math.round(90 + (st / 4) * 165);
        hg.fillStyle = `rgb(${v},${v},${v})`;
        path(hg, k, st * 2.2);
        hg.fill();
      }
      og.fillStyle = `rgb(0,${Math.round(rnd(95, 120))},0)`;
      path(og, k, 0); og.fill();
    }
  }
  // Rosace centrale : étoile d'or à 8 branches sur médaillon.
  g.fillStyle = shade(b, -0.05);
  g.beginPath(); g.arc(C, C, radii[0] - grout / 2, 0, TAU); g.fill();
  const star = (ctx, kk, R, rr) => {
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * TAU - Math.PI / 2, rad = i % 2 ? rr : R;
      ctx.lineTo(C * kk + Math.cos(ang) * rad * kk, C * kk + Math.sin(ang) * rad * kk);
    }
    ctx.closePath();
  };
  star(g, 1, radii[0] * 0.85, radii[0] * 0.38);
  g.fillStyle = line; g.fill();
  hg.fillStyle = 'rgb(200,200,200)'; hg.beginPath(); hg.arc(C * k, C * k, (radii[0] - grout / 2) * k, 0, TAU); hg.fill();
  hg.fillStyle = '#fff'; star(hg, k, radii[0] * 0.85, radii[0] * 0.38); hg.fill();
  og.fillStyle = 'rgb(0,110,0)'; og.beginPath(); og.arc(C * k, C * k, (radii[0] - grout / 2) * k, 0, TAU); og.fill();
  og.fillStyle = 'rgb(0,60,255)'; star(og, k, radii[0] * 0.85, radii[0] * 0.38); og.fill();
  speckle(g, S, S, 2500, ['#ffffff', '#5a3a20']);
  const set = { map: toTex(col, true), normalMap: toTex(normalFromHeight(hc, 3), false), orm: toTex(orm, false) };
  cache.set(key, set);
  return set;
}

export function radialMaterial({ a = '#f3dcc0', b = '#e8cba8', line = '#e8b84a', rings = 5, normal = 1 } = {}) {
  return matFromSet(radialSet(a, b, line, rings), { normal });
}

// ---------- Pierre taillée : flancs des arènes ----------
function stoneSet(base) {
  const key = 'stone|' + base;
  if (cache.has(key)) return cache.get(key);
  const W = 512, H = 256;
  const col = canvas(W, H), g = col.getContext('2d');
  const hc = canvas(W, H), hg = hc.getContext('2d');
  const orm = canvas(W, H), og = orm.getContext('2d');
  g.fillStyle = shade(base, -0.18); g.fillRect(0, 0, W, H);
  hg.fillStyle = '#000'; hg.fillRect(0, 0, W, H);
  og.fillStyle = 'rgb(0,230,0)'; og.fillRect(0, 0, W, H);
  // Bandeau d'or en haut.
  const band = 26;
  g.fillStyle = '#f0b83a'; g.fillRect(0, 0, W, band);
  g.fillStyle = '#fff0a0'; g.fillRect(0, 3, W, 4);
  g.fillStyle = '#a86a10'; g.fillRect(0, band - 4, W, 4);
  hg.fillStyle = '#ddd'; hg.fillRect(0, 0, W, band);
  og.fillStyle = 'rgb(0,70,255)'; og.fillRect(0, 0, W, band);
  const rows = 3, rh = (H - band) / rows;
  for (let r = 0; r < rows; r++) {
    const n = 4, bw = W / n, off = (r % 2) * bw / 2;
    for (let q = -1; q < n; q++) {
      const x = q * bw + off + 3, y = band + r * rh + 3, w = bw - 6, h = rh - 6;
      g.fillStyle = shade(base, rnd(-0.06, 0.06));
      g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x, y, w, 4);
      g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x, y + h - 4, w, 4);
      for (let st = 0; st < 4; st++) {
        const v = Math.round(110 + st * 45);
        hg.fillStyle = `rgb(${v},${v},${v})`;
        hg.fillRect(x + st * 2, y + st * 2, w - st * 4, h - st * 4);
      }
    }
  }
  speckle(g, W, H, 3000, ['#ffffff', '#2a1a10']);
  const set = { map: toTex(col, true), normalMap: toTex(normalFromHeight(hc, 2.5), false), orm: toTex(orm, false) };
  cache.set(key, set);
  return set;
}

export function stoneMaterial(base = '#c99a7a', rx = 2, ry = 1) {
  return matFromSet(stoneSet(base), { rx, ry });
}

// ---------- Roche du socle : facettes et strates ----------
export function rockMaterial(color) {
  const key = 'rock|' + color;
  let set = cache.get(key);
  if (!set) {
    const S = 256, c = canvas(S, S), g = c.getContext('2d');
    g.fillStyle = color; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 8) {
      g.fillStyle = shade(color, rnd(-0.07, 0.05));
      g.fillRect(0, y, S, rnd(4, 8));
    }
    speckle(g, S, S, 1500, ['#ffffff', '#000000', '#ffd070']);
    // Quelques pépites d'or prises dans la roche.
    for (let i = 0; i < 18; i++) { g.fillStyle = '#ffcf3a'; g.globalAlpha = 0.8; g.beginPath(); g.arc(rnd(0, S), rnd(0, S), rnd(1, 2.5), 0, TAU); g.fill(); }
    g.globalAlpha = 1;
    set = { map: toTex(c, true) };
    cache.set(key, set);
  }
  return new THREE.MeshStandardMaterial({ map: cloneT(set.map, 3, 2), roughness: 0.9, flatShading: true });
}

// ---------- Ondulations de la mer d'or (répétable) ----------
export function rippleNormal() {
  if (cache.has('ripple')) return cache.get('ripple');
  const S = 256, hc = canvas(S, S), g = hc.getContext('2d');
  const img = g.createImageData(S, S);
  const waves = Array.from({ length: 9 }, () => ({ fx: Math.round(rnd(-6, 6)), fy: Math.round(rnd(1, 7)), p: rnd(0, TAU), a: rnd(0.4, 1) }));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = 0;
    for (const w of waves) v += w.a * Math.sin(((w.fx * x + w.fy * y) / S) * TAU + w.p);
    const c = Math.max(0, Math.min(255, 128 + v * 26));
    const i = (y * S + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = c;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = toTex(normalFromHeight(hc, 4), false);
  cache.set('ripple', t);
  return t;
}
