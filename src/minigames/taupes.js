// Mini-jeu « Tape-Taupes » (famille Course et collecte) : des taupes dorées
// sortent de leurs trous. Cours-y et tape-les avant les autres. Gare aux taupes
// à piques, et vise la taupe royale qui vaut trois points.
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { makeCourt, clampRect, SHARED_GOLD } from './decor.js';
import { sfx } from '../audio/audio.js';
import { rand, angleDiff, shuffle } from '../engine/util.js';

const W = 8.0, D = 5.6, COLS = 5, ROWS = 3, SX = 3.3, SZ = 3.6, REACH = 1.45;

function makeMole() {
  const g = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 0.7, roughness: 0.3 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 0.6, 6, 14), furMat);
  body.position.y = 0.55;
  body.castShadow = true;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshStandardMaterial({ color: 0xff7aa0 }));
  nose.position.set(0, 0.85, 0.48);
  const eyeM = new THREE.MeshBasicMaterial({ color: 0x1a0f20 });
  for (const s of [-0.18, 0.18]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), eyeM); e.position.set(s, 1.05, 0.42); g.add(e); }
  // Casque à piques (taupe piégée) et couronne (taupe royale)
  const helm = new THREE.Group();
  const hm = new THREE.MeshStandardMaterial({ color: 0x4a3a5a, metalness: 0.6, roughness: 0.4 });
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), hm);
  cap.position.y = 1.0;
  helm.add(cap);
  for (let i = 0; i < 5; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.35, 6), hm); const a = (i / 5) * Math.PI * 2; sp.position.set(Math.cos(a) * 0.3, 1.35, Math.sin(a) * 0.3); helm.add(sp); }
  const crown = new THREE.Group();
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12, 1, true), SHARED_GOLD);
  band.userData.sharedMat = true;
  band.material.side = THREE.DoubleSide;
  band.position.y = 1.32;
  crown.add(band);
  for (let i = 0; i < 5; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 5), new THREE.MeshStandardMaterial({ color: 0xff3a6a })); const a = (i / 5) * Math.PI * 2; sp.position.set(Math.cos(a) * 0.3, 1.5, Math.sin(a) * 0.3); crown.add(sp); }
  g.add(body, nose, helm, crown);
  return { g, furMat, helm, crown };
}

export class Taupes extends MiniGame {
  static meta = {
    id: 'taupes', name: 'Tape-Taupes', family: 'collecte', world: 'plaine', duration: 60,
    rule: 'Cours vers les taupes dorées et tape-les avant les autres ! Évite celles qui portent un casque à piques.',
    controls: { action: 'Taper', jump: 'Sauter' },
    tips: ['La taupe royale vaut 3 points', 'Taper une taupe à piques t\'étourdit'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'plaine');
    makeCourt(this.group, W, D, { a: '#bfe89a', b: '#acdc88', line: '#e0b04a' });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x9a6a3a, roughness: 0.9 });
    const holeMat = new THREE.MeshBasicMaterial({ color: 0x1e120e });
    this.holes = [];
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
      const x = (c - (COLS - 1) / 2) * SX, z = (r - (ROWS - 1) / 2) * SZ;
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.62, 24), holeMat);
      hole.rotation.x = -Math.PI / 2;
      hole.position.set(x, 0.02, z);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.13, 8, 24), rimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(x, 0.06, z);
      rim.receiveShadow = true;
      const m = makeMole();
      m.g.position.set(x, -1.6, z);
      this.group.add(hole, rim, m.g);
      this.holes.push({ x, z, ...m, state: 'down', t: 0, up: 0, kind: 0, y: -1.6 });
    }
    this.popT = 0.6;
  }

  spawn() {
    const pts = [[-6.5, -4.6], [6.5, -4.6], [-6.5, 4.6], [6.5, 4.6]];
    this.fighters.forEach((f, i) => { f.reset(pts[i][0], pts[i][1], 0); f.score = 0; });
  }

  camera() { return { pos: new THREE.Vector3(0, 17, 15), look: new THREE.Vector3(0, -1, 0.8) }; }
  constrain(f) {
    clampRect(f, W, D);
    for (const h of this.holes) {
      if (h.state === 'down') continue;
      const dx = f.x - h.x, dz = f.z - h.z, l = Math.hypot(dx, dz), m = 0.55 + f.radius * 0.7;
      if (l < m && l > 1e-4) { f.x = h.x + (dx / l) * m; f.z = h.z + (dz / l) * m; }
    }
  }

  pop() {
    const free = shuffle(this.holes.filter((h) => h.state === 'down'));
    const n = Math.min(free.length, this.time > 35 ? 3 : 2);
    for (let i = 0; i < n; i++) {
      const h = free[i];
      const r = Math.random();
      h.kind = r < (this.variant ? 0.3 : 0.2) ? 1 : r > 0.93 ? 2 : 0; // 1 = piques, 2 = royale
      h.state = 'rise'; h.t = 0;
      h.up = (this.variant ? rand(1.0, 1.6) : rand(1.3, 2.1)) + (h.kind === 2 ? -0.3 : 0);
      h.helm.visible = h.kind === 1;
      h.crown.visible = h.kind === 2;
      h.furMat.color.set(h.kind === 1 ? 0xb08a6a : 0xffc83d);
    }
  }

  onAction(f) {
    if (f.actCd > 0 || f.stun > 0) return;
    f.actCd = 0.35;
    f.model.swing();
    sfx.whoosh();
    const fx = Math.sin(f.facing), fz = Math.cos(f.facing);
    let best = null, bd = REACH;
    for (const h of this.holes) {
      if (h.state !== 'up' && h.state !== 'rise') continue;
      const dx = h.x - f.x, dz = h.z - f.z, d = Math.hypot(dx, dz);
      if (d < bd && (d < 0.9 || (dx * fx + dz * fz) / d > 0.3)) { bd = d; best = h; }
    }
    if (!best) return;
    best.state = 'bonk'; best.t = 0;
    this.fx.ring(best.x, 0.8, best.z, 0xfff0b0, 1.2, 0.25);
    if (best.kind === 1) {
      f.score = Math.max(0, f.score - 1);
      f.stun = 1.1;
      f.model.hitFlash();
      sfx.bonk(); sfx.locked();
      this.stage.addShake(0.25);
      this.fx.sparkBurst(best.x, 1.2, best.z, 18, [0.7, 0.6, 0.9], 5, 0.4, 0.35);
      this.events.push({ type: 'msg', text: f.def.name + ' : aïe, des piques !', color: '#ff6b6b' });
    } else {
      const v = best.kind === 2 ? 3 : 1;
      f.score += v;
      sfx.bonk(); sfx.coin(f.score);
      this.stage.addShake(0.15);
      this.fx.coinBurst(best.x, 1.3, best.z, v * 4, 4, 0.2);
      if (v > 1) this.events.push({ type: 'msg', text: f.def.name + ' tape la taupe royale !', color: f.color });
    }
  }

  updateGame(dt) {
    if (this.state === 'play') {
      this.popT -= dt;
      if (this.popT <= 0) { this.popT = this.time > 35 ? 0.85 : 1.15; this.pop(); }
    }
    for (const h of this.holes) {
      h.t += dt;
      let ty = -1.6;
      if (h.state === 'rise') { ty = 0; if (h.t > 0.18) { h.state = 'up'; h.t = 0; } }
      else if (h.state === 'up') { ty = 0; if (h.t > h.up || this.state !== 'play') { h.state = 'sink'; h.t = 0; } }
      else if (h.state === 'bonk') { ty = -0.6; h.g.scale.y = 0.6; if (h.t > 0.25) { h.state = 'sink'; h.t = 0; } }
      else if (h.state === 'sink') { ty = -1.6; if (h.t > 0.35) { h.state = 'down'; h.g.scale.y = 1; } }
      h.y += (ty - h.y) * Math.min(1, dt * (h.state === 'rise' ? 22 : 12));
      h.g.position.y = h.y;
      if (h.state !== 'bonk') h.g.scale.y += (1 - h.g.scale.y) * Math.min(1, dt * 10);
    }
  }

  updateVisuals() {
    this.bd.update(this.vt);
    for (const h of this.holes) h.g.rotation.y = Math.sin(this.vt * 3 + h.x) * 0.4;
  }

  aliveSides() { return new Set(this.fighters.map((f) => f.team)); }
  rankScore(f) { return this.fighters.filter((o) => o.team === f.team).reduce((s, o) => s + o.score, 0); }
  hudInfo(f) { return { kind: 'coins', value: f.score + ' taupes' }; }

  botThink(f, b, lvl) {
    b.face = null;
    let best = null, bs = -Infinity;
    for (const h of this.holes) {
      if (h.state !== 'up' && h.state !== 'rise') continue;
      if (h.kind === 1 && Math.random() < 0.5 + lvl.dodge * 0.5) continue;
      const d = Math.hypot(h.x - f.x, h.z - f.z);
      const s = (h.kind === 2 ? 4 : 1) * 3 - d - (d / 6.6 > h.up - h.t ? 4 : 0);
      if (s > bs) { bs = s; best = h; }
    }
    if (!best) { this.steer(b, f.x, f.z, 0, 0, 2); return; }
    const d = Math.hypot(best.x - f.x, best.z - f.z);
    if (d < REACH - 0.2) {
      const aim = Math.atan2(best.x - f.x, best.z - f.z);
      b.face = aim; b.mx = 0; b.mz = 0;
      if (Math.abs(angleDiff(f.facing, aim)) < 0.9 && Math.random() < 0.55 + lvl.aggr * 0.45) b.act = true;
      return;
    }
    this.steer(b, f.x, f.z, best.x + rand(-1, 1) * lvl.err * 0.4, best.z + rand(-1, 1) * lvl.err * 0.4, 0.8);
  }
}
