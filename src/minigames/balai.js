// Mini-jeu « Balai du Roi » (famille Survie) : une barre d'or tourne au ras du
// sol. Saute au bon moment ! Elle accélère et change parfois de sens. Celui
// qu'elle touche est envoyé dans la mer d'or.
import { floorMaterial, stoneMaterial, rockMaterial, radialMaterial } from '../engine/materials.js';
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop, seaHeight } from '../engine/backdrop.js';
import { sfx } from '../audio/audio.js';
import { rand, TAU } from '../engine/util.js';

const R = 6.6, HALF = 0.55, BAR_Y = 0.75, PIVOT = 0.9;

export class Balai extends MiniGame {
  static meta = {
    id: 'balai', name: 'Balai du Roi', family: 'survie', world: 'volcan', duration: 90,
    rule: 'Saute par-dessus la barre d\'or qui tourne ! Elle accélère et change parfois de sens.',
    controls: { action: 'Sauter', jump: 'Sauter' },
    tips: ['Quand la barre rougit, elle va changer de sens', 'Près du centre, elle passe plus souvent'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'volcan');
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.5, R - 0.4, 1.4, 64), [
      stoneMaterial('#7a4a3a', 10, 1),
      radialMaterial({ a: '#f0d6b8', b: '#e4c4a0', line: '#d9a24a', rings: 6 }),
      rockMaterial('#5a3a2a'),
    ]);
    floor.position.y = -0.7;
    floor.receiveShadow = true;
    this.group.add(floor);
    for (let i = 1; i <= 3; i++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(i * 2 - 0.06, i * 2 + 0.06, 64), new THREE.MeshBasicMaterial({ color: 0xd9a24a }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.01;
      this.group.add(ring);
    }
    const pivot = new THREE.Mesh(new THREE.CylinderGeometry(PIVOT * 0.8, PIVOT, 1.6, 24), new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.25 }));
    pivot.position.y = 0.8;
    pivot.castShadow = true;
    this.group.add(pivot);
    this.barMat = new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 0.9, roughness: 0.25, emissive: 0xff2000, emissiveIntensity: 0 });
    this.bars = [];
    const nBars = this.variant ? 2 : 1;
    for (let k = 0; k < nBars; k++) {
      const g = new THREE.Group();
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 2 * R + 0.6, 16), this.barMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.y = 0.45;
      bar.castShadow = true;
      g.add(bar);
      for (const s of [-1, 1]) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), this.barMat);
        cap.position.set(s * (R + 0.3), 0.45, 0);
        g.add(cap);
      }
      this.group.add(g);
      this.bars.push({ g, off: (k * Math.PI) / 2 });
    }
    this.theta = 0;
    this.dir = 1;
    this.omega = this.variant ? 1.2 : 1.3;
    this.flipT = rand(12, 16);
    this.warnT = 0;
    this.period = Math.PI / nBars;
  }

  spawn() {
    this.fighters.forEach((f, i) => {
      const a = (i / this.fighters.length) * TAU + Math.PI / 3;
      f.reset(Math.cos(a) * 4.2, Math.sin(a) * 4.2, Math.atan2(-Math.cos(a), -Math.sin(a)));
      f.botMiss = false; f.botJumpAt = 0.3;
    });
  }

  camera() { return { pos: new THREE.Vector3(0, 15, 14.5), look: new THREE.Vector3(0, -0.6, 0.6) }; }
  speedMul() { return 0.85; }
  constrain(f) {
    const r = Math.hypot(f.x, f.z) || 1e-4;
    const lim = R - f.radius;
    if (r > lim) { f.x *= lim / r; f.z *= lim / r; }
    const m = PIVOT + f.radius * 0.8;
    if (r < m) { f.x *= m / r; f.z *= m / r; }
  }

  onAction(f) { if (f.onGround && !f.falling) this.doJump(f); }

  // Distance signée d'un point à la droite de la barre (angle a).
  side(x, z, a) { return -x * Math.sin(a) + z * Math.cos(a); }

  updateGame(dt) {
    const prev = this.theta;
    if (this.state === 'play') {
      this.omega = Math.min(3.6, this.omega + dt * (this.variant ? 0.028 : 0.034));
      this.flipT -= dt;
      if (this.flipT < 0.9 && this.flipT + dt >= 0.9) { sfx.warn(); this.events.push({ type: 'msg', text: 'Demi-tour !', color: '#ff7a5a' }); }
      this.warnT = this.flipT < 0.9 ? 1 : 0;
      if (this.flipT <= 0) { this.dir *= -1; this.flipT = rand(7, 12); sfx.whoosh(); }
    } else this.omega *= Math.exp(-2 * dt);
    this.theta += this.dir * this.omega * dt;
    if (this.state !== 'play') return;
    for (const f of this.fighters) {
      if (!f.alive) continue;
      if (f.falling) {
        if (f.y < seaHeight(f.x, f.z, this.time) + 0.4) {
          this.fx.splash(f.x, seaHeight(f.x, f.z, this.time), f.z);
          sfx.splash();
          this.eliminate(f, 'fall');
          f.vy = -1;
        }
        continue;
      }
      // Bots : sauter juste avant le passage de la barre.
      if (f.isBot && f.onGround) {
        const t = this.timeToBar(f);
        if (t > Math.min(0.7, (this.period / this.omega) * 0.6)) { f.botMiss = Math.random() < [0.045, 0.018, 0.005][f.botLevel] * (0.6 + this.omega * 0.3); f.botJumpAt = 0.32 + rand(-1, 1) * [0.14, 0.09, 0.04][f.botLevel]; }
        else if (!f.botMiss && t <= f.botJumpAt) this.doJump(f);
      }
      if (f.y > BAR_Y) continue;
      for (const b of this.bars) {
        const a0 = prev + b.off, a1 = this.theta + b.off;
        const d0 = this.side(f.x, f.z, a0), d1 = this.side(f.x, f.z, a1);
        if (Math.abs(d1) < HALF || Math.sign(d0) !== Math.sign(d1)) {
          // Les deux côtés de la barre : vérifier qu'on est bien sur la barre (pas derrière l'axe)
          this.hitBy(f);
          break;
        }
      }
    }
  }

  timeToBar(f) {
    const phi = Math.atan2(f.z, f.x);
    let best = Infinity;
    for (const b of this.bars) {
      let d = (phi - (this.theta + b.off)) * this.dir;
      d = ((d % Math.PI) + Math.PI) % Math.PI;
      best = Math.min(best, d / Math.max(0.1, this.omega));
    }
    return best;
  }

  hitBy(f) {
    const r = Math.hypot(f.x, f.z) || 1;
    const tx = (-f.z / r) * this.dir, tz = (f.x / r) * this.dir;
    f.falling = true;
    f.onGround = false;
    f.vy = 11;
    f.vx = 0; f.vz = 0;
    f.kx = tx * 12 + (f.x / r) * 7;
    f.kz = tz * 12 + (f.z / r) * 7;
    f.model.hitFlash();
    sfx.hit(1); sfx.fall();
    this.stage.addShake(0.45);
    this.fx.freeze(0.05);
    this.fx.sparkBurst(f.x, 0.7, f.z, 24, [1, 0.85, 0.4], 7, 0.45, 0.45);
    this.events.push({ type: 'msg', text: f.def.name + ' est balayé !', color: '#ff6b6b' });
  }

  updateVisuals() {
    this.bd.update(this.vt);
    for (const b of this.bars) b.g.rotation.y = -(this.theta + b.off);
    this.barMat.emissiveIntensity = this.warnT ? 0.6 + 0.4 * Math.sin(this.vt * 30) : 0;
    for (const f of this.fighters) if (!f.alive && f.falling && f.y < -7.5) { f.y = -7.5; f.vy = 0; f.model.root.visible = false; }
  }

  hudInfo(f) { return { kind: 'coins', value: f.alive ? 'En jeu' : 'Balayé' }; }

  botThink(f, b, lvl) {
    b.face = null;
    // Rester dans l'anneau du milieu, en bougeant un peu.
    const r = Math.hypot(f.x, f.z) || 1;
    const want = 4.2 + Math.sin(this.time * 0.7 + f.slot) * 0.8;
    const k = (want - r) * 0.8;
    b.mx = (f.x / r) * k + rand(-1, 1) * lvl.err * 0.3;
    b.mz = (f.z / r) * k + rand(-1, 1) * lvl.err * 0.3;
    const l = Math.hypot(b.mx, b.mz);
    if (l > 1) { b.mx /= l; b.mz /= l; }
  }
}
