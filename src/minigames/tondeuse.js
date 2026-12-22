// Mini-jeu « Tondeuse Royale » (famille Course et collecte) : chacun pousse une
// tondeuse qui avance toute seule dans le jardin du roi. Tonds le plus d'herbe
// possible ; les fleurs d'or rapportent gros. L'herbe repousse vite !
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { makeCourt, clampRect, SHARED_GOLD } from './decor.js';
import { sfx } from '../audio/audio.js';
import { rand, angleDiff, randi } from '../engine/util.js';

const W = 8.4, D = 6, NX = 21, NZ = 15;
const CW = (2 * W) / NX, CD = (2 * D) / NZ;
const REGROW = 9, TURN = 3.4;
const TALL = new THREE.Color('#2f9a3e'), CUT = new THREE.Color('#d8f08a');

export class Tondeuse extends MiniGame {
  static meta = {
    id: 'tondeuse', name: 'Tondeuse Royale', family: 'collecte', world: 'plaine', duration: 50,
    rule: 'Ta tondeuse avance toute seule : dirige-la pour tondre le plus d\'herbe. Les fleurs d\'or valent 10 !',
    controls: { action: 'Turbo', jump: '—' },
    tips: ['L\'herbe repousse au bout de quelques secondes', 'Le turbo se recharge en 3 secondes'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'plaine');
    makeCourt(this.group, W, D, { a: '#7cc05a', b: '#6ab44c', line: '#e0b04a', tiles: 1 });
    const geo = new THREE.ConeGeometry(CW * 0.5, 0.6, 5);
    geo.translate(0, 0.25, 0);
    this.grass = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), NX * NZ);
    this.cut = new Float32Array(NX * NZ); // temps avant repousse
    this.h = new Float32Array(NX * NZ).fill(1);
    this.group.add(this.grass);
    this._c = new THREE.Color();
    for (let k = 0; k < NX * NZ; k++) this.grass.setColorAt(k, TALL);
    this.flowers = [];
    this.flowerT = 3;
    this.mowers = [];
  }

  spawn() {
    const pts = [[-6, -4], [6, -4], [-6, 4], [6, 4]];
    this.fighters.forEach((f, i) => {
      f.reset(pts[i][0], pts[i][1], Math.atan2(-pts[i][0], -pts[i][1]));
      f.score = 0; f.head = f.facing; f.turbo = 0;
      const m = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.7), new THREE.MeshStandardMaterial({ color: this.colorOf(f), roughness: 0.4 }));
      body.position.y = 0.3;
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, 0.5), SHARED_GOLD);
      hood.userData.sharedMat = true;
      hood.position.y = 0.55;
      const wm = new THREE.MeshStandardMaterial({ color: 0x2a1a30 });
      for (const [x, z] of [[-0.42, -0.28], [0.42, -0.28], [-0.42, 0.28], [0.42, 0.28]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 12), wm); w.rotation.z = Math.PI / 2; w.position.set(x, 0.14, z); m.add(w); }
      m.add(body, hood);
      m.scale.setScalar(1.3);
      this.group.add(m);
      this.mowers.push(m);
    });
  }

  camera() { return { pos: new THREE.Vector3(0, 17, 15), look: new THREE.Vector3(0, -1, 0.8) }; }
  constrain(f) { clampRect(f, W, D); }
  canJump() { return false; }
  speedMul(f) { return f.turbo > 2.2 ? 1.55 : 0.78; }

  // La tondeuse avance toujours : le stick donne seulement la direction visée.
  readInput(f, dt) {
    super.readInput(f, dt);
    const I = f.in;
    if (this.state !== 'play' || !f.alive) return;
    if (Math.hypot(I.mx, I.mz) > 0.3) {
      // Au bord, un stick poussé vers la bordure fait longer celle-ci ; dans un
      // coin, ou stick perpendiculaire au bord, la tondeuse repart vers le jardin.
      const [wx, wz] = this.wallSide(f);
      let mx = I.mx, mz = I.mz;
      if (mx * wx > 0) mx = 0;
      if (mz * wz > 0) mz = 0;
      const blocked = mx !== I.mx || mz !== I.mz;
      if (Math.hypot(mx, mz) < 0.25) { mx = wx ? -wx * 0.35 : Math.sin(f.head); mz = wz ? -wz * 0.35 : Math.cos(f.head); }
      const d = angleDiff(f.head, Math.atan2(mx, mz));
      const turn = (blocked ? TURN * 3 : TURN) * dt;
      f.head += Math.max(-turn, Math.min(turn, d));
    }
    I.mx = Math.sin(f.head); I.mz = Math.cos(f.head);
    if (f.isBot) f.brain.face = null;
  }

  // Bord touché : -1 ou 1 sur chaque axe, 0 sinon.
  wallSide(f) {
    const r = f.radius * 0.8 + 0.02;
    return [Math.abs(f.x) >= W - r ? Math.sign(f.x) : 0, Math.abs(f.z) >= D - r ? Math.sign(f.z) : 0];
  }

  // Rebond sur les bords du jardin, seulement si la tondeuse fonce dedans
  // (sinon elle se retournait à chaque image et restait collée).
  constrainHead(f) {
    const [wx, wz] = this.wallSide(f);
    let hx = Math.sin(f.head), hz = Math.cos(f.head);
    if (hx * wx > 0) { hx = -hx; f.vx = 0; }
    if (hz * wz > 0) { hz = -hz; f.vz = 0; }
    f.head = Math.atan2(hx, hz);
  }

  onAction(f) {
    if (f.turbo > 0) return;
    f.turbo = 3;
    sfx.dash();
    this.fx.dust(f.x, f.z, 10);
  }

  cellAt(x, z) {
    const i = Math.floor((x + W) / CW), j = Math.floor((z + D) / CD);
    if (i < 0 || j < 0 || i >= NX || j >= NZ) return -1;
    return i * NZ + j;
  }

  updateGame(dt) {
    for (let k = 0; k < this.cut.length; k++) if (this.cut[k] > 0) this.cut[k] = Math.max(0, this.cut[k] - dt);
    if (this.state !== 'play') return;
    for (const f of this.fighters) {
      f.turbo = Math.max(0, f.turbo - dt);
      this.constrainHead(f);
      // La lame coupe sous la tondeuse et juste devant.
      const fx = Math.sin(f.head), fz = Math.cos(f.head);
      for (const [ox, oz] of [[0, 0], [fx * 0.5 + fz * 0.35, fz * 0.5 - fx * 0.35], [fx * 0.5 - fz * 0.35, fz * 0.5 + fx * 0.35]]) {
        const k = this.cellAt(f.x + ox, f.z + oz);
        if (k >= 0 && this.cut[k] <= 0) {
          this.cut[k] = REGROW + rand(-1, 1);
          f.score++;
          if (Math.random() < 0.3) this.fx.sparkBurst(f.x - fx * 0.5, 0.3, f.z - fz * 0.5, 3, [0.4, 0.85, 0.35], 3, 0.4, 0.2);
        }
      }
      for (let i = this.flowers.length - 1; i >= 0; i--) {
        const fl = this.flowers[i];
        if (Math.hypot(fl.x - f.x, fl.z - f.z) < 0.85) {
          f.score += 10;
          sfx.coin(6);
          this.fx.coinBurst(fl.x, 0.8, fl.z, 10, 4, 0.2);
          fl.mesh.removeFromParent();
          this.flowers.splice(i, 1);
        }
      }
    }
    this.flowerT -= dt;
    if (this.flowerT <= 0 && this.flowers.length < 3) {
      this.flowerT = rand(2.5, 4.5);
      const x = rand(-W + 1, W - 1), z = rand(-D + 1, D - 1);
      const mesh = new THREE.Group();
      for (let p = 0; p < 5; p++) { const pe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), SHARED_GOLD); pe.userData.sharedMat = true; const a = (p / 5) * Math.PI * 2; pe.position.set(Math.cos(a) * 0.2, 0.6, Math.sin(a) * 0.2); mesh.add(pe); }
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshStandardMaterial({ color: 0xff7a3a }));
      c.position.y = 0.62;
      mesh.add(c);
      mesh.position.set(x, 0, z);
      this.group.add(mesh);
      this.flowers.push({ x, z, mesh, id: randi(0, 9) });
      sfx.pickup();
    }
  }

  updateVisuals(dt) {
    this.bd.update(this.vt);
    const m = new THREE.Matrix4();
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
      const k = i * NZ + j;
      const want = this.cut[k] > 0 ? 0.08 + (1 - Math.min(1, this.cut[k] / REGROW)) * 0.5 : 1;
      this.h[k] += (want - this.h[k]) * Math.min(1, dt * 8);
      this.grass.setColorAt(k, this._c.copy(CUT).lerp(TALL, this.h[k]));
      m.makeScale(1, this.h[k], 1).setPosition(-W + (i + 0.5) * CW, 0, -D + (j + 0.5) * CD);
      this.grass.setMatrixAt(k, m);
    }
    this.grass.instanceMatrix.needsUpdate = true;
    this.grass.instanceColor.needsUpdate = true;
    this.fighters.forEach((f, i) => {
      const mw = this.mowers[i];
      if (!mw) return;
      mw.position.set(f.x + Math.sin(f.head) * 0.75, 0, f.z + Math.cos(f.head) * 0.75);
      mw.rotation.y = f.head + Math.PI / 2;
      f.model.root.rotation.y = f.head;
    });
    for (const fl of this.flowers) fl.mesh.rotation.y += dt * 2;
  }

  aliveSides() { return new Set(this.fighters.map((f) => f.team)); }
  rankScore(f) { return this.fighters.filter((o) => o.team === f.team).reduce((a, o) => a + o.score, 0); }
  hudInfo(f) { return { kind: 'coins', value: f.score + ' brins' + (f.turbo > 0 ? '' : ' · turbo prêt') }; }

  botThink(f, b, lvl) {
    // Fleur la plus proche, sinon la zone d'herbe haute la plus dense devant soi.
    let tx = null, tz = null, bd = 99;
    for (const fl of this.flowers) { const d = Math.hypot(fl.x - f.x, fl.z - f.z); if (d < bd) { bd = d; tx = fl.x; tz = fl.z; } }
    if (tx == null || bd > 7) {
      let best = -1;
      for (let t = 0; t < 10; t++) {
        const x = rand(-W + 1, W - 1), z = rand(-D + 1, D - 1);
        let g = 0;
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const k = this.cellAt(x + dx * CW, z + dz * CD); if (k >= 0 && this.cut[k] <= 0) g++; }
        const s = g - Math.hypot(x - f.x, z - f.z) * 0.3;
        if (s > best) { best = s; tx = x; tz = z; }
      }
      if (b.mem.goal && Math.hypot(b.mem.goal[0] - f.x, b.mem.goal[1] - f.z) > 1 && Math.random() > 0.2) [tx, tz] = b.mem.goal;
      b.mem.goal = [tx, tz];
    }
    this.steer(b, f.x, f.z, tx, tz, 0);
    if (f.turbo <= 0 && bd < 5 && Math.random() < lvl.aggr) b.act = true;
  }
}
