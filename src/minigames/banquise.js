// Mini-jeu « Banquise d'Or » (famille Pousse-pousse) : une banquise dorée et
// glissante qui fond petit à petit. On glisse, on se pousse, le dernier sur la
// glace gagne.
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop, seaHeight } from '../engine/backdrop.js';
import { sfx } from '../audio/audio.js';
import { rand, angleDiff, TAU } from '../engine/util.js';

const R0 = 7.6, RMIN = 1.7;

export class Banquise extends MiniGame {
  static meta = {
    id: 'banquise', name: 'Banquise d\'Or', family: 'pousse', world: 'plaine', duration: 80, calmStart: 6,
    rule: 'La banquise d\'or fond et glisse : pousse les autres à l\'eau sans tomber toi-même !',
    controls: { action: 'Pousser', jump: 'Sauter' },
    tips: ['Ça glisse : anticipe tes virages', 'La glace rétrécit sans arrêt'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'plaine');
    this.ice = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 72), new THREE.MeshStandardMaterial({ color: 0xffd86a, metalness: 0.75, roughness: 0.12, emissive: 0x2a1a00, emissiveIntensity: 0.2 }));
    this.ice.receiveShadow = true;
    this.ice.castShadow = true;
    this.group.add(this.ice);
    // Fissures et éclats décoratifs
    this.shards = [];
    for (let k = 0; k < 14; k++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(rand(0.25, 0.5)), new THREE.MeshStandardMaterial({ color: 0xfff2c0, metalness: 0.5, roughness: 0.1 }));
      const a = rand(0, TAU), d = rand(R0 + 1.5, R0 + 6);
      s.position.set(Math.cos(a) * d, -5.8, Math.sin(a) * d);
      this.group.add(s);
      this.shards.push(s);
    }
    this.r = R0;
  }

  spawn() {
    this.fighters.forEach((f, i) => {
      const a = (i / this.fighters.length) * TAU + Math.PI / 4;
      f.reset(Math.cos(a) * 3.6, Math.sin(a) * 3.6, Math.atan2(-Math.cos(a), -Math.sin(a)));
    });
  }

  camera() { return { pos: new THREE.Vector3(0, 16, 15), look: new THREE.Vector3(0, -1, 0.6) }; }
  grip() { return 2.6; }
  kbDecay() { return 1.1; }
  isGround(x, z) { return Math.hypot(x, z) < this.r; }

  onAction(f) {
    if (f.actCd > 0 || f.stun > 0) return;
    f.actCd = 0.55;
    this.shove(f, 1.9, 1.0, this.variant ? 12 : 10.5);
  }

  updateGame(dt) {
    if (this.state === 'play') {
      const k = Math.min(1, this.time / (this.duration * (this.variant ? 0.7 : 0.85)));
      const target = R0 - (R0 - RMIN) * k;
      if (target < this.r - 0.01 && Math.random() < 0.2) this.fx.sparkBurst(Math.cos(this.time) * this.r, 0, Math.sin(this.time) * this.r, 3, [1, 0.95, 0.7], 2, 0.4, 0.3);
      this.r = target;
    }
    this.ice.scale.set(this.r, 0.8, this.r);
    this.ice.position.y = -0.4;
    for (const s of this.shards) { s.rotation.y += dt; s.position.y = -5.8 + Math.sin(this.time + s.position.x) * 0.15; }
    for (const f of this.fighters) {
      if (f.falling && f.alive && f.y < seaHeight(f.x, f.z, this.time) + 0.4) {
        this.fx.splash(f.x, seaHeight(f.x, f.z, this.time), f.z);
        sfx.splash();
        if (f.lastHitBy && this.time - f.lastHitT < 3 && f.lastHitBy.team !== f.team) f.lastHitBy.score++;
        this.eliminate(f, 'fall');
        f.vy = -1;
      }
      if (!f.alive && f.falling && f.y < -7.5) { f.y = -7.5; f.vy = 0; f.model.root.visible = false; }
    }
  }

  updateVisuals() { this.bd.update(this.vt); }
  hudInfo(f) { return { kind: 'ko', value: f.score }; }

  botThink(f, b, lvl) {
    b.face = null;
    const r = Math.hypot(f.x, f.z);
    const ne = this.nearestEnemy(f);
    let gx = 0, gz = 0;
    if (ne) {
      const tl = Math.hypot(ne.f.x, ne.f.z) || 1;
      gx = ne.f.x - (ne.f.x / tl) * 1.2; gz = ne.f.z - (ne.f.z / tl) * 1.2;
      if (ne.d < 1.8 && f.actCd <= 0) {
        const aim = Math.atan2(ne.f.x - f.x, ne.f.z - f.z) + rand(-1, 1) * lvl.err * 0.5;
        b.face = aim;
        if (Math.abs(angleDiff(f.facing, aim)) < 0.7 && Math.random() < lvl.aggr * (this.r < 4 ? 0.9 : 0.5)) b.act = true;
      }
    }
    const gr = Math.hypot(gx, gz);
    const lim = this.r * 0.6;
    if (gr > lim) { gx *= lim / gr; gz *= lim / gr; }
    // Freiner en contrant sa glissade près du bord
    if (r > this.r * 0.7) { gx = -f.x; gz = -f.z; }
    this.steer(b, f.x + (f.vx + f.kx) * -0.15, f.z + (f.vz + f.kz) * -0.15, gx, gz, 0.3);
  }
}
