// Socle commun des mini-jeux : physique des combattants (déplacement, saut,
// poussée, chute), éliminations en statue d'or, fin de manche et classement.
// Chaque mini-jeu hérite de cette classe et ajoute ses règles.
import * as THREE from 'three';
import { input } from '../input/input.js';
import { sfx, cry } from '../audio/audio.js';
import { damp, angleDamp, clamp, rand, nativeRandom } from '../engine/util.js';
import { TEAM_INFO } from '../characters/roster.js';
import { decorCrown } from './decor.js';

// Pièces d'or ramassables qui jaillissent d'une élimination.
export const LOOT_VALUE = 2;
let lootGeo = null, lootMat = null;

export const BASE_SPEED = 6.6;
export const JUMP_V = 9.2;
export const GRAVITY = 28;

export class MiniGame {
  constructor(ctx) {
    this.ctx = ctx;
    this.stage = ctx.stage;
    this.fx = ctx.fx;
    this.fighters = ctx.fighters;
    this.variant = ctx.variant || 0;
    this.meta = this.constructor.meta;
    this.duration = this.meta.duration;
    this.time = 0;
    this.state = 'intro'; // intro -> play -> end
    this.endTimer = 0;
    this.result = null;
    this.focus = null;
    this.group = new THREE.Group();
    this.stage.root.add(this.group);
    this.decisive = null;
    this.events = []; // messages courts pour l'interface (« Orso tombe ! »)
    // Roue du chaos : multiplicateurs de la manche (gravité, adhérence, vitesse, taille).
    this.mods = ctx.mods || {};
    this.gMul = this.mods.gravity || 1;
    this.jMul = this.mods.jump || 1;
    this.gripMul = this.mods.grip || 1;
    this.spdMul = this.mods.speed || 1;
    this.loot = [];
    this.crownHolder = null;
    this.crownThieves = new Set();
    this.crownT = 0;
  }

  // --- À surcharger ---
  build() {}
  spawn() {}
  isGround() { return true; }
  constrain() {}
  updateGame() {}
  onAction() {}
  botThink() {}
  hudInfo() { return null; }
  rankScore(f) { return f.score; }
  speedMul() { return 1; }
  animSpeed(f, sp) { return sp; } // allure des jambes (piste qui défile)
  grip() { return 13; }
  kbDecay() { return 4.2; }
  canJump() { return true; }
  camera() { return { pos: new THREE.Vector3(0, 21, 15), look: new THREE.Vector3(0, 0, 0.6) }; }
  updateVisuals() {}

  setup() {
    this.build();
    for (const f of this.fighters) { this.group.add(f.model.root); f.model.root.scale.setScalar(1); }
    this.spawn();
    const size = this.mods.size || 1;
    for (const f of this.fighters) {
      f.loot = 0; f.rkos = 0; f.relim = 0; f.rsteal = 0;
      if (size !== 1) { f.radius *= size > 1 ? 1.3 : 0.8; f.model.root.scale.setScalar(size); }
    }
    // La couronne descend du ciel sur la tête du meneur pendant le compte à rebours.
    if (this.ctx.crown) this.giveCrown(this.ctx.crown, false, true);
    const c = this.camera();
    // Arrivée de la caméra : légère plongée depuis plus haut.
    this.stage.setView(c.pos.clone().multiplyScalar(1.35).add(new THREE.Vector3(0, 4, 4)), c.look, true);
    this.stage.setView(c.pos, c.look, false, 1.6);
    this.fx.clear();
  }

  start() {
    this.state = 'play';
    const c = this.camera();
    this.stage.setView(c.pos, c.look, false, 3);
  }

  dispose() {
    if (this.crownObj) this.crownObj.removeFromParent();
    if (this.crownAura) { this.crownAura.removeFromParent(); this.crownAura.geometry.dispose(); this.crownAura.material.dispose(); }
    for (const c of this.loot) c.mesh.removeFromParent();
    for (const f of this.fighters) { this.group.remove(f.model.root); f.model.root.scale.setScalar(1); }
  }

  sideOf(f) { return f.team; }

  // Couleur d'un camp : celle du joueur, ou de l'équipe en mode équipes.
  colorOf(f) {
    const tm = this.ctx.teamMode;
    return tm && tm.id !== 'ffa' ? TEAM_INFO[f.team].color : f.color;
  }

  // Ennemis vivants d'un combattant.
  enemiesOf(f) { return this.fighters.filter((o) => o.alive && o.team !== f.team); }

  nearestEnemy(f) {
    let best = null, bd = Infinity;
    for (const o of this.enemiesOf(f)) {
      const d = Math.hypot(o.x - f.x, o.z - f.z);
      // Les bots visent en priorité le porteur de la couronne.
      const w = o === this.crownHolder ? d * 0.55 : d;
      if (w < bd) { bd = w; best = o; }
    }
    return best ? { f: best, d: Math.hypot(best.x - f.x, best.z - f.z) } : null;
  }

  aliveSides() {
    const s = new Set();
    for (const f of this.fighters) if (f.alive) s.add(f.team);
    return s;
  }

  // --- Boucle de simulation ---
  step(dt) {
    if (this.state === 'play') this.time += dt;
    for (const f of this.fighters) this.readInput(f, dt);
    for (const f of this.fighters) this.moveFighter(f, dt);
    this.collideFighters();
    this.updateGame(dt);
    this.updateLoot(dt);
    if (this.crownT > 0) this.crownT -= dt;
    if (this.state === 'play') {
      const sides = this.aliveSides();
      if (sides.size <= 1 || this.time >= this.duration) this.finish(this.time >= this.duration ? 'time' : 'ko');
    } else if (this.state === 'end') {
      this.endTimer += dt;
    }
  }

  readInput(f, dt) {
    const I = f.in;
    if (this.state !== 'play' || !f.alive || f.victory != null) {
      I.mx = 0; I.mz = 0; I.action = I.jump = I.actionPressed = I.jumpPressed = false;
      f.latchA = f.latchJ = false;
      return;
    }
    if (f.isBot) {
      const b = f.brain;
      b.t -= dt;
      I.actionPressed = false; I.jumpPressed = false;
      if (b.t <= 0) {
        b.t = f.bot.react * rand(0.7, 1.3);
        b.act = false; b.jump = false;
        this.botThink(f, b, f.bot);
        // Pièce d'or toute proche : le bot fait parfois un crochet pour la ramasser.
        if (this.loot.length && !b.act && !b.jump && Math.random() < 0.35) {
          const c = this.loot.find((q) => q.t > 0.5 && !q.falling && Math.hypot(q.x - f.x, q.z - f.z) < 2.2);
          if (c) this.steer(b, f.x, f.z, c.x, c.z, 0.1);
        }
        if (this.meta.calmStart && this.time < this.meta.calmStart && Math.random() > 0.06) b.act = false;
        I.actionPressed = !!b.act;
        I.jumpPressed = !!b.jump;
      }
      const sp = f.bot.speed;
      I.mx = damp(I.mx, b.mx * sp, 10, dt);
      I.mz = damp(I.mz, b.mz * sp, 10, dt);
      I.action = !!b.hold;
    } else {
      const s = input.state(f.dev);
      I.mx = s.mx; I.mz = s.mz;
      I.action = s.action; I.jump = s.jump;
      // Appui mémorisé par l'écran de match : compté une seule fois, même si
      // l'image enchaîne plusieurs pas ou n'en contient aucun.
      I.actionPressed = !!f.latchA; I.jumpPressed = !!f.latchJ;
      f.latchA = false; f.latchJ = false;
    }
  }

  moveFighter(f, dt) {
    if (!f.alive) {
      if (f.falling) {
        f.vy -= GRAVITY * this.gMul * dt;
        f.y += f.vy * dt;
        f.x += (f.vx + f.kx) * dt;
        f.z += (f.vz + f.kz) * dt;
      }
      return;
    }
    const I = f.in;
    f.stun = Math.max(0, f.stun - dt);
    f.invul = Math.max(0, f.invul - dt);
    f.dashCd = Math.max(0, f.dashCd - dt);
    f.actCd = Math.max(0, f.actCd - dt);
    if (f.dashT > 0) f.dashT -= dt;

    const ctl = f.stun > 0 || f.falling ? 0 : 1;
    const spd = BASE_SPEED * f.def.speed * this.speedMul(f) * this.spdMul;
    const dvx = I.mx * spd * ctl;
    const dvz = I.mz * spd * ctl;
    const k = f.onGround ? this.grip(f) * this.gripMul : 5;
    f.vx = damp(f.vx, dvx, k, dt);
    f.vz = damp(f.vz, dvz, k, dt);
    const kd = f.onGround ? this.kbDecay(f) * (this.gripMul < 1 ? 0.6 : 1) : 0.8;
    f.kx *= Math.exp(-kd * dt);
    f.kz *= Math.exp(-kd * dt);
    f.x += (f.vx + f.kx) * dt;
    f.z += (f.vz + f.kz) * dt;

    if (ctl) {
      const face = f.isBot && f.brain.face != null ? f.brain.face : null;
      if (face != null) f.facing = angleDamp(f.facing, face, 14, dt);
      else if (Math.hypot(I.mx, I.mz) > 0.2) f.facing = angleDamp(f.facing, Math.atan2(I.mx, I.mz), 16, dt);
      if (I.jumpPressed && f.onGround && !f.falling && this.canJump(f)) this.doJump(f);
      if (I.actionPressed) this.onAction(f);
    }

    f.vy -= GRAVITY * this.gMul * dt;
    f.y += f.vy * dt;
    const ground = !f.falling && (this.state === 'end' || this.isGround(f.x, f.z, f));
    if (f.y <= 0) {
      if (ground && f.y > -0.35) {
        if (!f.onGround && f.vy < -4) { f.model.land(Math.min(1.2, -f.vy / 10)); sfx.land(); this.fx.dust(f.x, f.z, 5); }
        f.y = 0; f.vy = 0; f.onGround = true;
      } else {
        f.onGround = false;
        if (f.y < -0.35 && !f.falling) this.startFall(f);
      }
    } else f.onGround = false;
    if (!f.falling) this.constrain(f);
  }

  doJump(f) {
    f.vy = JUMP_V * this.jMul;
    f.onGround = false;
    f.model.squashV += 5;
    sfx.jump();
  }

  startFall(f) {
    f.falling = true;
    f.stun = 0;
    sfx.fall();
    if (f.carry) this.dropCarry?.(f);
  }

  collideFighters() {
    const fs = this.fighters;
    for (let i = 0; i < fs.length; i++) {
      const a = fs[i];
      if (!a.alive && !a.statue) continue;
      if (a.falling) continue;
      for (let j = i + 1; j < fs.length; j++) {
        const b = fs[j];
        if ((!b.alive && !b.statue) || b.falling) continue;
        if (!a.alive && !b.alive) continue;
        if (Math.abs(a.y - b.y) > 0.9) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        const min = a.radius + b.radius;
        if (d >= min || d < 1e-5) continue;
        const nx = dx / d;
        const nz = dz / d;
        const over = min - d;
        const ma = a.alive ? a.mass : 1e6;
        const mb = b.alive ? b.mass : 1e6;
        const wa = mb / (ma + mb);
        const wb = ma / (ma + mb);
        a.x -= nx * over * wa; a.z -= nz * over * wa;
        b.x += nx * over * wb; b.z += nz * over * wb;
        this.onBump(a, b, nx, nz);
      }
    }
  }

  // Poussée générique : un combattant en charge projette l'autre.
  onBump(a, b, nx, nz) {
    const ad = a.dashT > 0 && a.alive;
    const bd = b.dashT > 0 && b.alive;
    if (!ad && !bd) return;
    const friendly = a.team === b.team;
    if (ad && bd) {
      this.knock(a, -nx, -nz, 7 * b.mass / a.mass, 0.25, b, friendly);
      this.knock(b, nx, nz, 7 * a.mass / b.mass, 0.25, a, friendly);
      a.dashT = 0; b.dashT = 0;
    } else if (ad) {
      this.knock(b, nx, nz, this.pushPower * a.mass / b.mass, 0.38, a, friendly);
      a.dashT = 0;
      a.kx *= 0.2; a.kz *= 0.2;
    } else {
      this.knock(a, -nx, -nz, this.pushPower * b.mass / a.mass, 0.38, b, friendly);
      b.dashT = 0;
      b.kx *= 0.2; b.kz *= 0.2;
    }
  }

  get pushPower() { return 12.5; }

  knock(f, nx, nz, power, stun, by = null, friendly = false) {
    if (!f.alive) return;
    if (friendly) power *= 0.35;
    f.kx = nx * power;
    f.kz = nz * power;
    f.vx *= 0.2; f.vz *= 0.2;
    f.stun = Math.max(f.stun, friendly ? 0.05 : stun);
    f.lastHitBy = by;
    f.lastHitT = this.time;
    f.model.hitFlash();
    const big = power > 9;
    sfx.hit(big ? 1 : 0.7);
    this.fx.sparkBurst(f.x - nx * 0.4, f.y + 0.9, f.z - nz * 0.4, big ? 26 : 14, [1, 0.85, 0.4], 7, 0.45, 0.45);
    this.fx.ring(f.x - nx * 0.4, f.y + 0.3, f.z - nz * 0.4, 0xfff0b0, 1.6, 0.3);
    this.stage.addShake(big ? 0.55 : 0.3);
    if (big) this.fx.freeze(0.05);
    if (f.dev) input.rumble(f.dev, 0.6, 150);
    if (by && by.dev) input.rumble(by.dev, 0.3, 80);
    if (f === this.crownHolder && by && !friendly && by.team !== f.team && by.alive) this.stealCrown(f, by);
  }

  // Coup en cône devant soi : utilisé par les jeux de poussée.
  shove(f, range = 1.9, halfAngle = 1.0, power = 13.5) {
    const fx = Math.sin(f.facing), fz = Math.cos(f.facing);
    f.kx += fx * 6; f.kz += fz * 6;
    f.model.swing();
    sfx.whoosh();
    this.fx.ring(f.x + fx * 0.8, 0.15, f.z + fz * 0.8, 0xfff0b0, 1.1, 0.22);
    let hit = false;
    for (const o of this.fighters) {
      if (o === f || !o.alive || o.falling || Math.abs(o.y - f.y) > 0.9) continue;
      const dx = o.x - f.x, dz = o.z - f.z;
      const d = Math.hypot(dx, dz);
      if (d > range + o.radius * 0.5 || d < 1e-4) continue;
      const cos = (dx * fx + dz * fz) / d;
      if (cos < Math.cos(halfAngle) && d > 0.9) continue;
      const nx = dx / d * 0.6 + fx * 0.4, nz = dz / d * 0.6 + fz * 0.4;
      const l = Math.hypot(nx, nz);
      this.knock(o, nx / l, nz / l, power * Math.sqrt(f.mass / o.mass), 0.42, f, o.team === f.team);
      hit = true;
    }
    if (hit) { f.kx *= 0.3; f.kz *= 0.3; }
    return hit;
  }

  dash(f, power = 15, dur = 0.2, cd = 0.75) {
    if (f.dashCd > 0 || f.stun > 0) return false;
    const fx = Math.sin(f.facing);
    const fz = Math.cos(f.facing);
    f.kx = fx * power;
    f.kz = fz * power;
    f.dashT = dur;
    f.dashCd = cd;
    sfx.dash();
    this.fx.dust(f.x, f.z, 6);
    return true;
  }

  eliminate(f, how = 'ko') {
    if (!f.alive || this.state !== 'play') return;
    f.alive = false;
    f.elimTime = this.time;
    f.dashT = 0;
    f.model.setGold(1);
    if (f.carry) this.dropCarry?.(f);
    sfx.goldify();
    sfx.clang();
    this.fx.sparkBurst(f.x, f.y + 0.9, f.z, 40, [1, 0.82, 0.3], 6, 1, 0.5);
    this.fx.glitter(f.x, f.y + 0.5, f.z, 12, 0.6);
    if (how !== 'fall') {
      // Arrêt sur image, onde dorée et gerbe de pièces.
      this.fx.coinBurst(f.x, f.y + 1, f.z, 22, 7, 0);
      this.fx.ring(f.x, 0.2, f.z, 0xffd060, 3.2, 0.5);
    }
    this.fx.freeze(0.1);
    this.stage.addShake(0.7);
    this.spawnLoot(f);
    f.relim = 1;
    if (f.lastHitBy && f.lastHitBy.team !== f.team && this.time - f.lastHitT < 3) f.lastHitBy.rkos = (f.lastHitBy.rkos || 0) + 1;
    this.events.push({ type: 'elim', f, how });
    if (f.dev) input.rumble(f.dev, 1, 300);
    if (f === this.crownHolder) {
      const by = f.lastHitBy;
      if (by && by.alive && by.team !== f.team && this.time - f.lastHitT < 3) this.stealCrown(f, by, true);
      else this.dropCrown();
    }
    const sides = this.aliveSides();
    if (sides.size <= 1 && this.state === 'play') {
      // Élimination décisive : ralenti et caméra sur la statue.
      this.fx.slowmo(1.5, 0.2);
      this.stage.punch(0.1);
      this.focus = new THREE.Vector3(f.x, Math.max(-4, f.y), f.z);
      this.decisive = f;
    }
  }

  finish(reason) {
    if (this.state !== 'play') return;
    this.state = 'end';
    this.endReason = reason;
    this.endTimer = 0;
    if (reason === 'time') sfx.whistle();
    this.result = this.computeResult();
    // Les vainqueurs célèbrent.
    const top = this.result.sides[0];
    if (top && top.place === 1) {
      for (const f of top.fighters) if (f.alive || f.statue === false) {
        if (f.alive) { f.victory = 0; f.stun = 0; f.dashT = 0; }
      }
      const first = top.fighters.find((f) => f.alive) || top.fighters[0];
      setTimeout(() => cry(first.def.cry), reason === 'ko' ? 900 : 300);
      const w = top.fighters.filter((f) => f.alive);
      if (w.length) {
        const cx = w.reduce((s, f) => s + f.x, 0) / w.length;
        const cz = w.reduce((s, f) => s + f.z, 0) / w.length;
        this.winFocus = new THREE.Vector3(cx, 0.8, cz);
      }
    }
  }

  // Classement par camp : score le plus haut, puis survie la plus longue.
  computeResult() {
    const key = (f) => (f.alive ? 1e7 : 0) + this.rankScore(f) * 1e3 + Math.min(f.elimTime, 1e3);
    const sides = new Map();
    for (const f of this.fighters) {
      if (!sides.has(f.team)) sides.set(f.team, { team: f.team, fighters: [], key: -Infinity });
      const s = sides.get(f.team);
      s.fighters.push(f);
      s.key = Math.max(s.key, key(f));
    }
    const list = [...sides.values()].sort((a, b) => b.key - a.key);
    let place = 1;
    list.forEach((s, i) => {
      if (i > 0 && Math.abs(s.key - list[i - 1].key) > 1e-6) place = i + 1;
      s.place = place;
    });
    return { sides: list, reason: this.endReason };
  }

  // Mise à jour graphique (appelée à chaque image, avec dt réel ralenti).
  render(dt) {
    for (const f of this.fighters) {
      const m = f.model;
      m.root.position.set(f.x, f.y, f.z);
      m.root.rotation.y = f.facing;
      if (f.victory != null) f.victory += dt;
      const sp = Math.hypot(f.vx + f.kx * 0.3, f.vz + f.kz * 0.3) / BASE_SPEED;
      m.update(dt, {
        speed: f.alive ? clamp(this.animSpeed(f, sp), 0, 1.2) : 0,
        air: !f.onGround,
        stun: f.alive && f.stun > 0.12,
        dash: f.dashT > 0,
        carry: !!f.carry,
        victory: f.victory,
        emote: f._emoteAt && performance.now() - f._emoteAt < 2000 ? (performance.now() - f._emoteAt) / 1000 : null,
        statue: !f.alive,
      });
      // Clignotement d'invulnérabilité
      m.root.visible = !(f.alive && f.invul > 0 && Math.floor(f.invul * 18) % 2 === 0);
      if (f.alive && this.state === 'play' && Math.random() < 0.04) this.fx.glitter(f.x, 0.2, f.z, 1, 0.4);
    }
    this.vt = (this.vt || 0) + dt;
    this.renderLoot(dt);
    this.renderCrown(dt);
    this.updateVisuals(dt);
    const c = this.camera();
    if (this.state === 'end' && this.endTimer > (this.endReason === 'ko' ? 1.0 : 0.2) && this.winFocus) {
      const look = this.winFocus;
      this.stage.setView(new THREE.Vector3(look.x * 0.6, 8.5, look.z + 9.5), look, false, 2.2);
    } else if (this.focus && this.state === 'end') {
      const p = this.focus;
      this.stage.setView(new THREE.Vector3(p.x * 0.7, p.y + 10, p.z + 10), p, false, 3);
    } else if (this.state === 'play') {
      this.stage.setView(c.pos, c.look, false, 3);
    }
  }

  // ---------- Couronne de Midas ----------
  // Le meneur du combat la porte ; un rival qui le frappe la lui vole.
  giveCrown(f, instant = false, fromSky = false) {
    if (!this.crownObj) {
      const inner = decorCrown(1);
      // Taille fixe d'environ 0,5 unité de large, quelle que soit la déco.
      const size = new THREE.Box3().setFromObject(inner).getSize(new THREE.Vector3());
      inner.scale.setScalar(0.72 / Math.max(size.x, size.z));
      inner.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      this.crownObj = new THREE.Group();
      this.crownObj.add(inner);
    }
    this.crownHolder = f;
    const c = this.crownObj;
    if (instant) { this.attachCrown(f); return; }
    this.group.attach(c);
    if (fromSky) c.position.set(f.x, 11, f.z);
    this.crownFly = { from: c.position.clone(), t: 0, to: f, dur: fromSky ? 1.5 : 0.55, sky: fromSky };
    if (fromSky) sfx.crownFall();
  }

  attachCrown(f) {
    const c = this.crownObj;
    f.model.head.add(c);
    c.position.set(f.model.headOff.x, (f.model.headTop ?? 0.36) + 0.02, f.model.headOff.z);
    c.rotation.set(0, 0, 0);
    c.scale.setScalar(1 / Math.max(0.01, f.model.head.getWorldScale(this._ws || (this._ws = new THREE.Vector3())).x / f.model.root.scale.x));
    if (this.crownFly && this.crownFly.sky) {
      this.fx.ring(f.x, 0.15, f.z, 0xffd060, 2.6, 0.6);
      this.fx.sparkBurst(f.x, 2.2 * f.model.root.scale.y, f.z, 24, [1, 0.85, 0.35], 5, 0.8, 0.4, -6);
      sfx.crown();
    }
    this.crownFly = null;
  }

  stealCrown(from, by, elim = false) {
    if (this.state !== 'play' || this.crownT > 0 || from.team === by.team) return;
    this.crownT = 3;
    this.crownThieves.add(by.team);
    by.rsteal = (by.rsteal || 0) + 1;
    this.giveCrown(by);
    this.events.push({ type: 'crown', f: by, from, elim });
    sfx.crownSteal();
    // Moment fort : arrêt sur image, secousse, onde dorée et gerbe d'étincelles.
    this.fx.freeze(0.09);
    this.stage.addShake(0.35);
    this.stage.punch?.(0.05);
    this.fx.glitter(from.x, 2, from.z, 16, 0.6);
    this.fx.ring(by.x, 0.2, by.z, 0xffd060, 3.4, 0.55);
    this.fx.sparkBurst(by.x, 2, by.z, 30, [1, 0.82, 0.3], 7, 0.8, 0.45, -8);
  }

  dropCrown() {
    if (!this.crownObj || !this.crownHolder) return;
    this.crownHolder = null;
    this.group.attach(this.crownObj);
    this.crownFly = { from: this.crownObj.position.clone(), t: 0, to: null };
  }

  renderCrown(dt) {
    const hd = this.crownHolder;
    // Halo doré au sol sous le porteur : on voit tout de suite qui viser.
    if (hd && this.crownObj) {
      if (!this.crownAura) {
        const m = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.86, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.7, depthWrite: false }));
        m.renderOrder = 2;
        this.crownAura = m;
        this.group.add(m);
      }
      const a = this.crownAura;
      a.visible = hd.alive && !this.crownFly && hd.y > -0.5;
      this.auraT = (this.auraT || 0) + dt;
      const sc = (1 + Math.sin(this.auraT * 5) * 0.08) * hd.model.root.scale.x;
      a.scale.setScalar(sc);
      a.material.opacity = 0.5 + Math.sin(this.auraT * 5) * 0.2;
      a.position.set(hd.x, (hd.alive && hd.y < 0 ? hd.y : 0) + 0.06, hd.z);
    } else if (this.crownAura) this.crownAura.visible = false;
    // Le porteur brille et sème des paillettes.
    if (hd && hd.alive && !this.crownFly && nativeRandom() < 0.35) this.fx.glitter(hd.x, hd.y + 1.9 * hd.model.root.scale.y, hd.z, 1, 0.35);
    const fl = this.crownFly;
    if (!fl || !this.crownObj) return;
    const c = this.crownObj;
    fl.t += dt;
    if (fl.to) {
      const k = Math.min(1, fl.t / (fl.dur || 0.55));
      const m = fl.to.model;
      const p = m.root.position;
      const ty = p.y + (m.head.position.y + (m.headBase || 0) + (m.headTop ?? 0.36) + 0.4) * m.root.scale.y;
      if (fl.sky) {
        // Descente lente qui ralentit, en tournant sur elle-même, avec des paillettes.
        const e = 1 - Math.pow(1 - k, 3);
        c.position.set(p.x, lerpN(fl.from.y, ty, e), p.z);
        c.rotation.y += dt * 5;
        if (nativeRandom() < 0.5) this.fx.glitter(c.position.x, c.position.y, c.position.z, 1, 0.3);
      } else {
        c.position.set(lerpN(fl.from.x, p.x, k), lerpN(fl.from.y, ty, k) + Math.sin(k * Math.PI) * 2.2, lerpN(fl.from.z, p.z, k));
        c.rotation.y += dt * 14;
      }
      if (k >= 1) this.attachCrown(fl.to);
    } else {
      // Couronne perdue : elle tombe en tournoyant et disparaît.
      c.position.y = fl.from.y + 1.5 * fl.t - 9 * fl.t * fl.t;
      c.rotation.z += dt * 6;
      if (fl.t > 1.2) { c.removeFromParent(); this.crownFly = null; }
    }
  }

  // ---------- Pièces ramassables ----------
  spawnLoot(f) {
    if (this.speedMul(f) === 0) return;
    // Point de départ sur le sol, même si le joueur est tombé dans le vide.
    let ox = f.x, oz = f.z;
    for (let i = 0; i < 24 && !this.isGround(ox, oz); i++) { ox *= 0.88; oz *= 0.88; }
    if (!this.isGround(ox, oz)) return;
    if (!lootGeo) {
      lootGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.06, 18).rotateX(Math.PI / 2);
      lootMat = new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.22, emissive: 0x6a4000, emissiveIntensity: 0.6 });
    }
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * Math.PI * 2, r = 0.7 + Math.random() * 1.3;
      let tx = ox + Math.cos(a) * r, tz = oz + Math.sin(a) * r;
      if (!this.isGround(tx, tz)) { tx = ox; tz = oz; }
      const mesh = new THREE.Mesh(lootGeo, lootMat);
      mesh.castShadow = true;
      mesh.position.set(f.x, Math.max(0, f.y) + 1, f.z);
      this.group.add(mesh);
      this.loot.push({ sx: f.x, sy: Math.max(0, f.y) + 1, sz: f.z, x: tx, z: tz, t: 0, y: 0, vy: 0, mesh, spin: Math.random() * 6 });
    }
  }

  updateLoot(dt) {
    for (let i = this.loot.length - 1; i >= 0; i--) {
      const c = this.loot[i];
      c.t += dt;
      if (c.t > 0.5 && !c.falling && !this.isGround(c.x, c.z)) c.falling = true;
      if (c.falling) { c.vy -= GRAVITY * dt; c.y += c.vy * dt; }
      let got = null;
      if (c.t > 0.5 && !c.falling && this.state !== 'intro') {
        for (const f of this.fighters) {
          if (!f.alive || f.falling || Math.abs(f.y) > 1.2) continue;
          if (Math.hypot(f.x - c.x, f.z - c.z) < f.radius + 0.35) { got = f; break; }
        }
      }
      if (got) {
        got.loot = (got.loot || 0) + 1;
        sfx.coin(got.loot);
        this.fx.glitter(c.x, 0.4, c.z, 5, 0.3);
      }
      if (got || c.t > 8 || c.y < -12) { c.mesh.removeFromParent(); this.loot.splice(i, 1); }
    }
  }

  renderLoot() {
    for (const c of this.loot) {
      const k = Math.min(1, c.t / 0.5);
      const m = c.mesh;
      if (k < 1) m.position.set(lerpN(c.sx, c.x, k), lerpN(c.sy, 0.3, k) + Math.sin(k * Math.PI) * 1.8, lerpN(c.sz, c.z, k));
      else m.position.set(c.x, 0.3 + c.y + Math.sin(c.t * 4 + c.spin) * 0.08, c.z);
      m.rotation.y = c.t * 4 + c.spin;
      m.visible = c.t < 6.5 || Math.floor(c.t * 8) % 2 === 0;
    }
  }

  // Petit utilitaire pour les bots : se diriger vers un point.
  steer(b, fx, fz, tx, tz, slowR = 0.4) {
    const dx = tx - fx;
    const dz = tz - fz;
    const d = Math.hypot(dx, dz);
    if (d < slowR) { b.mx = 0; b.mz = 0; return d; }
    const k = Math.min(1, d / 1.2);
    b.mx = (dx / d) * k;
    b.mz = (dz / d) * k;
    return d;
  }
}

const lerpN = (a, b, k) => a + (b - a) * k;
