// Mini-jeu « Patate Dorée » (famille Survie) : un grand plateau d'or tient en
// équilibre sur une pointe. Il penche du côté où se tiennent les joueurs, et des
// patates d'or brûlantes roulent dans la pente. En toucher une change en statue
// et expédie hors de l'arène ; on peut sauter par-dessus ou les frapper pour les
// envoyer sur un rival. Il y en a de plus en plus.
import * as THREE from 'three';
import { MiniGame, GRAVITY } from './base.js';
import { buildBackdrop, seaHeight } from '../engine/backdrop.js';
import { sfx } from '../audio/audio.js';
import { rand, TAU, clamp, nativeRandom } from '../engine/util.js';
import { radialMaterial } from '../engine/materials.js';

const R = 6.6, MAXT = 0.2, SLIDE = 26;
const POT_R = 0.38;    // rayon de contact d'une patate (un peu indulgent)
const JUMP_OVER = 0.55; // hauteur de saut qui suffit pour passer au-dessus
const ROLL_MIN = 2.6, ROLL_MAX = 11, KICK = 12;
const DROP_H = 9, DROP_V = 8;

// Forme bosselée d'une patate, la même pour toutes.
function potatoGeometry() {
  const g = new THREE.SphereGeometry(0.55, 28, 20);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.07 * Math.sin(x * 7 + 1) * Math.cos(y * 6) + 0.06 * Math.sin(z * 8 + y * 5);
    p.setXYZ(i, x * k * 1.25, y * k * 0.88, z * k * 0.95);
  }
  g.computeVertexNormals();
  return g;
}

export class Patate extends MiniGame {
  static meta = {
    id: 'patate', name: 'Patate Dorée', family: 'survie', world: 'volcan', duration: 60, calmStart: 3,
    rule: 'Touche une patate brûlante et tu t\'envoles hors de l\'arène ! Saute par-dessus, ou frappe-la pour l\'envoyer sur un rival.',
    controls: { action: 'Frapper', jump: 'Sauter' },
    tips: ['Frappe une patate : elle file droit devant toi', 'Le plateau penche là où vous êtes, et les patates suivent'],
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
    const potGeo = potatoGeometry();
    const ringGeo = new THREE.RingGeometry(0.6, 0.82, 36).rotateX(-Math.PI / 2);
    this.potMat = new THREE.MeshStandardMaterial({ color: 0xffb52e, metalness: 0.75, roughness: 0.35, emissive: 0xff3a00, emissiveIntensity: 0.35 });
    this.maxPots = this.variant ? 9 : 8;
    for (let i = 0; i < this.maxPots; i++) {
      const m = new THREE.Mesh(potGeo, this.potMat);
      m.castShadow = true;
      m.visible = false;
      // Rond rouge : point de chute annoncé, puis zone de danger sous la patate.
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xff3a1a, transparent: true, opacity: 0.6, depthWrite: false }));
      ring.visible = false;
      this.plate.add(ring);
      this.group.add(m);
      this.pots.push({ m, ring, state: 'off', x: 0, z: 0, vx: 0, vz: 0, y: 0, vy: 0, rot: 0, by: null, byT: 0, safe: 0, calm: 0 });
    }
  }

  spawn() {
    this.fighters.forEach((f, i) => {
      const a = (i / this.fighters.length) * TAU + Math.PI / 4;
      f.flying = false;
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
    const fx = Math.sin(f.facing), fz = Math.cos(f.facing);
    // Patate à portée devant soi (ou collée à soi) : elle part tout droit.
    let best = null, bd = 2.1;
    for (const p of this.pots) {
      if (p.state !== 'roll') continue;
      const dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz);
      if (d < bd && (d < 1.2 || (dx * fx + dz * fz) / d > 0.35)) { bd = d; best = p; }
    }
    if (best) {
      best.vx = fx * KICK; best.vz = fz * KICK;
      best.by = f; best.byT = 2; best.safe = 0.6;
      f.model.swing();
      sfx.hit(1);
      this.fx.sparkBurst(best.x, 0.7, best.z, 22, [1, 0.6, 0.2], 7, 0.4, 0.4);
      this.fx.ring(best.x, 0.3, best.z, 0xffa040, 1.8, 0.3);
      this.stage.addShake(0.2);
      return;
    }
    this.shove(f, 1.9, 1.0, 10);
  }

  // Fait tomber une patate du ciel, le plus loin possible des joueurs.
  dropPot(p) {
    let bx = 0, bz = 0, bd = -1;
    for (let i = 0; i < 5; i++) {
      const a = rand(0, TAU), r = rand(0, 3.6);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      let d = 99;
      for (const f of this.fighters) if (f.alive) d = Math.min(d, Math.hypot(f.x - x, f.z - z));
      if (d > bd) { bd = d; bx = x; bz = z; }
    }
    Object.assign(p, { state: 'drop', x: bx, z: bz, y: DROP_H, vx: 0, vz: 0, vy: 0, by: null, byT: 0, safe: 0 });
  }

  // Touché : statue d'or, et grand vol plané jusque dans la lave.
  launch(f, p) {
    const sp = Math.hypot(p.vx, p.vz) || 1;
    const r = Math.hypot(f.x, f.z) || 1;
    // Direction : celle de la patate, corrigée vers l'extérieur du plateau.
    let dx = p.vx / sp + f.x / r * 1.1, dz = p.vz / sp + f.z / r * 1.1;
    let l = Math.hypot(dx, dz);
    if (l < 0.2) { dx = f.x / r; dz = f.z / r; l = 1; }
    dx /= l; dz /= l;
    // Vitesse calculée pour retomber à coup sûr au-delà du bord.
    const dot = f.x * dx + f.z * dz;
    const out = -dot + Math.sqrt(Math.max(0, dot * dot + (R + 2.2) ** 2 - f.x * f.x - f.z * f.z));
    const vy = 14 * Math.sqrt(this.gMul);
    const speed = Math.max(9, out / (2 * vy / (GRAVITY * this.gMul)));
    if (p.by && p.by !== f && p.byT > 0) { f.lastHitBy = p.by; f.lastHitT = this.time; }
    f.y += this.heightAt(f.x, f.z);
    this.fx.sparkBurst(f.x, 1, f.z, 30, [1, 0.5, 0.15], 9, 0.6, 0.5);
    sfx.hit(1);
    sfx.throw();
    this.eliminate(f, 'launch');
    f.falling = true; f.onGround = false; f.flying = true;
    f.vx = 0; f.vz = 0;
    f.kx = dx * speed; f.kz = dz * speed; f.vy = vy;
  }

  updateGame(dt) {
    // La pente suit le centre de gravité des joueurs (et des patates).
    let mx = 0, mz = 0, m = 0;
    for (const f of this.fighters) if (f.alive && !f.falling) { mx += f.x * f.mass; mz += f.z * f.mass; m += f.mass; }
    for (const p of this.pots) if (p.state === 'roll') { mx += p.x * 0.4; mz += p.z * 0.4; m += 0.4; }
    const gx = m ? mx / Math.max(m, 3) : 0, gz = m ? mz / Math.max(m, 3) : 0;
    const k = this.state === 'play' ? Math.min(1, 0.3 + this.time / 12) : 0;
    const wantZ = clamp(gx / R * 2.4, -1, 1) * MAXT * k;
    const wantX = clamp(-gz / R * 2.4, -1, 1) * MAXT * k;
    this.tz += (wantZ - this.tz) * Math.min(1, dt * 1.6);
    this.tx += (wantX - this.tx) * Math.min(1, dt * 1.6);
    // Pente : accélération vers le bas du plateau.
    const ax = Math.sin(this.tz) * SLIDE, az = -Math.sin(this.tx) * SLIDE;
    if (this.state === 'play') for (const f of this.fighters) if (f.alive && !f.falling && f.onGround) { f.kx += ax * dt * 0.55; f.kz += az * dt * 0.55; }
    // De plus en plus de patates : une au départ (deux en corsé), une de plus toutes les 5 secondes.
    if (this.state === 'play' && this.time > 1) {
      const want = Math.min(this.maxPots, 1 + this.variant + Math.floor(this.time / 5));
      const live = this.pots.filter((p) => p.state !== 'off').length;
      if (live < want) this.dropPot(this.pots.find((p) => p.state === 'off'));
    }
    const top = (this.variant ? 1.15 : 1) * Math.min(ROLL_MAX, 4 + this.time * 0.2);
    for (const p of this.pots) {
      if (p.state === 'off') continue;
      p.byT = Math.max(0, p.byT - dt);
      p.safe = Math.max(0, p.safe - dt);
      p.calm = Math.max(0, p.calm - dt);
      if (p.state === 'drop') {
        p.y -= DROP_V * dt;
        if (p.y > 0) continue;
        p.y = 0; p.state = 'roll'; p.calm = 0.3; // à peine posée, elle ne touche personne
        const a = rand(0, TAU);
        p.vx = Math.cos(a) * ROLL_MIN; p.vz = Math.sin(a) * ROLL_MIN;
        this.fx.dust(p.x, p.z, 8);
        this.stage.addShake(0.15);
        sfx.land();
      }
      if (p.state === 'out') {
        p.vy -= 26 * dt; p.y += p.vy * dt; p.x += p.vx * dt; p.z += p.vz * dt;
        if (p.y < -9) p.state = 'off';
        continue;
      }
      if (this.state === 'play') { p.vx += ax * dt; p.vz += az * dt; }
      // Une patate frappée garde son élan ; les autres restent assez lentes pour être lues.
      let sp = Math.hypot(p.vx, p.vz);
      const lim = p.byT > 0 ? Math.max(KICK, top) : top;
      const goal = clamp(sp, ROLL_MIN, lim);
      if (sp > 1e-3) { p.vx *= goal / sp; p.vz *= goal / sp; } else p.vx = ROLL_MIN;
      p.x += p.vx * dt; p.z += p.vz * dt;
      if (Math.hypot(p.x, p.z) > R) { p.y = this.heightAt(p.x, p.z); p.state = 'out'; p.vy = 0; sfx.whoosh(); continue; }
      if (this.state !== 'play' || p.calm > 0) continue;
      for (const f of this.fighters) {
        if (!f.alive || f.falling || f.y > JUMP_OVER) continue;
        if (p.by === f && p.safe > 0) continue;
        // « Tous géants » : même zone de contact, sinon impossible de sauter par-dessus.
        const fr = this.mods.size > 1 ? f.radius / 1.3 : f.radius;
        if (Math.hypot(f.x - p.x, f.z - p.z) < fr + POT_R) this.launch(f, p);
        if (this.state !== 'play') break;
      }
    }
    // Les patates se cognent entre elles.
    for (let i = 0; i < this.pots.length; i++) for (let j = i + 1; j < this.pots.length; j++) {
      const a = this.pots[i], b = this.pots[j];
      if (a.state !== 'roll' || b.state !== 'roll') continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
      if (d >= 1.05 || d < 1e-4) continue;
      const nx = dx / d, nz = dz / d, push = (1.05 - d) / 2;
      a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
      const vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (vn > 0) { a.vx -= vn * nx; a.vz -= vn * nz; b.vx += vn * nx; b.vz += vn * nz; if (vn > 2) sfx.bounce(); }
    }
    for (const f of this.fighters) {
      if (f.alive && !f.falling && this.state === 'play') f.score = Math.floor(this.time);
      if (f.falling && f.alive && f.y < seaHeight(f.x, f.z, this.time) + 0.4) {
        this.fx.splash(f.x, seaHeight(f.x, f.z, this.time), f.z);
        sfx.splash();
        this.eliminate(f, 'fall');
        f.vy = -1;
      }
      if (f.flying) {
        const sea = seaHeight(f.x, f.z, this.time);
        if (f === this.decisive && this.focus) this.focus.set(f.x, Math.max(-2, f.y), f.z);
        if (f.y < sea + 0.4) { f.flying = false; f.vx = f.vz = f.kx = f.kz = 0; this.fx.splash(f.x, sea, f.z); sfx.splash(); }
      }
      if (!f.alive && f.falling && f.y < -7.5) { f.y = -7.5; f.vy = 0; }
    }
  }

  updateVisuals(dt) {
    this.bd.update(this.vt);
    this.plate.rotation.set(this.tx, 0, this.tz);
    this.potMat.emissiveIntensity = 0.35 + 0.2 * Math.sin(this.vt * 7);
    for (const p of this.pots) {
      p.m.visible = p.state !== 'off';
      p.ring.visible = p.state === 'drop' || p.state === 'roll';
      if (!p.m.visible) continue;
      p.rot += Math.hypot(p.vx, p.vz) * dt * 1.6;
      p.m.position.set(p.x, p.y + (p.state === 'out' ? 0 : this.heightAt(p.x, p.z)) + 0.45, p.z);
      p.m.rotation.set(0, Math.atan2(p.vx, p.vz) + Math.PI / 2, p.rot);
      p.ring.position.set(p.x, 0.03, p.z);
      p.ring.scale.setScalar(p.state === 'drop' ? 1 + p.y / DROP_H : 1);
      p.ring.material.opacity = p.state === 'drop' ? 0.5 + 0.4 * Math.sin(this.vt * 20) : 0.45;
      if (p.state === 'roll' && nativeRandom() < (p.byT > 0 ? 0.9 : 0.25)) this.fx.sparkBurst(p.x, p.m.position.y, p.z, 1, [1, 0.5, 0.2], 1.5, 0.35, 0.3);
    }
    for (const f of this.fighters) {
      if (f.flying) { f.model.root.rotation.x = this.vt * 11; this.fx.sparkBurst(f.x, f.y + 0.8, f.z, 1, [1, 0.82, 0.3], 1.5, 0.5, 0.4); }
      else if (f.model.root.rotation.x) f.model.root.rotation.x = 0;
      if (!f.alive && f.falling && f.y <= -7.4) f.model.root.visible = false;
    }
    for (const f of this.fighters) if (!f.falling) f.model.root.position.y += this.heightAt(f.x, f.z);
  }

  dispose() {
    for (const f of this.fighters) { f.flying = false; f.model.root.rotation.x = 0; }
    super.dispose();
  }

  aliveSides() {
    return new Set(this.fighters.filter((f) => f.alive).map((f) => f.team));
  }
  hudInfo(f) { return { kind: 'coins', value: f.alive ? 'Debout · ' + f.score + ' s' : 'Tombé · ' + f.score + ' s' }; }

  botThink(f, b, lvl) {
    b.face = null;
    // Contre-poids : se placer à l'opposé de la pente, loin du bord et des patates.
    // Chacun garde son coin, sinon tout le monde se retrouve au centre.
    const home = (this.fighters.indexOf(f) / this.fighters.length) * TAU + Math.PI / 4;
    let gx = Math.cos(home) * 2.8 - Math.sin(this.tz) * 6, gz = Math.sin(home) * 2.8 + Math.sin(this.tx) * 6;
    for (const p of this.pots) {
      if (p.state !== 'roll' && p.state !== 'drop') continue;
      const rx = f.x - p.x, rz = f.z - p.z, d = Math.hypot(rx, rz) || 1;
      if (d > 3.4) continue;
      const closing = (p.vx * rx + p.vz * rz) / d; // vitesse d'approche
      // S'écarter sur le côté de la trajectoire plutôt que courir devant.
      const w = (3.4 - d) * (0.6 + lvl.dodge);
      const side = p.vx * rz - p.vz * rx > 0 ? 1 : -1;
      const sp = Math.hypot(p.vx, p.vz) || 1;
      gx += rx / d * w * 1.5 - p.vz / sp * side * w * 1.5;
      gz += rz / d * w * 1.5 + p.vx / sp * side * w * 1.5;
      if (closing > 1 && p.state === 'roll') {
        const tHit = (d - f.radius - POT_R) / closing;
        const ne = this.nearestEnemy(f);
        if (d < 2 && f.actCd <= 0 && ne && Math.random() < lvl.aggr * 0.6) {
          b.face = Math.atan2(ne.f.x - f.x, ne.f.z - f.z) + rand(-1, 1) * lvl.err * 0.5;
          b.act = true;
        } else if (tHit < 0.3 && Math.random() < lvl.dodge) b.jump = true;
      }
    }
    const lim = R * 0.55, gr = Math.hypot(gx, gz);
    if (gr > lim) { gx *= lim / gr; gz *= lim / gr; }
    const ne = this.nearestEnemy(f);
    if (ne && ne.d < 1.8 && f.actCd <= 0 && !b.act && Math.random() < lvl.aggr * 0.5) { b.face = Math.atan2(ne.f.x - f.x, ne.f.z - f.z); b.act = true; }
    this.steer(b, f.x, f.z, gx, gz, 0.4);
  }
}
