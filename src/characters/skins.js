// Tenues des aventuriers : vraies matières (textures procédurales) et
// accessoires qui changent la silhouette. Chaque tenue garde les yeux, le
// visage lisible et la ceinture d'or (la touche Midas).
import * as THREE from 'three';
import { nativeRandom as R } from '../engine/util.js';

const texCache = new Map();
function canvasTex(key, draw, size = 256) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = key.endsWith(':e') ? THREE.SRGBColorSpace : THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.userData.shared = true;
  texCache.set(key, t);
  return t;
}

// ---------- Textures ----------
const TEX = {
  nuit: () => canvasTex('nuit', (g, s) => {
    const gr = g.createLinearGradient(0, 0, 0, s);
    gr.addColorStop(0, '#3a4cc0'); gr.addColorStop(1, '#1a1f6a');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + R() * 0.7})`; const r = R() < 0.1 ? 2.4 : 1.1; g.beginPath(); g.arc(R() * s, R() * s, r, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(160,190,255,.35)'; g.lineWidth = 1;
    for (let i = 0; i < 6; i++) { g.beginPath(); const x = R() * s, y = R() * s; g.moveTo(x, y); for (let k = 0; k < 3; k++) g.lineTo(x + (R() - 0.5) * 60, y + (R() - 0.5) * 60); g.stroke(); }
  }),
  nuitE: () => canvasTex('nuit:e', (g, s) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 70; i++) { g.fillStyle = '#fff'; g.beginPath(); g.arc(R() * s, R() * s, R() < 0.12 ? 2.2 : 1, 0, 7); g.fill(); }
  }),
  corail: () => canvasTex('corail', (g, s) => {
    g.fillStyle = '#ff8a78'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 160; i++) { const r = 2 + R() * 7; g.fillStyle = R() < 0.5 ? 'rgba(255,190,170,.75)' : 'rgba(200,70,80,.45)'; g.beginPath(); g.arc(R() * s, R() * s, r, 0, 7); g.fill(); }
    for (let i = 0; i < 120; i++) { g.fillStyle = 'rgba(140,30,50,.5)'; g.beginPath(); g.arc(R() * s, R() * s, 1.2, 0, 7); g.fill(); }
  }),
  jade: () => canvasTex('jade', (g, s) => {
    const gr = g.createLinearGradient(0, 0, s, s);
    gr.addColorStop(0, '#2fae72'); gr.addColorStop(0.5, '#4fd396'); gr.addColorStop(1, '#1f8a5a');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 14; i++) {
      g.strokeStyle = `rgba(${R() < 0.5 ? '230,255,240' : '10,70,40'},${0.25 + R() * 0.35})`;
      g.lineWidth = 1 + R() * 3;
      g.beginPath(); g.moveTo(R() * s, 0);
      g.bezierCurveTo(R() * s, s * 0.3, R() * s, s * 0.7, R() * s, s); g.stroke();
    }
  }),
  // Or royal : velours pourpre brodé de fleurons d'or (récompense de la série de 7 jours).
  royal: () => canvasTex('royal', (g, s) => {
    const gr = g.createLinearGradient(0, 0, s, s);
    gr.addColorStop(0, '#6a1f8a'); gr.addColorStop(1, '#3a0d5a');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 32) for (let x = (y / 32) % 2 ? 16 : 0; x < s; x += 32) {
      g.fillStyle = '#ffc83d';
      g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 5, y); g.lineTo(x, y + 7); g.lineTo(x - 5, y); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,240,180,.8)'; g.beginPath(); g.arc(x, y, 1.5, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(255,200,61,.55)'; g.lineWidth = 2;
    for (let y = 16; y < s; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke(); }
  }),
  royalE: () => canvasTex('royal:e', (g, s) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 32) for (let x = (y / 32) % 2 ? 16 : 0; x < s; x += 32) { g.fillStyle = '#ffb000'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
  }),
  // Éclat du champion : or blanc nacré (récompense de 5 badges).
  eclat: () => canvasTex('eclat', (g, s) => {
    const gr = g.createRadialGradient(s * 0.3, s * 0.3, 10, s / 2, s / 2, s * 0.8);
    gr.addColorStop(0, '#fffdf0'); gr.addColorStop(0.5, '#ffe9a8'); gr.addColorStop(1, '#f0c060');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${0.4 + R() * 0.6})`; g.beginPath(); const x = R() * s, y = R() * s, r = 1 + R() * 3; g.moveTo(x, y - r * 2); g.lineTo(x + r * 0.5, y); g.lineTo(x, y + r * 2); g.lineTo(x - r * 0.5, y); g.fill(); }
  }),
  // Or rose : récompense du parrainage (toi et l'ami que tu as fait venir).
  orrose: () => canvasTex('orrose', (g, s) => {
    const gr = g.createLinearGradient(0, 0, s, s);
    gr.addColorStop(0, '#ffd9cf'); gr.addColorStop(0.5, '#f0a890'); gr.addColorStop(1, '#c87a68');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 18; i++) { g.strokeStyle = `rgba(255,240,235,${0.25 + R() * 0.35})`; g.lineWidth = 2 + R() * 4; g.beginPath(); const y = R() * s; g.moveTo(0, y); g.bezierCurveTo(s * 0.3, y - 30, s * 0.7, y + 30, s, y); g.stroke(); }
  }),
  bronze: () => canvasTex('bronze', (g, s) => {
    g.fillStyle = '#b07a3a'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 40; i++) {
      const x = R() * s, y = R() * s, r = 8 + R() * 26;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(70,190,150,.8)'); gr.addColorStop(1, 'rgba(70,190,150,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '255,220,160' : '60,30,10'},.25)`; g.fillRect(R() * s, R() * s, 2, 2); }
  }),
  argent: () => canvasTex('argent', (g, s) => {
    g.fillStyle = '#c9d2de'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y++) { g.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '90,100,120'},${R() * 0.22})`; g.fillRect(0, y, s, 1); }
    for (let i = 0; i < 8; i++) { g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 2; g.beginPath(); const y = R() * s; g.moveTo(0, y); g.lineTo(s, y + (R() - 0.5) * 10); g.stroke(); }
  }),
  fantome: () => canvasTex('fantome', (g, s) => {
    g.fillStyle = '#bff4ff'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 18; i++) {
      const x = R() * s;
      const gr = g.createLinearGradient(x, 0, x + 30, s);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(120,210,255,0)');
      g.fillStyle = gr; g.fillRect(x - 12, 0, 24 + R() * 20, s);
    }
  }),
  diamant: () => canvasTex('diamant', (g, s) => {
    // Facettes triangulaires de bleus clairs
    const n = 8, c = s / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < 2; k++) {
      const l = 70 + R() * 28;
      g.fillStyle = `hsl(${190 + R() * 30}, ${40 + R() * 40}%, ${l}%)`;
      g.beginPath();
      if (k) { g.moveTo(i * c, j * c); g.lineTo(i * c + c, j * c); g.lineTo(i * c, j * c + c); } else { g.moveTo(i * c + c, j * c); g.lineTo(i * c + c, j * c + c); g.lineTo(i * c, j * c + c); }
      g.closePath(); g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1;
    for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * c, 0); g.lineTo(i * c, s); g.moveTo(0, i * c); g.lineTo(s, i * c); g.moveTo(i * c, 0); g.lineTo(0, i * c); g.stroke(); }
  }),
  diamantE: () => canvasTex('diamant:e', (g, s) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 40; i++) { const x = R() * s, y = R() * s; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x + 4, y); g.moveTo(x, y - 4); g.lineTo(x, y + 4); g.stroke(); }
  }),
  lave: () => canvasTex('lave', (g, s) => {
    g.fillStyle = '#2a1a1a'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '70,50,50' : '15,8,8'},.6)`; g.fillRect(R() * s, R() * s, 3, 3); }
    lavaCracks(g, s, '#ff6a1a');
  }),
  laveE: () => canvasTex('lave:e', (g, s) => { g.fillStyle = '#000'; g.fillRect(0, 0, s, s); lavaCracks(g, s, '#ffb040'); }),
};

// Mêmes fissures pour la couleur et la lueur : graine fixe.
function lavaCracks(g, s, color) {
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.strokeStyle = color; g.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    let x = r() * s, y = r() * s;
    g.lineWidth = 1.5 + r() * 3;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 50; g.lineTo(x, y); }
    g.stroke();
  }
}

// ---------- Matières par tenue ----------
// main : tissus et accessoires ; face : peau ; acc : accessoires ajoutés.
export const SKIN_LOOKS = {
  nuit: { map: 'nuit', emap: 'nuitE', ei: 1.1, metal: 0.2, rough: 0.45, face: '#c9d4ff', acc: 'lune' },
  corail: { map: 'corail', metal: 0, rough: 0.75, face: '#ffd0c4', acc: 'corail' },
  jade: { map: 'jade', metal: 0.05, rough: 0.18, face: '#c8f2d8', acc: 'jade' },
  bronze: { map: 'bronze', metal: 0.85, rough: 0.42, face: '#e7b27a', acc: 'laurier' },
  argent: { map: 'argent', metal: 0.95, rough: 0.22, face: '#eef2f8', faceMetal: 0.4, acc: 'couronne' },
  fantome: { map: 'fantome', metal: 0, rough: 0.3, emissive: '#5fd8ff', ei: 0.45, face: '#e8fbff', ghost: true, acc: 'feux' },
  diamant: { map: 'diamant', emap: 'diamantE', ei: 1.4, metal: 0.6, rough: 0.04, flat: true, face: '#e6f8ff', faceMetal: 0.3, acc: 'cristaux' },
  royal: { map: 'royal', emap: 'royalE', ei: 0.6, metal: 0.25, rough: 0.55, face: '#ffe0c8', acc: 'couronne' },
  eclat: { map: 'eclat', metal: 0.7, rough: 0.2, face: '#fff4dc', faceMetal: 0.3, emissive: '#ffe9a8', ei: 0.25, acc: 'laurier' },
  orrose: { map: 'orrose', metal: 0.8, rough: 0.25, face: '#ffe2d8', faceMetal: 0.3, acc: 'couronne' },
  lave: { map: 'lave', emap: 'laveE', ei: 1.6, metal: 0.1, rough: 0.8, face: '#5a3a34', pulse: true, acc: 'flammes' },
};

export const getTex = (name) => (name ? TEX[name]() : null);

// ---------- Accessoires (forme de la silhouette) ----------
const M = (color, o = {}) => {
  const m = new THREE.MeshStandardMaterial({ color, metalness: o.metal ?? 0.3, roughness: o.rough ?? 0.4, emissive: o.emissive || 0x000000, emissiveIntensity: o.ei ?? 1, transparent: !!o.opacity, opacity: o.opacity ?? 1, flatShading: !!o.flat });
  return m;
};

export function buildAccessory(kind, top) {
  const g = new THREE.Group();
  const anim = [];
  const y = top;
  if (kind === 'lune') {
    const moon = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 8, 24, Math.PI * 1.3), M('#fff4c0', { emissive: '#ffe48a', ei: 0.9 }));
    moon.position.set(0.32, y + 0.32, 0);
    moon.rotation.z = 0.8;
    g.add(moon);
    const orbit = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.05), M('#ffffff', { emissive: '#bcd4ff', ei: 1.5 }));
      const a = (i / 3) * Math.PI * 2;
      st.position.set(Math.cos(a) * 0.42, y + 0.1, Math.sin(a) * 0.42);
      orbit.add(st);
    }
    g.add(orbit);
    anim.push({ o: orbit, spin: 1.2 }, { o: moon, bob: 0.05 });
  } else if (kind === 'corail') {
    const mat = M('#ff6f7a', { rough: 0.8, metal: 0 });
    for (const [x, z, r, h] of [[-0.16, 0, 0.25, 0.32], [0.14, -0.06, -0.2, 0.26], [0.02, -0.12, 0.05, 0.36]]) {
      const br = new THREE.Mesh(new THREE.ConeGeometry(0.05, h, 7), mat);
      br.position.set(x, y + h / 2 - 0.04, z);
      br.rotation.z = r;
      g.add(br);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), M('#ffc0b0', { rough: 0.7, metal: 0 }));
      tip.position.set(x - Math.sin(r) * h / 2, y + h - 0.04, z);
      g.add(tip);
    }
  } else if (kind === 'jade') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 8, 32), M('#3fd08a', { metal: 0.1, rough: 0.15 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y + 0.18;
    g.add(ring);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), M('#eafff2', { emissive: '#7affc0', ei: 0.6, rough: 0.1 }));
    gem.position.set(0, y + 0.26, 0.29);
    g.add(gem);
    anim.push({ o: ring, bob: 0.03 });
  } else if (kind === 'laurier') {
    const leaf = M('#c48a3a', { metal: 0.9, rough: 0.35 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      if (Math.abs(Math.sin(a / 2)) < 0.18) continue; // ouverture sur le front
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), leaf);
      l.scale.set(1.6, 0.45, 0.8);
      l.position.set(Math.sin(a) * 0.33, y + 0.02, -Math.cos(a) * 0.33);
      l.rotation.y = a;
      l.rotation.z = 0.5;
      g.add(l);
    }
  } else if (kind === 'couronne') {
    const mat = M('#eef2f8', { metal: 1, rough: 0.15 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.1, 18, 1, true), mat);
    band.material.side = THREE.DoubleSide;
    band.position.y = y + 0.12;
    g.add(band);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 5), mat);
      sp.position.set(Math.cos(a) * 0.2, y + 0.22, Math.sin(a) * 0.2);
      g.add(sp);
    }
    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), M('#7ab8ff', { emissive: '#3a7aff', ei: 0.8 }));
    gem.position.set(0, y + 0.13, 0.21);
    g.add(gem);
  } else if (kind === 'feux') {
    const orbit = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const w = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), M('#bff6ff', { emissive: '#5fd8ff', ei: 2, opacity: 0.8 }));
      const a = (i / 4) * Math.PI * 2;
      w.position.set(Math.cos(a) * 0.55, y - 0.25 + (i % 2) * 0.3, Math.sin(a) * 0.55);
      orbit.add(w);
    }
    g.add(orbit);
    anim.push({ o: orbit, spin: -1.6 });
  } else if (kind === 'cristaux') {
    const mat = M('#d8f6ff', { metal: 0.5, rough: 0.03, emissive: '#9fe8ff', ei: 0.5, flat: true });
    const crown = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), mat);
      c.scale.set(0.7, 1.8, 0.7);
      c.position.set(Math.cos(a) * 0.2, y + 0.2 + (i === 0 ? 0.05 : 0), Math.sin(a) * 0.2);
      crown.add(c);
    }
    g.add(crown);
    const orbit = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), mat);
      c.scale.set(0.8, 1.5, 0.8);
      const a = (i / 3) * Math.PI * 2;
      c.position.set(Math.cos(a) * 0.6, y - 0.15, Math.sin(a) * 0.6);
      orbit.add(c);
    }
    g.add(orbit);
    anim.push({ o: orbit, spin: 0.9 }, { o: crown, spin: 0.4 });
  } else if (kind === 'flammes') {
    const flame = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const h = 0.18 + (i % 2) * 0.1;
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.06, h, 6), M('#ffb040', { emissive: '#ff5a00', ei: 2.2, opacity: 0.9 }));
      f.position.set(Math.cos(a) * 0.22, y + 0.06 + h / 2, Math.sin(a) * 0.22);
      flame.add(f);
    }
    g.add(flame);
    anim.push({ o: flame, flick: 1 });
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { group: g, anim };
}
