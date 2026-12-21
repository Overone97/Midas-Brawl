// Mini-jeu « Peinture Dorée » (famille Course et collecte) : chaque pas peint le
// sol à ta couleur. À la fin, le camp qui couvre le plus de dalles gagne.
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { makeCourt, clampRect } from './decor.js';
import { sfx } from '../audio/audio.js';
import { rand } from '../engine/util.js';

const W = 8.4, D = 6;
const NX = 16, NZ = 12;
const CW = (2 * W) / NX, CD = (2 * D) / NZ;

export class Peinture extends MiniGame {
  static meta = {
    id: 'peinture', name: 'Peinture Dorée', family: 'collecte', world: 'plaine', duration: 15, // demande d'Alan : manches courtes
    rule: 'Cours partout pour peindre le sol à ta couleur : le plus de dalles gagne !',
    controls: { action: 'Éclaboussure', jump: 'Sauter' },
    tips: ['L\'éclaboussure peint tout autour de toi', 'Repasse sur les dalles des autres'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'plaine');
    makeCourt(this.group, W, D, { a: '#fff4e0', b: '#fff4e0', line: '#e6d2b0', tiles: 1 });
    this.owner = new Int8Array(NX * NZ).fill(-1);
    const geo = new THREE.BoxGeometry(CW * 0.94, 0.06, CD * 0.94);
    this.cells = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }), NX * NZ);
    this.cells.receiveShadow = true;
    const m = new THREE.Matrix4();
    const c = new THREE.Color('#fff1d0');
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
      const k = i * NZ + j;
      m.makeTranslation(-W + (i + 0.5) * CW, 0.02, -D + (j + 0.5) * CD);
      this.cells.setMatrixAt(k, m);
      this.cells.setColorAt(k, (i + j) % 2 ? c : new THREE.Color('#f7e4c0'));
    }
    this.group.add(this.cells);
    this.pop = new Float32Array(NX * NZ);
  }

  spawn() {
    const pts = [[-6, -4], [6, -4], [-6, 4], [6, 4]];
    this.fighters.forEach((f, i) => { f.reset(pts[i][0], pts[i][1], Math.atan2(-pts[i][0], -pts[i][1])); });
    this.colors = this.fighters.map((f) => new THREE.Color(this.colorOf(f)));
  }

  camera() { return { pos: new THREE.Vector3(0, 17, 16), look: new THREE.Vector3(0, -1, 0.8) }; }
  constrain(f) { clampRect(f, W, D); }

  cellAt(x, z) {
    const i = Math.floor((x + W) / CW), j = Math.floor((z + D) / CD);
    if (i < 0 || j < 0 || i >= NX || j >= NZ) return -1;
    return i * NZ + j;
  }

  paint(k, f) {
    if (k < 0) return false;
    const idx = this.fighters.indexOf(f);
    const team = this.fighters.findIndex((o) => o.team === f.team);
    if (this.owner[k] === team) return false;
    this.owner[k] = team;
    this.cells.setColorAt(k, this.colors[idx]);
    this.cells.instanceColor.needsUpdate = true;
    this.pop[k] = 1;
    return true;
  }

  onAction(f) {
    if (f.actCd > 0) return;
    f.actCd = 2.6;
    let n = 0;
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      if (Math.abs(dx) + Math.abs(dz) > 3) continue;
      if (this.paint(this.cellAt(f.x + dx * CW, f.z + dz * CD), f)) n++;
    }
    const c = this.colors[this.fighters.indexOf(f)];
    this.fx.sparkBurst(f.x, 0.4, f.z, 30, [c.r, c.g, c.b], 7, 0.5, 0.5);
    this.fx.ring(f.x, 0.1, f.z, c.getHex(), 2.4, 0.35);
    f.model.squashV -= 4;
    sfx.splash();
    void n;
  }

  updateGame(dt) {
    if (this.state !== 'play') return;
    for (const f of this.fighters) {
      if (f.y < 0.3 && this.paint(this.cellAt(f.x, f.z), f) && Math.random() < 0.25) sfx.coin(Math.floor(Math.random() * 6));
    }
  }

  updateVisuals(dt) {
    this.bd.update(this.vt);
    // Petit rebond des dalles fraîchement peintes
    const m = new THREE.Matrix4();
    let any = false;
    for (let k = 0; k < this.pop.length; k++) {
      if (this.pop[k] <= 0) continue;
      this.pop[k] = Math.max(0, this.pop[k] - dt * 4);
      const i = Math.floor(k / NZ), j = k % NZ;
      const s = 1 + Math.sin(this.pop[k] * Math.PI) * 0.25;
      m.makeScale(s, 1 + this.pop[k] * 3, s).setPosition(-W + (i + 0.5) * CW, 0.02 + this.pop[k] * 0.1, -D + (j + 0.5) * CD);
      this.cells.setMatrixAt(k, m);
      any = true;
    }
    if (any) this.cells.instanceMatrix.needsUpdate = true;
  }

  teamCells(f) {
    const team = this.fighters.findIndex((o) => o.team === f.team);
    let n = 0;
    for (let k = 0; k < this.owner.length; k++) if (this.owner[k] === team) n++;
    return n;
  }

  // Personne n'est éliminé : la manche va au bout du chrono.
  aliveSides() { return new Set(this.fighters.map((f) => f.team)); }
  rankScore(f) { return this.teamCells(f); }
  hudInfo(f) { return { kind: 'coins', value: Math.round((this.teamCells(f) / (NX * NZ)) * 100) + ' %' }; }

  botThink(f, b, lvl) {
    const team = this.fighters.findIndex((o) => o.team === f.team);
    // Cherche la zone la plus « rentable » à portée
    let best = null, bs = -Infinity;
    for (let t = 0; t < 14; t++) {
      const x = rand(-W + 0.6, W - 0.6), z = rand(-D + 0.6, D - 0.6);
      let gain = 0;
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const k = this.cellAt(x + dx * CW, z + dz * CD);
        if (k >= 0 && this.owner[k] !== team) gain += this.owner[k] >= 0 ? 1.4 : 1;
      }
      const s = gain - Math.hypot(x - f.x, z - f.z) * 0.35;
      if (s > bs) { bs = s; best = [x, z]; }
    }
    const mem = b.mem;
    if (!mem.goal || Math.hypot(mem.goal[0] - f.x, mem.goal[1] - f.z) < 0.8 || Math.random() < 0.15) mem.goal = best;
    this.steer(b, f.x, f.z, mem.goal[0], mem.goal[1], 0.2);
    let around = 0;
    for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      const k = this.cellAt(f.x + dx * CW, f.z + dz * CD);
      if (k >= 0 && this.owner[k] !== team) around++;
    }
    if (around > 9 - lvl.aggr * 3 && f.actCd <= 0) b.act = true;
  }
}
