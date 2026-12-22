// Emotes : une bulle dessinée au-dessus de la tête et un petit son.
// Quatre provocations amicales, sans chat (donc sans toxicité).
import * as THREE from 'three';
import { sfx, cry } from '../audio/audio.js';
import { nativeRandom } from '../engine/util.js';

export const EMOTES = [
  { id: 1, name: 'Rire' },
  { id: 2, name: 'Clin d\'œil doré' },
  { id: 3, name: 'Grimace' },
  { id: 4, name: 'Pièce qui tourne' },
];

const INK = '#2a1630';
let textures = null;

function bubble(g) {
  g.fillStyle = '#fff8e6';
  g.strokeStyle = INK;
  g.lineWidth = 7;
  g.beginPath();
  g.arc(64, 58, 50, 0, Math.PI * 2);
  g.moveTo(52, 104); g.lineTo(64, 124); g.lineTo(76, 104);
  g.fill(); g.stroke();
  g.fillStyle = '#fff8e6';
  g.fillRect(50, 96, 28, 10);
}

function face(g, color) {
  const grd = g.createRadialGradient(54, 44, 6, 64, 58, 36);
  grd.addColorStop(0, '#fff6c0'); grd.addColorStop(1, color);
  g.fillStyle = grd; g.strokeStyle = INK; g.lineWidth = 5;
  g.beginPath(); g.arc(64, 58, 33, 0, Math.PI * 2); g.fill(); g.stroke();
}

const DRAW = {
  1(g) { // Rire : yeux plissés, grande bouche ouverte
    face(g, '#ffc83d');
    g.lineWidth = 5; g.strokeStyle = INK; g.lineCap = 'round';
    g.beginPath(); g.moveTo(46, 52); g.lineTo(54, 46); g.lineTo(62, 52); g.stroke();
    g.beginPath(); g.moveTo(66, 52); g.lineTo(74, 46); g.lineTo(82, 52); g.stroke();
    g.fillStyle = INK; g.beginPath(); g.moveTo(44, 62); g.quadraticCurveTo(64, 92, 84, 62); g.closePath(); g.fill();
    g.fillStyle = '#ff6a7a'; g.beginPath(); g.arc(64, 78, 8, Math.PI, 0); g.fill();
  },
  2(g) { // Clin d'œil doré + étincelle
    face(g, '#ffb52e');
    g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.arc(52, 52, 5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(68, 52); g.quadraticCurveTo(76, 46, 84, 52); g.stroke();
    g.beginPath(); g.moveTo(48, 68); g.quadraticCurveTo(64, 80, 80, 66); g.stroke();
    g.fillStyle = '#fff';
    star(g, 94, 26, 13);
    g.fillStyle = '#ffe27a'; star(g, 94, 26, 8);
  },
  3(g) { // Grimace : yeux en spirale, langue tirée
    face(g, '#9fe07a');
    g.strokeStyle = INK; g.lineWidth = 4; g.lineCap = 'round';
    for (const cx of [50, 78]) { g.beginPath(); for (let a = 0; a < 12; a += 0.3) g.lineTo(cx + Math.cos(a) * a * 0.75, 50 + Math.sin(a) * a * 0.75); g.stroke(); }
    g.lineWidth = 5; g.beginPath(); g.moveTo(46, 70); g.lineTo(82, 70); g.stroke();
    g.fillStyle = '#ff5a7a'; g.beginPath(); g.moveTo(56, 70); g.lineTo(56, 80); g.arc(64, 80, 8, Math.PI, 0, true); g.lineTo(72, 70); g.closePath(); g.fill(); g.stroke();
  },
  4(g) { // Pièce d'or à la couronne
    const grd = g.createRadialGradient(54, 44, 4, 64, 58, 36);
    grd.addColorStop(0, '#fff3b0'); grd.addColorStop(0.6, '#ffc83d'); grd.addColorStop(1, '#d08a10');
    g.fillStyle = grd; g.strokeStyle = INK; g.lineWidth = 5;
    g.beginPath(); g.arc(64, 58, 33, 0, Math.PI * 2); g.fill(); g.stroke();
    g.strokeStyle = '#b06a00'; g.lineWidth = 3; g.beginPath(); g.arc(64, 58, 25, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#b06a00';
    g.beginPath(); g.moveTo(48, 68); g.lineTo(46, 48); g.lineTo(56, 58); g.lineTo(64, 44); g.lineTo(72, 58); g.lineTo(82, 48); g.lineTo(80, 68); g.closePath(); g.fill();
  },
};

function star(g, x, y, r) {
  g.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, rr = i % 2 ? r * 0.35 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.fill();
}

function getTextures() {
  if (textures) return textures;
  textures = {};
  for (const e of EMOTES) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    bubble(g);
    DRAW[e.id](g);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    textures[e.id] = t;
  }
  return textures;
}

// Gère les bulles actives d'un écran (match, podium...).
export class Emotes {
  constructor() { this.list = []; }

  play(f, id) {
    if (!EMOTES[id - 1]) return;
    const now = performance.now();
    if (f._emoteAt && now - f._emoteAt < 900) return;
    f._emoteAt = now;
    const old = this.list.find((e) => e.f === f);
    if (old) this.kill(old);
    const mat = new THREE.SpriteMaterial({ map: getTextures()[id], depthTest: false, transparent: true, toneMapped: false });
    const sp = new THREE.Sprite(mat);
    sp.renderOrder = 10;
    sp.position.set(0, 3.2, 0);
    f.model.root.add(sp);
    this.list.push({ f, sp, t: 0, id });
    if (id === 1) { cry(f.def.cry, 1.4); setTimeout(() => cry(f.def.cry, 1.55), 170); }
    else if (id === 2) sfx.wink();
    else if (id === 3) sfx.raspberry();
    else [0, 2, 4].forEach((k, i) => setTimeout(() => sfx.coin(k), i * 90));
  }

  // Bot qui fanfaronne de temps en temps (purement visuel).
  maybeBot(f, chance = 0.5) {
    if (nativeRandom() < chance) setTimeout(() => this.play(f, 1 + Math.floor(nativeRandom() * 4)), 200 + nativeRandom() * 900);
  }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      e.t += dt;
      const pop = e.t < 0.18 ? e.t / 0.18 * 1.15 : e.t < 0.3 ? 1.15 - (e.t - 0.18) / 0.12 * 0.15 : 1;
      const s = 2.1 * pop;
      const spin = e.id === 4 ? Math.cos(e.t * 7) : 1;
      e.sp.scale.set(s * (e.id === 4 ? Math.max(0.15, Math.abs(spin)) : 1), s, 1);
      e.sp.position.y = 3.2 + Math.sin(e.t * 5) * 0.05 + (e.id === 1 ? Math.abs(Math.sin(e.t * 14)) * 0.08 : 0);
      e.sp.material.opacity = e.t > 1.6 ? Math.max(0, 1 - (e.t - 1.6) / 0.3) : 1;
      if (e.t > 1.9) this.kill(e);
    }
  }

  kill(e) {
    e.sp.removeFromParent();
    e.sp.material.dispose();
    this.list.splice(this.list.indexOf(e), 1);
  }

  clear() { while (this.list.length) this.kill(this.list[0]); }
}
