// Mini-jeu « Patate Dorée » (famille Survie) : un grand plateau d'or tient en
// équilibre sur une pointe. Il penche du côté où se tiennent les joueurs, et des
// patates d'or roulent dans la pente en bousculant tout le monde.
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop, seaHeight } from '../engine/backdrop.js';
import { sfx } from '../audio/audio.js';
import { rand, TAU, clamp } from '../engine/util.js';
import { radialMaterial } from '../engine/materials.js';

const R = 6.6, MAXT = 0.2, SLIDE = 26;

export class Patate extends MiniGame {
  static meta = {
    id: 'patate', name: 'Patate Dorée', family: 'survie', world: 'volcan', duration: 75, calmStart: 4,
    rule: 'Le plateau penche du côté où vous êtes, et les patates d\'or roulent dans la pente. Reste dessus le plus longtemps !',
    controls: { action: 'Pousser', jump: 'Sauter' },
    tips: ['Équilibre le plateau avec les autres… ou pas', 'Saute par-dessus les patates'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'volcan');
    this.plate = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 0.96, 0.5, 72), [new THREE.MeshStandardMaterial({ color: 0xd8a030, metalness: 0.8, roughness: 0.3 }), radialMaterial({ a: '#ffe7a8', b: '#f6d27a', line: '#c9862a', rings: 5 }), new THREE.MeshStandardMaterial({ color: 0xb07a20 })]);
    top.position.y = -0.25;
    top.receiveShadow = true;
    this.plate.add(top);
    const pivot = new THREE.Mesh(new THREE.ConeGeometry(1.2, 4, 24), new THREE.MeshStandardMaterial({ color: 0x8a5a20, metalness: 0.6, roughness: 0.4 }));
    pivot.rotation.x = Math.PI;
    pivot.position.y = -2.5;
    this.group.add(pivot);
    this.group.add(this.plate);
    this.tx = 0; this.tz = 0; // pente (radians) autour des axes z et x
    this.pots = [];
    const potMat = new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 0.9, roughness: 0.35 });
    const n = this.variant ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.55, 18, 14), potMat);
      m.scale.set(1.25, 0.85, 0.95);
      m.castShadow = true;
      this.group.add(m);
      const a = (i / n) * TAU;
      this.pots.push({ m, x: Math.cos(a) * 1.2, z: Math.sin(a) * 1.2, vx: 0, vz: 0, y: 0, vy: 0, out: false, rot: 0 });
    }
  }

  spawn() {
    this.fighters.forEach((f, i) => {
      const a = (i / this.fighters.length) * TAU + Math.PI / 4;
      f.reset(Math.cos(a) * 3.8, Math.sin(a) * 3.8, Math.atan2(-Math.cos(a), -Math.sin(a)));
    });
  }

  camera() { return { pos: new THREE.Vector3(0, 16, 15), look: new THREE.Vector3(0, -1, 0.6) }; }
  isGround(x, z) { return Math.hypot(x, z) < R; }
  grip() { return 7; }
  // Hauteur du plateau incliné en (x, z) : sert à poser les modèles.
  heightAt(x, z) { return -x * Math.sin(this.tz) + z * Math.sin(this.tx); }

  onAction(f) {
    if (f.actCd > 0 || f.stun > 0) return;
    f.actCd = 0.6;
    this.shove(f, 1.9, 1.0, 10);
  }

  updateGame(dt) {
    // La pente suit le centre de gravité des joueurs (et des patates).
    let mx = 0, mz = 0, m = 0;
    for (const f of this.fighters) if (f.alive && !f.falling) { mx += f.x * f.mass; mz += f.z * f.mass; m += f.mass; }
    for (const p of this.pots) if (!p.out) { mx += p.x * 0.8; mz += p.z * 0.8; m += 0.8; }
    const gx = m ? mx / Math.max(m, 3) : 0, gz = m ? mz / Math.max(m, 3) : 0;
    const k = this.state === 'play' ? Math.min(1, 0.3 + this.time / 12) : 0;
    const wantZ = clamp(gx / R * 2.4, -1, 1) * MAXT * k;
    const wantX = clamp(-gz / R * 2.4, -1, 1) * MAXT * k;
    this.tz += (wantZ - this.tz) * Math.min(1, dt * 1.6);
    this.tx += (wantX - this.tx) * Math.min(1, dt * 1.6);
    // Pente : accélération vers le bas du plateau.
    const ax = Math.sin(this.tz) * SLIDE, az = -Math.sin(this.tx) * SLIDE;
    if (this.state === 'play') for (const f of this.fighters) if (f.alive && !f.falling && f.onGround) { f.kx += ax * dt * 0.55; f.kz += az * dt * 0.55; }
    for (const p of this.pots) {
      if (p.out) {
        p.vy -= 26 * dt; p.y += p.vy * dt; p.x += p.vx * dt; p.z += p.vz * dt;
        if (p.y < -9) this.resetPot(p);
        continue;
      }
      if (this.state === 'play') { p.vx += ax * dt; p.vz += az * dt; }
      p.vx *= Math.exp(-0.5 * dt); p.vz *= Math.exp(-0.5 * dt);
      p.x += p.vx * dt; p.z += p.vz * dt;
      if (Math.hypot(p.x, p.z) > R) { p.out = true; p.vy = 0; sfx.whoosh(); }
      // Collision avec les joueurs : la patate les envoie valser.
      for (const f of this.fighters) {
        if (!f.alive || f.falling || f.y > 0.9) continue;
        const dx = f.x - p.x, dz = f.z - p.z, d = Math.hypot(dx, dz);
        const sp = Math.hypot(p.vx, p.vz);
        if (d < f.radius + 0.6 && d > 1e-3 && f.invul <= 0) {
          if (sp > 2.5) { this.knock(f, dx / d, dz / d, 6 + sp * 1.3, 0.35); sfx.hit(0.5); this.stage.addShake(0.2); f.invul = 0.4; }
          p.vx -= (dx / d) * 2; p.vz -= (dz / d) * 2;
        }
      }
    }
    for (const f of this.fighters) {
      if (f.alive && !f.falling && this.state === 'play') f.score = Math.floor(this.time);
      if (f.falling && f.alive && f.y < seaHeight(f.x, f.z, this.time) + 0.4) {
        this.fx.splash(f.x, seaHeight(f.x, f.z, this.time), f.z);
        sfx.splash();
        this.eliminate(f, 'fall');
        f.vy = -1;
      }
      if (!f.alive && f.falling && f.y < -7.5) { f.y = -7.5; f.vy = 0; f.model.root.visible = false; }
    }
  }

  resetPot(p) {
    const a = rand(0, TAU);
    p.x = Math.cos(a) * 0.8; p.z = Math.sin(a) * 0.8; p.y = 6; p.vy = 0; p.vx = p.vz = 0; p.out = false; p.drop = true;
  }

  updateVisuals(dt) {
    this.bd.update(this.vt);
    this.plate.rotation.set(this.tx, 0, this.tz);
    for (const p of this.pots) {
      if (p.drop) { p.y = Math.max(0, p.y - dt * 12); if (p.y === 0) { p.drop = false; this.fx.dust(p.x, p.z, 6); } }
      p.rot += Math.hypot(p.vx, p.vz) * dt * 1.6;
      p.m.position.set(p.x, (p.out ? p.y : p.y + this.heightAt(p.x, p.z)) + 0.45, p.z);
      p.m.rotation.set(0, Math.atan2(p.vx, p.vz) + Math.PI / 2, p.rot);
    }
    for (const f of this.fighters) if (!f.falling) f.model.root.position.y += this.heightAt(f.x, f.z);
  }

  aliveSides() {
    return new Set(this.fighters.filter((f) => f.alive).map((f) => f.team));
  }
  hudInfo(f) { return { kind: 'coins', value: f.alive ? 'Debout · ' + f.score + ' s' : 'Tombé · ' + f.score + ' s' }; }

  botThink(f, b, lvl) {
    b.face = null;
    // Contre-poids : se placer à l'opposé de la pente, loin du bord et des patates.
    let gx = -Math.sin(this.tz) * 6, gz = Math.sin(this.tx) * 6;
    for (const p of this.pots) {
      const d = Math.hypot(p.x - f.x, p.z - f.z);
      if (d < 2.5 && Math.hypot(p.vx, p.vz) > 1.5) { gx += (f.x - p.x) * 2; gz += (f.z - p.z) * 2; if (d < 1.4 && Math.random() < lvl.aggr) b.jump = true; }
    }
    const lim = R * 0.55, gr = Math.hypot(gx, gz);
    if (gr > lim) { gx *= lim / gr; gz *= lim / gr; }
    const ne = this.nearestEnemy(f);
    if (ne && ne.d < 1.8 && f.actCd <= 0 && Math.random() < lvl.aggr * 0.5) { b.face = Math.atan2(ne.f.x - f.x, ne.f.z - f.z); b.act = true; }
    this.steer(b, f.x, f.z, gx, gz, 0.4);
  }
}
