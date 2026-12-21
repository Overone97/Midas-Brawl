// Mini-jeu « Pluie de Pièces » (famille Course et collecte) : des pièces et des
// sacs d'or tombent du ciel. Ramasse-en le plus possible et bouscule les autres
// pour leur faire lâcher leur butin.
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { makeCourt, clampRect, SHARED_GOLD } from './decor.js';
import { sfx } from '../audio/audio.js';
import { rand, TAU } from '../engine/util.js';

const W = 8.4, D = 6;
const coinGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.08, 18);
coinGeo.rotateX(Math.PI / 2);
coinGeo.userData.shared = true;
const bagGeo = new THREE.SphereGeometry(0.42, 16, 12);
bagGeo.userData.shared = true;

export class Pluie extends MiniGame {
  static meta = {
    id: 'pluie', name: 'Pluie de Pièces', family: 'collecte', world: 'cour', duration: 60,
    rule: 'Attrape les pièces qui tombent du ciel et bouscule les autres pour leur voler leur or !',
    controls: { action: 'Bousculer', jump: 'Sauter' },
    tips: ['Les sacs valent 5 pièces', 'Une bousculade fait tomber l\'or des autres'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'cour');
    makeCourt(this.group, W, D, { a: '#bfe8d8', b: '#a6dcc8', line: '#e0b04a' });
    this.items = [];
    this.spawnT = 0.5;
  }

  spawn() {
    const pts = [[-5, -3], [5, -3], [-5, 3], [5, 3]];
    this.fighters.forEach((f, i) => { f.reset(pts[i][0], pts[i][1], 0); f.score = 0; });
  }

  camera() { return { pos: new THREE.Vector3(0, 17, 16), look: new THREE.Vector3(0, -1, 0.8) }; }
  constrain(f) { clampRect(f, W, D); }

  drop(x, z, value, y = 10, vx = 0, vz = 0, vy = 0) {
    const bag = value >= 5;
    const mesh = new THREE.Mesh(bag ? bagGeo : coinGeo, SHARED_GOLD);
    mesh.castShadow = true;
    mesh.userData.sharedMat = true;
    if (bag) mesh.scale.set(1, 1.15, 1);
    this.group.add(mesh);
    this.items.push({ x, z, y, vx, vz, vy, value, mesh, spin: rand(0, TAU), age: 0 });
  }

  onAction(f) {
    if (f.actCd > 0 || f.stun > 0) return;
    f.actCd = 0.6;
    const before = this.fighters.map((o) => o.stun);
    this.shove(f, 1.8, 1.0, 9);
    this.fighters.forEach((o, i) => {
      if (o !== f && o.stun > before[i] && o.team !== f.team && o.score > 0) {
        const lost = Math.min(o.score, Math.max(1, Math.ceil(o.score * 0.3)));
        o.score -= lost;
        for (let k = 0; k < lost; k++) {
          const a = rand(0, TAU), s = rand(2, 5);
          this.drop(o.x, o.z, 1, 1.2, Math.cos(a) * s, Math.sin(a) * s, rand(4, 7));
        }
      }
    });
  }

  updateGame(dt) {
    if (this.state === 'play') {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnT = this.time > 40 ? 0.18 : 0.3;
        this.drop(rand(-W + 0.5, W - 0.5), rand(-D + 0.5, D - 0.5), Math.random() < 0.06 ? 5 : 1, rand(9, 13));
      }
    }
    for (const it of this.items) {
      it.age += dt;
      if (it.y > 0.3 || it.vy > 0) {
        it.vy -= 22 * dt;
        it.x += it.vx * dt; it.z += it.vz * dt; it.y += it.vy * dt;
        it.x = Math.max(-W + 0.3, Math.min(W - 0.3, it.x));
        it.z = Math.max(-D + 0.3, Math.min(D - 0.3, it.z));
        if (it.y <= 0.3 && it.vy < 0) { it.y = 0.3; it.vy = 0; it.vx = 0; it.vz = 0; }
      }
      it.spin += dt * 4;
      it.mesh.position.set(it.x, it.y + (it.y <= 0.31 ? Math.sin(it.age * 4) * 0.06 : 0), it.z);
      it.mesh.rotation.y = it.spin;
      if (this.state !== 'play' || it.y > 1.8) continue;
      for (const f of this.fighters) {
        if (!f.alive || f.stun > 0.2) continue;
        if (Math.hypot(f.x - it.x, f.z - it.z) < 0.8 && it.y < f.y + 1.6) {
          f.score += it.value;
          it.dead = true;
          sfx.coin(f.score);
          this.fx.sparkBurst(it.x, it.y + 0.3, it.z, it.value > 1 ? 24 : 6, [1, 0.85, 0.35], 3, 0.35, 0.3);
          break;
        }
      }
    }
    this.items = this.items.filter((it) => {
      if (!it.dead) return true;
      this.group.remove(it.mesh);
      return false;
    });
  }

  updateVisuals() { this.bd.update(this.vt); }
  aliveSides() { return new Set(this.fighters.map((f) => f.team)); }
  teamScore(f) { return this.fighters.filter((o) => o.team === f.team).reduce((s, o) => s + o.score, 0); }
  rankScore(f) { return this.teamScore(f); }
  hudInfo(f) { return { kind: 'coins', value: f.score + ' pièces' }; }

  botThink(f, b, lvl) {
    let best = null, bs = -Infinity;
    for (const it of this.items) {
      if (it.y > 6) continue;
      const d = Math.hypot(it.x - f.x, it.z - f.z);
      const rival = this.fighters.some((o) => o !== f && Math.hypot(o.x - it.x, o.z - it.z) < d * 0.7);
      const s = it.value * 2 - d - (rival ? 2 : 0);
      if (s > bs) { bs = s; best = it; }
    }
    const ne = this.nearestEnemy(f);
    if (ne && ne.d < 1.7 && ne.f.score > 2 && f.actCd <= 0 && Math.random() < lvl.aggr * 0.7) {
      b.face = Math.atan2(ne.f.x - f.x, ne.f.z - f.z);
      b.act = true;
    } else b.face = null;
    if (best) this.steer(b, f.x, f.z, best.x + rand(-1, 1) * lvl.err, best.z + rand(-1, 1) * lvl.err, 0.1);
    else this.steer(b, f.x, f.z, 0, 0, 1);
  }
}
