// Mini-jeu « Balles Rebondissantes » (famille Lancer) : des boules d'or rebondissent
// dans l'arène. Attrape-en une, lance-la : une boule lancée reste brûlante
// pendant trois rebonds. Trois touches et c'est la statue.
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { makeCourt, clampRect } from './decor.js';
import { sfx } from '../audio/audio.js';
import { rand, angleDiff, TAU } from '../engine/util.js';

const W = 8.4, D = 6, BR = 0.38;

export class Balles extends MiniGame {
  static meta = {
    id: 'balles', name: 'Balles Rebondissantes', family: 'lancer', world: 'cour', duration: 90,
    rule: 'Attrape les boules qui rebondissent et lance-les sur les autres : trois touches et c\'est la statue !',
    controls: { action: 'Attraper / Lancer', jump: 'Sauter' },
    tips: ['Une boule rouge est dangereuse', 'Saute au-dessus des tirs'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'cour');
    makeCourt(this.group, W, D, { a: '#ffd0e0', b: '#f6b8cf', line: '#d08a3a', wallH: 0.9 });
    this.balls = [];
    const geo = new THREE.SphereGeometry(BR, 20, 14);
    const n = this.variant ? 5 : 4;
    for (let k = 0; k < n; k++) {
      const mat = new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.2, emissive: 0x000000 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      this.group.add(mesh);
      const a = rand(0, TAU);
      this.balls.push({ x: rand(-3, 3), z: rand(-2, 2), y: BR, vx: Math.cos(a) * 5, vz: Math.sin(a) * 5, vy: 0, hot: 0, by: null, holder: null, mesh });
    }
  }

  spawn() {
    const pts = [[-6, -4], [6, -4], [-6, 4], [6, 4]];
    this.fighters.forEach((f, i) => { f.reset(pts[i][0], pts[i][1], Math.atan2(-pts[i][0], -pts[i][1])); f.hp = 4; f.carry = null; });
  }

  camera() { return { pos: new THREE.Vector3(0, 17, 16), look: new THREE.Vector3(0, -1, 0.8) }; }
  constrain(f) { clampRect(f, W, D); }
  speedMul(f) { return f.carry ? 0.88 : 1; }

  dropCarry(f) {
    const b = f.carry;
    if (!b) return;
    b.holder = null; f.carry = null; b.hot = 0; b.vy = 3;
  }

  onAction(f) {
    if (f.actCd > 0) return;
    if (f.carry) {
      const b = f.carry;
      f.carry = null; b.holder = null;
      const sp = this.variant ? 19 : 17;
      b.vx = Math.sin(f.facing) * sp; b.vz = Math.cos(f.facing) * sp; b.vy = 1.5;
      b.y = 1.2; b.x = f.x + Math.sin(f.facing) * 0.6; b.z = f.z + Math.cos(f.facing) * 0.6;
      b.hot = 2; b.by = f;
      f.actCd = 0.2;
      f.model.swing();
      sfx.throw();
      return;
    }
    let best = null, bd = 1.5;
    for (const b of this.balls) {
      if (b.holder) continue;
      const d = Math.hypot(b.x - f.x, b.z - f.z);
      if (d < bd && (!b.hot || b.by === f || d < 1.1)) { bd = d; best = b; }
    }
    if (best) { best.holder = f; best.hot = 0; f.carry = best; f.actCd = 0.15; sfx.pickup(); }
  }

  hit(f, b) {
    if (!f.alive || f.invul > 0 || this.state !== 'play') return;
    f.hp--;
    if (b.by && b.by.team !== f.team) b.by.score++;
    f.invul = 1.6;
    const l = Math.hypot(b.vx, b.vz) || 1;
    this.knock(f, b.vx / l, b.vz / l, 9, 0.5, b.by);
    if (f.carry) this.dropCarry(f);
    if (f.hp <= 0) { this.eliminate(f, 'ko'); f.statue = true; }
  }

  updateGame(dt) {
    for (const b of this.balls) {
      if (b.holder) {
        const f = b.holder;
        if (!f.alive) { this.dropCarry(f); continue; }
        b.x = f.x; b.z = f.z; b.y = f.y + 2.0;
      } else {
        b.vy -= 18 * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        let bounced = false;
        if (b.y < BR) { b.y = BR; b.vy = Math.abs(b.vy) > 2 ? -b.vy * 0.55 : 0; }
        if (Math.abs(b.x) > W - BR) { b.x = Math.sign(b.x) * (W - BR); b.vx = -b.vx; bounced = true; }
        if (Math.abs(b.z) > D - BR) { b.z = Math.sign(b.z) * (D - BR); b.vz = -b.vz; bounced = true; }
        if (bounced) { sfx.bounce(); if (b.hot > 0) b.hot--; }
        // Les boules ne s'arrêtent jamais tout à fait
        const sp = Math.hypot(b.vx, b.vz);
        const min = b.hot ? 9 : 4.5;
        if (sp < min) { const a = sp > 0.1 ? Math.atan2(b.vz, b.vx) : rand(0, TAU); b.vx = Math.cos(a) * min; b.vz = Math.sin(a) * min; }
        if (!b.hot && sp > 7) { b.vx *= Math.exp(-0.8 * dt); b.vz *= Math.exp(-0.8 * dt); }
        for (const f of this.fighters) {
          if (!f.alive && !f.statue) continue;
          const d = Math.hypot(f.x - b.x, f.z - b.z);
          if (d < f.radius + BR && b.y > f.y - 0.2 && b.y < f.y + 1.7) {
            if (b.hot && f !== b.by && f.alive && (!b.by || b.by.team !== f.team)) { this.hit(f, b); b.hot = 0; }
            const nx = (b.x - f.x) / (d || 1), nz = (b.z - f.z) / (d || 1);
            const vn = b.vx * nx + b.vz * nz;
            if (vn < 0) { b.vx -= 2 * vn * nx; b.vz -= 2 * vn * nz; }
            b.x = f.x + nx * (f.radius + BR); b.z = f.z + nz * (f.radius + BR);
          }
        }
      }
      b.mesh.position.set(b.x, b.y, b.z);
      b.mesh.material.color.set(b.hot ? 0xff5a3a : 0xffc83d);
      b.mesh.material.emissive.setRGB(b.hot ? 0.5 : 0, b.hot ? 0.08 : 0, 0);
      if (b.hot && Math.random() < 0.6) this.fx.sparkBurst(b.x, b.y, b.z, 1, [1, 0.5, 0.2], 1, 0.3, 0.35);
    }
  }

  updateVisuals() { this.bd.update(this.vt); }
  hudInfo(f) { return { kind: 'hearts', value: Math.max(0, f.hp), max: 4 }; }
  rankScore(f) { return Math.max(0, f.hp) * 10 + f.score; }

  botThink(f, b, lvl) {
    b.face = null;
    // Esquive des boules brûlantes
    for (const ball of this.balls) {
      if (!ball.hot || ball.by === f || ball.holder) continue;
      const rx = f.x - ball.x, rz = f.z - ball.z;
      const vv = ball.vx * ball.vx + ball.vz * ball.vz;
      const tc = (rx * ball.vx + rz * ball.vz) / (vv || 1);
      if (tc > 0 && tc < 0.4 && Math.hypot(ball.x + ball.vx * tc - f.x, ball.z + ball.vz * tc - f.z) < 1 && Math.random() < lvl.dodge) b.jump = true;
    }
    if (f.carry) {
      const ne = this.nearestEnemy(f);
      if (!ne) return;
      const t = ne.d / 17;
      const px = ne.f.x + ne.f.vx * t * (lvl.err < 0.2 ? 1 : 0.4), pz = ne.f.z + ne.f.vz * t * (lvl.err < 0.2 ? 1 : 0.4);
      const aim = Math.atan2(px - f.x, pz - f.z) + rand(-1, 1) * lvl.err * 0.5;
      b.face = aim;
      if (ne.d > 7) this.steer(b, f.x, f.z, ne.f.x, ne.f.z, 0); else { b.mx = 0; b.mz = 0; }
      if (Math.abs(angleDiff(f.facing, aim)) < 0.15 && ne.d < 8) b.act = Math.random() < lvl.aggr * 0.45;
      return;
    }
    let best = null, bd = Infinity;
    for (const ball of this.balls) {
      if (ball.holder || (ball.hot && ball.by !== f)) continue;
      const d = Math.hypot(ball.x - f.x, ball.z - f.z);
      if (d < bd) { bd = d; best = ball; }
    }
    if (best) {
      this.steer(b, f.x, f.z, best.x + best.vx * 0.25, best.z + best.vz * 0.25, 0);
      if (bd < 1.4) b.act = true;
    } else this.steer(b, f.x, f.z, -f.x * 0.3, -f.z * 0.3, 0.5);
  }
}
