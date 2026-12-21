// Mini-jeu « Gardiens du Coffre » (famille But) : chaque joueur défend le coffre
// de son côté contre des boules d'or et les renvoie vers les autres. Chaque but
// encaissé coûte un point de vie ; à zéro, on devient statue et le côté se ferme.
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { makeChest, marbleTexture, makePillar } from './decor.js';
import { sfx } from '../audio/audio.js';
import { input } from '../input/input.js';
import { rand, clamp, angleDiff, TAU } from '../engine/util.js';

const A = 7; // demi-côté
const BR = 0.42; // rayon d'une boule
const CORNER_R = 1.9;
const SIDES = [
  { nx: 0, nz: 1, tx: 1, tz: 0 }, // bas (près de la caméra)
  { nx: 0, nz: -1, tx: -1, tz: 0 }, // haut
  { nx: -1, nz: 0, tx: 0, tz: 1 }, // gauche
  { nx: 1, nz: 0, tx: 0, tz: -1 }, // droite
];

export class Coffres extends MiniGame {
  static meta = {
    id: 'coffres', name: 'Gardiens du Coffre', family: 'but', world: 'temple', duration: 100,
    rule: 'Ton anneau attrape les boules d\'or : vise un coffre adverse et tire !',
    controls: { action: 'Tirer', jump: 'Plongeon' },
    tips: ['Les boules se collent à ton anneau', 'Tire vite : au bout de 2 secondes elle part seule'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'temple', { islands: [[-20, -4, -10], [20, -3.5, -12], [-21, -5, 9], [21, -5, 9]] });
    this.mouth = this.variant ? 4.2 : 3.6;
    this.maxHp = 5;
    const tex = marbleTexture('#c9b6f4', '#b39fe6', '#e8b84a', 7);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(2 * A, 1, 2 * A), [
      new THREE.MeshStandardMaterial({ color: 0x9a7aa0 }), new THREE.MeshStandardMaterial({ color: 0x9a7aa0 }),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32 }), new THREE.MeshStandardMaterial({ color: 0x9a7aa0 }),
      new THREE.MeshStandardMaterial({ color: 0x9a7aa0 }), new THREE.MeshStandardMaterial({ color: 0x9a7aa0 }),
    ]);
    floor.position.y = -0.5;
    floor.receiveShadow = true;
    this.group.add(floor);
    const under = new THREE.Mesh(new THREE.ConeGeometry(A * 1.35, 7, 4, 2), new THREE.MeshStandardMaterial({ color: 0x8a5a6a, roughness: 0.9, flatShading: true }));
    under.rotation.set(Math.PI, Math.PI / 4, 0);
    under.position.y = -4.5;
    this.group.add(under);
    // Médaillon central
    const med = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.05, 40), new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.25 }));
    med.position.y = 0.02;
    med.receiveShadow = true;
    this.group.add(med);

    const gold = new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.25 });
    const stone = new THREE.MeshStandardMaterial({ color: 0xf0e2f6, roughness: 0.5 });
    this.sides = SIDES.map((s, i) => ({ ...s, i, fighters: [], alive: true, hp: this.maxHp, barrier: null, barrierY: -1.2 }));
    for (const s of this.sides) {
      // Murets de part et d'autre de la bouche du but
      const len = A - this.mouth;
      for (const sign of [-1, 1]) {
        const c = this.mouth + len / 2;
        const w = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(s.tx) ? len : 0.5, 0.7, Math.abs(s.tz) ? len : 0.5), stone);
        w.position.set(s.nx * (A + 0.25) + s.tx * c * sign, 0.35, s.nz * (A + 0.25) + s.tz * c * sign);
        w.castShadow = w.receiveShadow = true;
        this.group.add(w);
        const p = makePillar(1.1, 0.25);
        p.position.set(s.nx * (A + 0.25) + s.tx * this.mouth * sign, 0, s.nz * (A + 0.25) + s.tz * this.mouth * sign);
        this.group.add(p);
      }
      // Barrière qui se lève quand le gardien est éliminé
      const bar = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(s.tx) ? this.mouth * 2 : 0.4, 1, Math.abs(s.tz) ? this.mouth * 2 : 0.4), gold);
      bar.position.set(s.nx * (A + 0.2), -1.2, s.nz * (A + 0.2));
      bar.castShadow = true;
      this.group.add(bar);
      s.barrier = bar;
    }
    // Plots d'angle
    this.corners = [];
    for (const [x, z] of [[-A, -A], [A, -A], [-A, A], [A, A]]) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(CORNER_R, CORNER_R, 0.8, 28), stone);
      base.position.y = 0.4;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(CORNER_R * 0.85, CORNER_R, 0.25, 28), gold);
      top.position.y = 0.92;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.4), new THREE.MeshStandardMaterial({ color: 0x7affd9, emissive: 0x1a8a6a, roughness: 0.1 }));
      gem.position.y = 1.6;
      g.add(base, top, gem);
      g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      g.position.set(x, 0, z);
      g.userData.gem = gem;
      this.group.add(g);
      this.corners.push(g);
    }
    this.balls = [];
    this.spawnQueue = [{ t: 1.0 }];
    if (this.variant) this.spawnQueue.push({ t: 2.0 });
    this.ballGeo = new THREE.SphereGeometry(BR, 24, 16);
  }

  spawn() {
    this.fighters.forEach((f, i) => {
      const s = this.sides[i];
      s.fighters.push(f);
      f.side = s;
      f.hp = this.maxHp;
      f.reset(s.nx * (A - 1.2), s.nz * (A - 1.2), Math.atan2(-s.nx, -s.nz));
      f.hp = this.maxHp;
      // Coffre derrière le but, à la couleur du joueur
      const chest = makeChest(f.color);
      chest.position.set(s.nx * (A + 1.9), 0, s.nz * (A + 1.9));
      chest.rotation.y = Math.atan2(-s.nx, -s.nz);
      chest.scale.setScalar(0.85);
      this.group.add(chest);
      s.chest = chest;
      // Bande colorée devant le but
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(Math.abs(s.tx) ? this.mouth * 2 : 0.35, Math.abs(s.tz) ? this.mouth * 2 : 0.35), new THREE.MeshBasicMaterial({ color: f.color, transparent: true, opacity: 0.55 }));
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(s.nx * (A - 0.2), 0.03, s.nz * (A - 0.2));
      this.group.add(strip);
      s.strip = strip;
      // Anneau lumineux qui attrape les boules
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 8, 40), new THREE.MeshBasicMaterial({ color: f.color, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.rotation.x = Math.PI / 2;
      this.group.add(ring);
      f.ringMesh = ring;
      f.held = null;
      f.catchCd = 0;
    });
    // Côtés sans joueur : fermés d'office
    for (const s of this.sides) if (!s.fighters.length) { s.alive = false; s.barrierY = 0.5; }
  }

  camera() { return { pos: new THREE.Vector3(0, 21, 17), look: new THREE.Vector3(0, -1.6, 0.4) }; }

  // Coordonnées locales d'un côté : le long du but, et profondeur vers l'intérieur.
  local(s, x, z) { return { along: x * s.tx + z * s.tz, depth: A - (x * s.nx + z * s.nz) }; }

  constrain(f) {
    const s = f.side;
    if (!s) return;
    const L = this.local(s, f.x, f.z);
    const along = clamp(L.along, -A + 1.5, A - 1.5);
    const depth = clamp(L.depth, 0.45, 3.6);
    f.x = s.nx * (A - depth) + s.tx * along;
    f.z = s.nz * (A - depth) + s.tz * along;
  }

  doJump(f) {
    // Le bouton B fait un plongeon dans la direction du stick.
    const I = f.in;
    if (Math.hypot(I.mx, I.mz) > 0.3) f.facing = Math.atan2(I.mx, I.mz);
    if (this.dash(f, 16, 0.2, 0.85)) f.model.squashV += 3;
  }

  onBump() {}

  onAction(f) {
    const b = f.held;
    if (!b) return;
    this.shoot(f, b);
  }

  // Tir : la boule part dans la direction visée, jamais vers son propre but.
  shoot(f, b) {
    let dx = Math.sin(f.facing), dz = Math.cos(f.facing);
    const s = f.side;
    const out = dx * s.nx + dz * s.nz;
    if (out > -0.35) { dx -= s.nx * (out + 0.35); dz -= s.nz * (out + 0.35); }
    const l = Math.hypot(dx, dz) || 1;
    const sp = this.variant ? 21 : 18;
    b.vx = (dx / l) * sp;
    b.vz = (dz / l) * sp;
    b.holder = null;
    b.last = f;
    b.hot = 0.7;
    f.held = null;
    f.catchCd = 0.4;
    f.model.swing();
    sfx.kick();
    this.fx.sparkBurst(b.x, 0.5, b.z, 18, [1, 0.9, 0.5], 7, 0.35, 0.45);
    this.fx.ring(b.x, 0.1, b.z, 0xfff0b0, 1.3, 0.25);
    this.stage.addShake(0.18);
    this.fx.freeze(0.03);
  }

  catchBall(f, b) {
    b.holder = f;
    b.holdT = 0;
    f.held = b;
    b.last = f;
    sfx.pickup();
    this.fx.sparkBurst(b.x, 0.5, b.z, 10, [1, 0.95, 0.6], 3, 0.3, 0.35);
  }

  spawnBall() {
    const alive = this.sides.filter((s) => s.alive);
    if (!alive.length) return;
    const s = alive[Math.floor(Math.random() * alive.length)];
    const a = Math.atan2(s.nx, s.nz) + rand(-0.45, 0.45);
    const sp = this.variant ? 10 : 8;
    const mesh = new THREE.Mesh(this.ballGeo, new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.18, emissive: 0x5a3000, emissiveIntensity: 0.5 }));
    mesh.castShadow = true;
    mesh.position.set(0, 2.5, 0);
    this.group.add(mesh);
    this.balls.push({ x: 0, z: 0, y: 2.5, vy: 0, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, mesh, last: null, hot: 0, delay: 0.6 });
    this.fx.sparkBurst(0, 0.5, 0, 24, [1, 0.85, 0.4], 5, 0.6, 0.45);
    this.fx.ring(0, 0.06, 0, 0xffe08a, 2, 0.4);
    sfx.pickup();
  }

  goal(ball, s) {
    const f = s.fighters[0];
    this.fx.coinBurst(ball.x, 0.6, ball.z, 22, 8, 0);
    this.fx.sparkBurst(ball.x, 0.6, ball.z, 40, [1, 0.75, 0.3], 9, 0.6, 0.6);
    sfx.goal();
    this.stage.addShake(0.5);
    s.hp--;
    for (const g of s.fighters) {
      g.hp = s.hp;
      if (g.dev) input.rumble(g.dev, 0.8, 200);
    }
    if (ball.last && ball.last.side !== s) ball.last.score++;
    s.lidKick = 1;
    if (s.hp <= 0) {
      s.alive = false;
      for (const g of s.fighters) this.eliminate(g, 'ko');
    }
    this.removeBall(ball);
    this.spawnQueue.push({ t: this.time + 1.2 });
    void f;
  }

  removeBall(b) {
    this.group.remove(b.mesh);
    b.mesh.material.dispose();
    b.dead = true;
  }

  updateGame(dt) {
    if (this.state === 'play') {
      const target = this.variant ? (this.time > 15 ? 5 : this.time > 6 ? 4 : 2) : this.time > 30 ? 3 : this.time > 10 ? 2 : 1;
      const pending = this.spawnQueue.length;
      if (this.balls.length + pending < target) this.spawnQueue.push({ t: this.time + 0.5 });
      for (let i = this.spawnQueue.length - 1; i >= 0; i--) {
        if (this.time >= this.spawnQueue[i].t) { this.spawnQueue.splice(i, 1); if (this.balls.length < target) this.spawnBall(); }
      }
    }
    for (const f of this.fighters) {
      f.catchCd = Math.max(0, (f.catchCd || 0) - dt);
      const r = f.ringMesh;
      if (r) {
        r.visible = f.alive;
        r.position.set(f.x, 0.12, f.z);
        const k = f.held ? 1.15 : 1;
        r.scale.setScalar(k + Math.sin(this.time * 6 + f.slot) * 0.04);
        r.material.opacity = f.held ? 0.95 : f.catchCd > 0 ? 0.25 : 0.7;
      }
    }
    // Barrières des côtés fermés
    for (const s of this.sides) {
      const ty = s.alive ? -1.2 : 0.5;
      s.barrierY += (ty - s.barrierY) * Math.min(1, dt * 4);
      s.barrier.position.y = s.barrierY;
      if (s.chest) {
        s.lidKick = Math.max(0, (s.lidKick || 0) - dt * 2);
        s.chest.userData.lid.rotation.x = -s.lidKick * 1.1;
      }
    }
    if (this.state === 'intro') return;
    if (this.state === 'end') {
      // Fin de manche : les boules s'évaporent en paillettes.
      for (const b of this.balls) { this.fx.sparkBurst(b.x, 0.5, b.z, 20, [1, 0.85, 0.4], 4, 0.6, 0.4); this.removeBall(b); }
      this.balls = [];
      return;
    }
    for (const b of this.balls) {
      if (b.dead) continue;
      if (b.delay > 0) {
        // La boule sort du médaillon en rebondissant
        b.delay -= dt;
        b.y = Math.max(BR, 2.5 * (b.delay / 0.6));
        b.mesh.position.set(b.x, b.y, b.z);
        continue;
      }
      b.y = BR;
      b.hot = Math.max(0, b.hot - dt);
      if (b.holder) {
        const f = b.holder;
        if (!f.alive) { b.holder = null; f.held = null; } else {
          b.holdT += dt;
          b.x = f.x + Math.sin(f.facing) * 1.05;
          b.z = f.z + Math.cos(f.facing) * 1.05;
          b.mesh.position.set(b.x, 0.55, b.z);
          b.mesh.rotation.y += dt * 8;
          b.mesh.material.emissiveIntensity = 0.8 + Math.sin(b.holdT * 20) * 0.3;
          if (b.holdT > 2.2) this.shoot(f, b); // tir automatique
          continue;
        }
      }
      const sp = Math.hypot(b.vx, b.vz);
      const min = this.variant ? 8.5 : 7;
      if (sp < min) { b.vx *= min / (sp || 1); b.vz *= min / (sp || 1); }
      const steps = 3;
      for (let k = 0; k < steps && !b.dead; k++) {
        b.x += (b.vx * dt) / steps;
        b.z += (b.vz * dt) / steps;
        this.collideBall(b);
      }
      if (b.dead) continue;
      b.mesh.position.set(b.x, b.y, b.z);
      b.mesh.rotation.x += b.vz * dt * 2;
      b.mesh.rotation.z -= b.vx * dt * 2;
      b.mesh.material.emissiveIntensity = 0.4 + b.hot * 1.5;
      if (Math.random() < 0.5) this.fx.glitter(b.x, 0.2, b.z, 1, 0.2);
    }
    this.balls = this.balls.filter((b) => !b.dead);
    for (const c of this.corners) c.userData.gem.rotation.y += dt * 1.5;
  }

  collideBall(b) {
    // Côtés : but ou rebond
    for (const s of this.sides) {
      const L = this.local(s, b.x, b.z);
      if (L.depth < BR) {
        const vn = b.vx * s.nx + b.vz * s.nz;
        if (s.alive && Math.abs(L.along) < this.mouth - BR * 0.3) {
          if (L.depth < -0.6) { this.goal(b, s); return; }
          continue;
        }
        if (vn > 0) {
          b.vx -= 2 * vn * s.nx; b.vz -= 2 * vn * s.nz;
          const push = BR - L.depth;
          b.x -= s.nx * push; b.z -= s.nz * push;
          sfx.bounce();
          this.fx.sparkBurst(b.x + s.nx * BR, 0.4, b.z + s.nz * BR, 5, [1, 0.9, 0.6], 3, 0.25, 0.3);
        }
      }
    }
    // Plots d'angle
    for (const c of this.corners) {
      const dx = b.x - c.position.x, dz = b.z - c.position.z;
      const d = Math.hypot(dx, dz);
      if (d < CORNER_R + BR) {
        const nx = dx / d, nz = dz / d;
        const vn = b.vx * nx + b.vz * nz;
        if (vn < 0) { b.vx -= 2 * vn * nx; b.vz -= 2 * vn * nz; sfx.bounce(); }
        b.x = c.position.x + nx * (CORNER_R + BR);
        b.z = c.position.z + nz * (CORNER_R + BR);
      }
    }
    // Gardiens : l'anneau lumineux attrape la boule, sinon elle rebondit.
    for (const f of this.fighters) {
      if (!f.alive) continue;
      const dx = b.x - f.x, dz = b.z - f.z;
      const d = Math.hypot(dx, dz);
      const R = f.radius + BR + 0.35 + (f.dashT > 0 ? 0.3 : 0);
      if (d < R && d > 1e-4) {
        if (!f.held && (f.catchCd || 0) <= 0) { this.catchBall(f, b); return; }
        const nx = dx / d, nz = dz / d;
        const vn = b.vx * nx + b.vz * nz;
        if (vn < 0) { b.vx -= 2 * vn * nx; b.vz -= 2 * vn * nz; b.last = f; sfx.bounce(); }
        b.x = f.x + nx * R; b.z = f.z + nz * R;
      }
    }
  }

  updateVisuals() { this.bd.update(this.vt); }

  hudInfo(f) { return { kind: 'pips', value: Math.max(0, f.hp), max: this.maxHp }; }
  rankScore(f) { return Math.max(0, f.hp) * 10 + f.score; }

  // --- Bot ---
  botThink(f, b, lvl) {
    const s = f.side;
    let threat = null, tmin = Infinity, predAlong = 0;
    for (const ball of this.balls) {
      const L = this.local(s, ball.x, ball.z);
      const vn = ball.vx * s.nx + ball.vz * s.nz;
      const vt = ball.vx * s.tx + ball.vz * s.tz;
      if (vn <= 0.5) continue;
      const t = (L.depth - 0.6) / vn;
      let pa = L.along + vt * t;
      // Repli des rebonds sur les murs latéraux
      const lim = A - 0.5;
      for (let k = 0; k < 3; k++) { if (pa > lim) pa = 2 * lim - pa; if (pa < -lim) pa = -2 * lim - pa; }
      if (Math.abs(pa) > this.mouth + 1) continue;
      if (t < tmin) { tmin = t; threat = ball; predAlong = pa; }
    }
    let ga, gd;
    if (threat) {
      ga = predAlong + rand(-1, 1) * lvl.err * 1.6;
      gd = tmin > 0.6 ? 1.2 : 0.9;
      const fl = this.local(s, f.x, f.z);
      if (Math.abs(fl.along - ga) > 2.2 && tmin < 0.45 && Math.random() < lvl.dodge) {
        b.mx = 0; b.mz = 0;
        const dir = Math.sign(ga - fl.along);
        b.face = Math.atan2(s.tx * dir, s.tz * dir);
        b.jump = true;
      }
    } else {
      ga = 0; gd = 1.6;
      let near = null, nd = Infinity;
      for (const ball of this.balls) {
        const L = this.local(s, ball.x, ball.z);
        if (L.depth < 4) { const d = Math.hypot(ball.x - f.x, ball.z - f.z); if (d < nd) { nd = d; near = L; } }
      }
      if (near) { ga = near.along; gd = clamp(near.depth, 0.6, 3.2); }
    }
    ga = clamp(ga, -this.mouth, this.mouth);
    const tx = s.nx * (A - gd) + s.tx * ga;
    const tz = s.nz * (A - gd) + s.tz * ga;
    this.steer(b, f.x, f.z, tx, tz, 0.25);
    // Frappe : viser le but d'un adversaire vivant
    const targets = this.sides.filter((o) => o.alive && o !== s && !o.fighters.some((g) => g.team === f.team));
    let aimSide = targets[0];
    if (targets.length > 1) {
      aimSide = targets.reduce((a, o) => (o.hp < a.hp ? o : a), targets[0]);
      if (Math.random() < 0.4) aimSide = targets[Math.floor(Math.random() * targets.length)];
    }
    if (aimSide) {
      const gx = aimSide.nx * A + aimSide.tx * rand(-1, 1) * this.mouth * 0.7;
      const gz = aimSide.nz * A + aimSide.tz * rand(-1, 1) * this.mouth * 0.7;
      b.face = Math.atan2(gx - f.x, gz - f.z) + rand(-1, 1) * lvl.err * 0.7;
    }
    if (f.held) {
      // Tirer une fois la visée à peu près alignée (ou si on traîne)
      if ((b.face != null && Math.abs(angleDiff(f.facing, b.face)) < 0.25) || f.held.holdT > 1.2) b.act = Math.random() < 0.5 + lvl.aggr * 0.5;
    }
    void angleDiff; void TAU;
  }
}
