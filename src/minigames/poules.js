// Mini-jeu « Poules d'Or » (famille Course et collecte) : des poules en or
// s'échappent dans la cour. Attrape-en une en la touchant, rapporte-la dans ton
// nid. Une bousculade fait lâcher la poule à celui qui la porte.
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { makeCourt, clampRect, SHARED_GOLD } from './decor.js';
import { sfx } from '../audio/audio.js';
import { rand, TAU, clamp } from '../engine/util.js';

const W = 8.4, D = 6, HENS = 5, NEST_R = 1.5;
const NESTS = [[-7, -4.6], [7, -4.6], [-7, 4.6], [7, 4.6]];

function makeHen() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), SHARED_GOLD);
  body.scale.set(1, 0.9, 1.25);
  body.position.y = 0.38;
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), SHARED_GOLD);
  head.position.set(0, 0.72, 0.3);
  const red = new THREE.MeshStandardMaterial({ color: 0xff4a4a, roughness: 0.5 });
  const comb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.2), red);
  comb.position.set(0, 0.92, 0.3);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 8), new THREE.MeshStandardMaterial({ color: 0xff9a2a }));
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.7, 0.52);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.35, 8), SHARED_GOLD);
  tail.rotation.x = -0.9;
  tail.position.set(0, 0.62, -0.38);
  const eyeM = new THREE.MeshBasicMaterial({ color: 0x1a1020 });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), eyeM); e.position.set(s * 0.12, 0.78, 0.44); g.add(e); }
  for (const m of [body, head, tail]) m.userData.sharedMat = true;
  g.add(body, head, comb, beak, tail);
  g.scale.setScalar(1.35);
  return g;
}

export class Poules extends MiniGame {
  static meta = {
    id: 'poules', name: 'Poules d\'Or', family: 'collecte', world: 'plaine', duration: 60,
    rule: 'Touche une poule d\'or pour l\'attraper et ramène-la dans ton nid. La plus grosse basse-cour gagne !',
    controls: { action: 'Bousculer', jump: 'Sauter' },
    tips: ['Les poules fuient quand on approche', 'Bouscule un porteur : il lâche sa poule'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'plaine');
    makeCourt(this.group, W, D, { a: '#cfe8a0', b: '#bcdc88', line: '#e0b04a' });
    this.hens = [];
    for (let i = 0; i < HENS; i++) {
      const mesh = makeHen();
      this.group.add(mesh);
      this.hens.push({ mesh, x: rand(-3, 3), z: rand(-2, 2), vx: 0, vz: 0, dir: rand(0, TAU), t: 0, holder: null, cool: 0, hop: rand(0, TAU) });
    }
  }

  spawn() {
    this.nests = [];
    this.fighters.forEach((f, i) => {
      const [x, z] = NESTS[i];
      f.reset(x * 0.8, z * 0.8, Math.atan2(-x, -z));
      f.score = 0; f.carry = null;
      const nest = new THREE.Mesh(new THREE.TorusGeometry(NEST_R - 0.2, 0.22, 10, 32), new THREE.MeshStandardMaterial({ color: this.colorOf(f), roughness: 0.6 }));
      nest.rotation.x = Math.PI / 2;
      nest.position.set(x, 0.1, z);
      this.group.add(nest);
      this.nests.push({ x, z });
    });
  }

  camera() { return { pos: new THREE.Vector3(0, 17, 16), look: new THREE.Vector3(0, -1, 0.8) }; }
  constrain(f) { clampRect(f, W, D); }
  speedMul(f) { return f.carry ? 0.82 : 1; }
  nestOf(f) { return this.nests[this.fighters.indexOf(f)]; }

  drop(f) {
    const h = f.carry;
    if (!h) return;
    f.carry = null; h.holder = null; h.cool = 0.8;
    h.x = f.x; h.z = f.z; h.dir = rand(0, TAU); h.t = 0.6;
    sfx.bonk();
  }

  onAction(f) {
    if (f.actCd > 0 || f.stun > 0) return;
    f.actCd = 0.6;
    const before = this.fighters.map((o) => o.stun);
    this.shove(f, 1.8, 1.0, 10);
    this.fighters.forEach((o, i) => { if (o !== f && o.stun > before[i] && o.carry) this.drop(o); });
  }

  updateGame(dt) {
    if (this.state !== 'play') return;
    for (const h of this.hens) {
      if (h.holder) continue;
      h.cool = Math.max(0, h.cool - dt);
      // Fuit le joueur le plus proche, sinon picore au hasard.
      let fx = 0, fz = 0, near = 99;
      for (const f of this.fighters) {
        if (!f.alive) continue;
        const dx = h.x - f.x, dz = h.z - f.z, d = Math.hypot(dx, dz);
        if (d < near) near = d;
        if (d < 2.6 && d > 1e-3) { fx += dx / d * (2.6 - d); fz += dz / d * (2.6 - d); }
      }
      h.t -= dt;
      if (h.t <= 0) { h.dir = rand(0, TAU); h.t = rand(0.6, 1.6); }
      const sp = near < 2.6 ? 3.6 : 1.2;
      const l = Math.hypot(fx, fz);
      const tx = l > 0 ? fx / l : Math.sin(h.dir), tz = l > 0 ? fz / l : Math.cos(h.dir);
      h.vx += (tx * sp - h.vx) * Math.min(1, dt * 6);
      h.vz += (tz * sp - h.vz) * Math.min(1, dt * 6);
      h.x = clamp(h.x + h.vx * dt, -W + 0.5, W - 0.5);
      h.z = clamp(h.z + h.vz * dt, -D + 0.5, D - 0.5);
      // Attrapée au contact
      if (h.cool > 0) continue;
      for (const f of this.fighters) {
        if (!f.alive || f.carry || f.stun > 0 || f.y > 1) continue;
        if (Math.hypot(h.x - f.x, h.z - f.z) < f.radius + 0.4) { h.holder = f; f.carry = h; sfx.pickup(); this.fx.sparkBurst(h.x, 0.8, h.z, 10, [1, 0.85, 0.3], 3, 0.4, 0.3); break; }
      }
    }
    // Poule déposée au nid : +1, elle repart du centre.
    for (const f of this.fighters) {
      const h = f.carry;
      if (!h) continue;
      const n = this.nestOf(f);
      if (Math.hypot(f.x - n.x, f.z - n.z) < NEST_R) {
        f.carry = null; h.holder = null; h.cool = 1;
        f.score++;
        sfx.coin(4);
        this.fx.coinBurst(n.x, 1, n.z, 10, 4, 0.2);
        h.x = rand(-1.5, 1.5); h.z = rand(-1, 1); h.vx = h.vz = 0;
        this.fx.ring(h.x, 0.2, h.z, 0xffe08a, 1.4, 0.4);
      }
    }
  }

  updateVisuals(dt) {
    this.bd.update(this.vt);
    for (const h of this.hens) {
      const m = h.mesh;
      if (h.holder) {
        const f = h.holder;
        m.position.set(f.x, f.y + 2.2 * f.model.root.scale.y, f.z);
        m.rotation.y = f.facing + Math.sin(this.vt * 20) * 0.3;
      } else {
        h.hop += dt * (Math.hypot(h.vx, h.vz) * 4 + 2);
        m.position.set(h.x, Math.abs(Math.sin(h.hop)) * 0.15, h.z);
        if (Math.hypot(h.vx, h.vz) > 0.2) m.rotation.y = Math.atan2(h.vx, h.vz);
      }
    }
  }

  dispose() {
    for (const f of this.fighters) f.carry = null;
    super.dispose();
  }

  rankScore(f) { return this.fighters.filter((o) => o.team === f.team).reduce((a, o) => a + o.score, 0); }
  hudInfo(f) { return { kind: 'coins', value: f.score + (f.score > 1 ? ' poules' : ' poule') + (f.carry ? ' (+1)' : '') }; }

  botThink(f, b, lvl) {
    if (f.carry) {
      const n = this.nestOf(f);
      this.steer(b, f.x, f.z, n.x, n.z, 0.1);
      return;
    }
    // Porteur adverse tout proche : on le bouscule.
    const ne = this.nearestEnemy(f);
    if (ne && ne.d < 1.8 && ne.f.carry && f.actCd <= 0 && Math.random() < lvl.aggr) {
      b.face = Math.atan2(ne.f.x - f.x, ne.f.z - f.z);
      this.steer(b, f.x, f.z, ne.f.x, ne.f.z, 0);
      b.act = true;
      return;
    }
    let best = null, bd = 99;
    for (const h of this.hens) if (!h.holder && h.cool <= 0) { const d = Math.hypot(h.x - f.x, h.z - f.z); if (d < bd) { bd = d; best = h; } }
    if (best) this.steer(b, f.x, f.z, best.x + best.vx * 0.3, best.z + best.vz * 0.3, 0);
  }
}
