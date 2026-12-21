// Mini-jeu « Caisses en Folie » (famille Lancer) : des caisses dorées et des
// bombes de pièces tombent du ciel. On les ramasse et on les lance sur les
// autres. Trois coups et c'est la statue d'or.
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { makeCrate, makeBomb, marbleTexture, makePillar } from './decor.js';
import { sfx } from '../audio/audio.js';
import { rand, angleDiff, TAU } from '../engine/util.js';

const W = 8.6; // demi-largeur jouable
const D = 6.1; // demi-profondeur jouable
const THROW_V = 17;

export class Caisses extends MiniGame {
  static meta = {
    id: 'caisses', name: 'Caisses en Folie', family: 'lancer', world: 'cour', duration: 90,
    rule: 'Ramassez les caisses dorées et lancez-les sur vos rivaux : trois coups et c\'est la statue d\'or !',
    controls: { action: 'Ramasser / Lancer', jump: 'Sauter' },
    tips: ['Les bombes de pièces explosent 3 secondes après la prise', 'Saute par-dessus les caisses lancées'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'cour', { islands: [[-19, -4, -12], [19, -3.5, -10], [-22, -5, 8], [22, -5, 7]] });
    const tex = marbleTexture('#ffd2a6', '#f4b98e', '#c9862a', 9);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 1.4);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(2 * W + 1.4, 1.2, 2 * D + 1.4), [
      new THREE.MeshStandardMaterial({ color: 0xc99a7a, roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ color: 0xc99a7a, roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.05 }),
      new THREE.MeshStandardMaterial({ color: 0xc99a7a }),
      new THREE.MeshStandardMaterial({ color: 0xc99a7a, roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ color: 0xc99a7a, roughness: 0.8 }),
    ]);
    floor.position.y = -0.6;
    floor.receiveShadow = true;
    this.group.add(floor);
    const under = new THREE.Mesh(new THREE.ConeGeometry(W * 1.05, 7, 8, 2), new THREE.MeshStandardMaterial({ color: 0xb07a5a, roughness: 0.9, flatShading: true }));
    under.rotation.x = Math.PI;
    under.scale.z = D / W;
    under.position.y = -4.7;
    this.group.add(under);
    // Murets dorés
    const railMat = new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.25 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xf6e2cc, roughness: 0.55 });
    const wall = (x, z, w, d) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.6, d), stoneMat);
      m.position.set(x, 0.3, z);
      m.castShadow = m.receiveShadow = true;
      const r = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.12, d + 0.04), railMat);
      r.position.set(x, 0.62, z);
      r.castShadow = true;
      this.group.add(m, r);
    };
    wall(0, -D - 0.55, 2 * W + 1.4, 0.3);
    wall(0, D + 0.55, 2 * W + 1.4, 0.3);
    wall(-W - 0.55, 0, 0.3, 2 * D + 0.8);
    wall(W + 0.55, 0, 0.3, 2 * D + 0.8);
    for (const [x, z] of [[-W - 0.55, -D - 0.55], [W + 0.55, -D - 0.55], [-W - 0.55, D + 0.55], [W + 0.55, D + 0.55]]) {
      const p = makePillar(1.6, 0.32);
      p.position.set(x, 0, z);
      this.group.add(p);
    }
    this.items = [];
    this.spawnT = 1.2;
    this.markerGeo = new THREE.CircleGeometry(0.55, 24);
    this.markerGeo.rotateX(-Math.PI / 2);
  }

  spawn() {
    const pts = [[-5, -3], [5, -3], [-5, 3], [5, 3]];
    this.fighters.forEach((f, i) => {
      f.reset(pts[i][0], pts[i][1], Math.atan2(-pts[i][0], -pts[i][1]));
      f.hp = 3;
    });
  }

  camera() {
    return { pos: new THREE.Vector3(0, 17, 17.5), look: new THREE.Vector3(0, -1, 0.9) };
  }

  constrain(f) {
    const r = f.radius * 0.8;
    if (f.x < -W + r) { f.x = -W + r; f.kx = Math.abs(f.kx) * 0.3; }
    if (f.x > W - r) { f.x = W - r; f.kx = -Math.abs(f.kx) * 0.3; }
    if (f.z < -D + r) { f.z = -D + r; f.kz = Math.abs(f.kz) * 0.3; }
    if (f.z > D - r) { f.z = D - r; f.kz = -Math.abs(f.kz) * 0.3; }
  }

  speedMul(f) { return f.carry ? 0.84 : 1; }

  addItem(kind) {
    let x = 0, z = 0;
    for (let tries = 0; tries < 20; tries++) {
      x = rand(-W + 1.2, W - 1.2);
      z = rand(-D + 1.2, D - 1.2);
      const near = this.fighters.some((f) => Math.hypot(f.x - x, f.z - z) < 1.4) || this.items.some((it) => Math.hypot(it.x - x, it.z - z) < 1.2);
      if (!near) break;
    }
    const mesh = kind === 'bomb' ? makeBomb() : makeCrate();
    mesh.position.set(x, 12, z);
    this.group.add(mesh);
    const marker = new THREE.Mesh(this.markerGeo, new THREE.MeshBasicMaterial({ color: kind === 'bomb' ? 0x5a1a3a : 0x6a3a10, transparent: true, opacity: 0.3, depthWrite: false }));
    marker.position.set(x, 0.02, z);
    this.group.add(marker);
    this.items.push({ kind, mesh, marker, x, z, y: 12, vx: 0, vz: 0, vy: -2, state: 'drop', owner: null, thrower: null, fuse: -1, rot: rand(0, TAU), spin: 0 });
  }

  removeItem(it) {
    this.group.remove(it.mesh);
    it.mesh.traverse((o) => { if (o.isMesh && o.material && !o.material.map) o.material.dispose(); else if (o.isMesh) o.material.dispose(); });
    if (it.marker) { this.group.remove(it.marker); it.marker.material.dispose(); }
    if (it.owner) it.owner.carry = null;
    it.dead = true;
  }

  dropCarry(f) {
    const it = f.carry;
    if (!it) return;
    f.carry = null;
    it.owner = null;
    it.state = 'thrown';
    it.thrower = null;
    it.vx = rand(-2, 2); it.vz = rand(-2, 2); it.vy = 3;
  }

  onAction(f) {
    if (f.actCd > 0) return;
    if (f.carry) {
      const it = f.carry;
      f.carry = null;
      it.owner = null;
      it.state = 'thrown';
      it.thrower = f;
      const ax = Math.sin(f.facing), az = Math.cos(f.facing);
      it.vx = ax * THROW_V + f.vx * 0.3;
      it.vz = az * THROW_V + f.vz * 0.3;
      it.vy = 2.6;
      it.y = f.y + 1.5;
      it.x = f.x + ax * 0.5;
      it.z = f.z + az * 0.5;
      it.spin = 9;
      f.model.swing();
      f.actCd = 0.2;
      sfx.throw();
      return;
    }
    let best = null, bd = 1.45;
    for (const it of this.items) {
      if (it.state !== 'ground') continue;
      const d = Math.hypot(it.x - f.x, it.z - f.z);
      if (d < bd) { bd = d; best = it; }
    }
    if (best) {
      best.state = 'carried';
      best.owner = f;
      f.carry = best;
      f.actCd = 0.18;
      if (best.kind === 'bomb' && best.fuse < 0) best.fuse = this.variant ? 2.4 : 3.2;
      sfx.pickup();
    }
  }

  damage(f, dx, dz, by, power = 9) {
    if (!f.alive || f.invul > 0 || this.state !== 'play') return false;
    f.hp--;
    if (by && by.team !== f.team) by.score++;
    f.invul = 1.3;
    const l = Math.hypot(dx, dz) || 1;
    this.knock(f, dx / l, dz / l, power, 0.55, by);
    this.fx.coinBurst(f.x, f.y + 1, f.z, 8, 5, 0);
    if (f.carry) this.dropCarry(f);
    if (f.hp <= 0) {
      this.eliminate(f, 'ko');
      f.statue = true;
      f.kx *= 0.3; f.kz *= 0.3;
    }
    return true;
  }

  shatter(it) {
    this.fx.coinBurst(it.x, Math.max(0.3, it.y), it.z, 10, 5, 0);
    this.fx.sparkBurst(it.x, Math.max(0.3, it.y), it.z, 18, [1, 0.8, 0.35], 6, 0.5, 0.4);
    sfx.crash();
    this.removeItem(it);
  }

  explode(it) {
    if (it.dead) return;
    const x = it.x, z = it.z, y = Math.max(0.4, it.y);
    const carrier = it.owner;
    this.removeItem(it);
    sfx.explode();
    this.stage.addShake(0.9);
    this.stage.punch(0.05);
    this.fx.freeze(0.07);
    this.fx.ring(x, 0.15, z, 0xffb03a, 3.4, 0.5);
    this.fx.sparkBurst(x, y, z, 70, [1, 0.6, 0.2], 11, 0.7, 0.8, -6);
    this.fx.coinBurst(x, y, z, 26, 9, 0);
    const R = 2.9;
    for (const f of this.fighters) {
      const d = Math.hypot(f.x - x, f.z - z);
      if (f.alive && (d < R || f === carrier)) this.damage(f, f.x - x || rand(-1, 1), f.z - z || rand(-1, 1), it.thrower, 13);
    }
    for (const o of this.items) {
      if (o.dead || Math.hypot(o.x - x, o.z - z) > R) continue;
      if (o.kind === 'bomb') o.fuse = Math.min(o.fuse < 0 ? 0.15 : o.fuse, 0.15);
      else if (o.state !== 'carried') this.shatter(o);
    }
  }

  updateGame(dt) {
    if (this.state === 'play') {
      this.spawnT -= dt;
      const maxItems = this.variant ? 8 : 7;
      if (this.spawnT <= 0 && this.items.length < maxItems) {
        this.spawnT = this.variant ? rand(0.8, 1.3) : rand(1.1, 1.8);
        const bombChance = this.variant ? 0.4 : this.time > 20 ? 0.25 : 0.12;
        this.addItem(Math.random() < bombChance ? 'bomb' : 'crate');
      }
    }
    for (const it of this.items) {
      if (it.dead) continue;
      if (it.kind === 'bomb' && it.fuse >= 0) {
        it.fuse -= dt;
        const blink = it.fuse < 1 ? 16 : 6;
        it.mesh.userData.spark.scale.setScalar(1 + Math.sin(this.time * blink * 2) * 0.5);
        it.mesh.userData.body.material.emissive.setRGB(Math.sin(this.time * blink) > 0 ? 0.5 : 0, 0.05, 0);
        if (Math.random() < 0.3) this.fx.sparkBurst(it.x, it.y + 0.66, it.z, 1, [1, 0.8, 0.3], 1.5, 0.3, 0.25);
        if (it.fuse <= 0) { this.explode(it); continue; }
      }
      if (it.state === 'drop') {
        it.vy -= 24 * dt;
        it.y += it.vy * dt;
        const k = Math.max(0, 1 - it.y / 12);
        it.marker.scale.setScalar(0.4 + k * 0.8);
        it.marker.material.opacity = 0.15 + k * 0.4;
        if (it.y < 1.7) {
          for (const f of this.fighters) {
            if (f.alive && Math.hypot(f.x - it.x, f.z - it.z) < 0.85 && f.y < 0.8) {
              this.damage(f, f.x - it.x || 1, f.z - it.z || 0, null, 8);
              sfx.bonk();
            }
          }
        }
        if (it.y <= 0.45) {
          it.y = 0.45; it.vy = 0;
          it.state = 'ground';
          this.group.remove(it.marker);
          it.marker.material.dispose();
          it.marker = null;
          sfx.land();
          this.fx.dust(it.x, it.z, 6);
        }
      } else if (it.state === 'carried') {
        const f = it.owner;
        it.x = f.x; it.z = f.z; it.y = f.y + 2.0;
        it.rot = f.facing;
      } else if (it.state === 'thrown') {
        it.vy -= 16 * dt;
        it.x += it.vx * dt; it.y += it.vy * dt; it.z += it.vz * dt;
        it.rot += it.spin * dt;
        let hit = false;
        for (const f of this.fighters) {
          if (f === it.thrower || f.falling) continue;
          if (!f.alive && !f.statue) continue;
          if (it.thrower && f.alive && f.team === it.thrower.team) continue;
          const d = Math.hypot(f.x - it.x, f.z - it.z);
          if (d < f.radius + 0.42 && it.y > f.y - 0.1 && it.y < f.y + 1.75) {
            if (f.alive) this.damage(f, it.vx, it.vz, it.thrower, 10);
            hit = true;
            break;
          }
        }
        const outX = Math.abs(it.x) > W + 0.2;
        const outZ = Math.abs(it.z) > D + 0.2;
        if (it.kind === 'bomb') {
          if (hit) { this.explode(it); continue; }
          if (outX) { it.vx *= -0.6; it.x = Math.sign(it.x) * (W + 0.2); sfx.bounce(); }
          if (outZ) { it.vz *= -0.6; it.z = Math.sign(it.z) * (D + 0.2); sfx.bounce(); }
          if (it.y <= 0.42) {
            it.y = 0.42;
            if (Math.abs(it.vy) > 3) { it.vy = -it.vy * 0.45; sfx.bounce(); } else { it.vy = 0; it.state = 'ground'; }
            it.vx *= 0.7; it.vz *= 0.7;
          }
        } else if (hit || outX || outZ || it.y <= 0.45) {
          this.shatter(it);
          continue;
        }
      } else if (it.state === 'ground') {
        it.x += it.vx * dt; it.z += it.vz * dt;
        it.vx *= Math.exp(-3 * dt); it.vz *= Math.exp(-3 * dt);
        it.x = Math.max(-W, Math.min(W, it.x));
        it.z = Math.max(-D, Math.min(D, it.z));
      }
      it.mesh.position.set(it.x, it.y, it.z);
      it.mesh.rotation.set(it.state === 'thrown' ? it.rot : 0, it.state === 'carried' ? it.rot : 0, 0);
    }
    this.items = this.items.filter((it) => !it.dead);
  }

  updateVisuals() { this.bd.update(this.vt); }

  hudInfo(f) { return { kind: 'hearts', value: Math.max(0, f.hp), max: 3 }; }
  rankScore(f) { return Math.max(0, f.hp) * 10 + f.score; }

  // --- Bot ---
  botThink(f, b, lvl) {
    const enemies = this.fighters.filter((o) => o.alive && o.team !== f.team);
    b.face = null;
    let gx = f.x, gz = f.z;
    let danger = false;
    // Fuir les bombes allumées et les chutes de caisses
    for (const it of this.items) {
      const d = Math.hypot(it.x - f.x, it.z - f.z);
      const lit = it.kind === 'bomb' && it.fuse >= 0 && it.fuse < 1.4 && it.owner !== f;
      if ((lit && d < 3.4) || (it.state === 'drop' && it.y < 6 && d < 1.3)) {
        gx = f.x + (f.x - it.x) / (d || 1) * 3;
        gz = f.z + (f.z - it.z) / (d || 1) * 3;
        danger = true;
      }
      // Esquive d'un projectile
      if (it.state === 'thrown' && it.thrower && it.thrower.team !== f.team && it.y < 1.6) {
        const rx = f.x - it.x, rz = f.z - it.z;
        const vv = it.vx * it.vx + it.vz * it.vz;
        const tc = (rx * it.vx + rz * it.vz) / (vv || 1);
        if (tc > 0 && tc < 0.42) {
          const mx = it.x + it.vx * tc - f.x, mz = it.z + it.vz * tc - f.z;
          if (Math.hypot(mx, mz) < 1.1 && Math.random() < lvl.dodge) b.jump = true;
        }
      }
    }
    if (!danger) {
      if (f.carry) {
        let target = null, bd = Infinity;
        for (const o of enemies) { const d = Math.hypot(o.x - f.x, o.z - f.z); if (d < bd) { bd = d; target = o; } }
        if (target) {
          const t = bd / THROW_V;
          const lead = lvl.err < 0.2 ? 1 : 0.4;
          const px = target.x + (target.vx + target.kx) * t * lead;
          const pz = target.z + (target.vz + target.kz) * t * lead;
          const aim = Math.atan2(px - f.x, pz - f.z) + rand(-1, 1) * lvl.err * 0.5;
          b.face = aim;
          if (bd > 8) { gx = target.x; gz = target.z; } else if (bd < 3) { gx = f.x - (target.x - f.x); gz = f.z - (target.z - f.z); } else {
            gx = f.x + Math.cos(aim) * 1.5; gz = f.z - Math.sin(aim) * 1.5;
          }
          const urgent = f.carry.kind === 'bomb' && f.carry.fuse < 1.1;
          if ((Math.abs(angleDiff(f.facing, aim)) < 0.22 && bd < 10.5 && Math.random() < 0.5 + lvl.aggr * 0.5) || urgent) b.act = true;
        } else b.act = true;
      } else {
        let best = null, bd = Infinity;
        for (const it of this.items) {
          if (it.state !== 'ground') continue;
          if (it.kind === 'bomb' && it.fuse >= 0 && it.fuse < 2) continue;
          const taken = enemies.some((o) => Math.hypot(o.x - it.x, o.z - it.z) < Math.hypot(f.x - it.x, f.z - it.z) * 0.6);
          const d = Math.hypot(it.x - f.x, it.z - f.z) + (taken ? 4 : 0) + (it.kind === 'bomb' ? 1.5 : 0);
          if (d < bd) { bd = d; best = it; }
        }
        if (best) {
          gx = best.x; gz = best.z;
          if (Math.hypot(best.x - f.x, best.z - f.z) < 1.25) b.act = true;
        } else {
          // Rien à ramasser : se tenir loin des ennemis, vers le centre.
          gx = f.x * 0.6; gz = f.z * 0.6;
          for (const o of enemies) { const d = Math.hypot(o.x - f.x, o.z - f.z); if (d < 3) { gx += (f.x - o.x); gz += (f.z - o.z); } }
        }
      }
    }
    gx = Math.max(-W + 0.6, Math.min(W - 0.6, gx));
    gz = Math.max(-D + 0.6, Math.min(D - 0.6, gz));
    this.steer(b, f.x, f.z, gx, gz, 0.3);
  }
}
