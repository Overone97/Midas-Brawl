// Podium : le vainqueur joue avec la couronne. Il l'attrape, jongle, la fait
// tourner au bout du bras, la lance, fait un tour sur lui-même et la reçoit sur
// la tête, puis danse avec. À plusieurs vainqueurs, ils se la passent ; une
// coupe est brandie et lancée, mais jamais posée sur la tête.
// Purement visuel : rien ici ne touche aux points ni au hasard partagé.
import * as THREE from 'three';
import { clamp, lerp, nativeRandom } from '../engine/util.js';
import { ease } from './rigpose.js';
import { sfx } from '../audio/audio.js';

const { sin, cos, abs, PI } = Math;
const HOVER = 1.1, FALL = 0.6, START = HOVER + FALL; // la couronne flotte, puis tombe dans la main
const LOOP = 11.4, PASS = 2.5, FLY = 0.85, CUP_LOOP = 7;
// Vols du numéro en solo : [départ, arrivée, hauteur, but].
const SOLO = [[0.75, 1.45, 0.75, 'hand'], [1.85, 2.7, 1.15, 'hand'], [5.2, 6.3, 1.5, 'head'], [10.6, 11.25, 0.7, 'hand']];
const CUP = [[3.0, 3.9, 0.9, 'hand']];
// Longueur de main au-delà du poignet (pinces, gros poings).
const REACH = { jlcrabs: 0.3, gorgo: 0.24, bambou: 0.16, rouage: 0.17 };
const up = new THREE.Vector3(0, 1, 0);
const a0 = new THREE.Vector3(), a1 = new THREE.Vector3(), q0 = new THREE.Quaternion(), e0 = new THREE.Euler();

export class CrownPlay {
  constructor({ crown, winners, cup = false, group, fx }) {
    Object.assign(this, { crown, winners, cup, group, fx });
    this.t = 0;
    this.spin = 0;
    this.home = crown.position.clone();
    this.scale0 = crown.scale.x;
    this.from = this.home.clone();
    this.poses = new Map(winners.map((f) => [f, (p, st) => this.pose(f, p, st)]));
  }

  static can(f) { return !!f.model.rigBones; }

  // Main libre : celle qui ne tient ni marteau, ni bâton, ni trident.
  hand(f) { return ['bambou', 'ombrax'].includes(f.def.id) ? 'L' : 'R'; }

  // Où en est le numéro : porteur, temps dans la boucle, vol en cours.
  state() {
    const c = this.t - START, n = this.winners.length;
    if (c < 0) return { who: 0, c, loop: -1, fly: this.t > HOVER ? [0, 0, this.cup ? 0.5 : 0, 'hand'] : null, k: clamp((this.t - HOVER) / FALL, 0, 1), to: 0 };
    if (n > 1) {
      const i = Math.floor(c / PASS), u = c - i * PASS, s = PASS - FLY;
      return { who: i % n, c: u, loop: i, fly: u >= s ? [s, PASS, 1.1, 'hand'] : null, k: clamp((u - s) / FLY, 0, 1), to: (i + 1) % n };
    }
    const L = this.cup ? CUP_LOOP : LOOP, i = Math.floor(c / L), u = c - i * L;
    const fly = (this.cup ? CUP : SOLO).find((x) => u >= x[0] && u < x[1]) || null;
    return { who: 0, c: u, loop: i, fly, k: fly ? (u - fly[0]) / (fly[1] - fly[0]) : 0, to: 0 };
  }

  onHead(s) { return !this.cup && this.winners.length === 1 && s.loop >= 0 && s.c >= SOLO[2][1] && s.c < SOLO[3][0]; }

  // Pose du vainqueur f (p : voir rigpose.js, st(nom) : gestes du personnage).
  pose(f, p, st) {
    const s = this.state(), sd = this.hand(f), od = sd === 'R' ? 'L' : 'R', m = sd === 'R' ? 1 : -1, i = this.winners.indexOf(f), t = this.t;
    const solo = this.winners.length === 1;
    if (s.loop < 0) { // regarde la couronne descendre et tend la main
      const k = ease(HOVER - 0.55, HOVER + 0.1, t);
      if (k <= 0) { st('win')(p, t); return; }
      st('idle')(p, t);
      if (i !== 0) { p.headTo(-0.25, 0, 0); return; }
      if (this.cup) { const b = ease(HOVER - 0.4, HOVER, t) * (1 - ease(HOVER + 0.1, START, t)); p.chestTo(0.55 * b); p.headTo(0.2 * b); p.leg('L', -0.4 * b, 0.5 * b); p.leg('R', -0.4 * b, 0.5 * b); p.move(-0.05 * b); p.arm(sd, lerp(0.7, 1.5, 1 - b), 1.2, 0.3 + (1 - b)); return; }
      p.headTo(-0.4 * k, 0, 0); p.chestTo(-0.1 * k); p.arm(sd, 2.3 * k, 0.5, 0.5);
      return;
    }
    if (!solo) {
      const s0 = PASS - FLY;
      if (i === s.who && s.c < s0 + 0.35) this.twirl(p, st, sd, m, s.c, ease(s0 - 0.35, s0 - 0.08, s.c), ease(s0 - 0.08, s0 + 0.08, s.c));
      else if (i === s.to && s.fly) { st('idle')(p, t); p.arm(sd, 1.9, 0.5, 0.7); p.headTo(-0.2, 0, 0); p.move(sin(s.k * PI) * 0.06); }
      else st('win')(p, t + i * 0.7);
      return;
    }
    const c = s.c;
    st('idle')(p, t);
    if (this.cup) {
      if (c < 2.7) { // brandit la coupe
        const b = abs(sin(c * 5.5)); p.arm(sd, 2.75 - b * 0.2, 0.3, 0.1 + b * 0.5); p.arm(od, 1.9 + b * 0.4, 0.3, 0.6, 0.6); p.move(b * 0.12); p.headTo(-0.2, 0, m * 0.06); p.chestTo(-0.08, 0, 0); p.leg(od, -0.25 * b, 0.5 * b);
      } else if (c < 4.1) this.toss(p, sd, c, CUP[0]);
      else { const k = ease(4.1, 4.5, c), w = sin(c * 6) * 0.05; p.arm(sd, 1.35, 0.9, 1.3 * k + 0.2); p.headTo(0.05, -m * 0.35 * k, w); p.chestTo(0, -m * 0.12 * k, w); p.arm(od, 1.0, 0.4, 1.5, 0.5 * k); } // l'admire
      return;
    }
    if (c < 2.95) { this.toss(p, sd, c, c < 1.65 ? SOLO[0] : SOLO[1]); return; }
    if (c < 4.8) { this.twirl(p, st, sd, m, c - 2.95, 0, 0); return; }
    if (c < 6.3) { // élan, grand lancer, tour complet pendant que la couronne vole
      const d = ease(4.8, 5.05, c) * (1 - ease(5.08, 5.25, c)), h = ease(5.08, 5.25, c), r = ease(5.3, 6.1, c), a = sin(clamp((c - 5.3) / 0.75, 0, 1) * PI);
      p.arm(sd, lerp(1.5 - d * 0.7, 2.8, h), 0.6, lerp(1.2, 0.1, h)); p.arm(od, 0.5 + a * 0.9, 0.2, 0.3, 0.6);
      p.move(-d * 0.05 + a * 0.18); p.turn(0, -m * r * PI * 2, 0); p.headTo(-0.35 * h * (1 - ease(6, 6.3, c))); p.leg('L', -0.35 * d - 0.3 * a, 0.6 * d + 0.6 * a); p.leg('R', -0.35 * d + 0.15 * a, 0.6 * d + 0.3 * a); p.soft(a, a, a);
      return;
    }
    if (c < 7.2) { // couronné : petit tassement, puis bras grands ouverts
      const d = ease(6.3, 6.38, c) * (1 - ease(6.42, 6.6, c)), o = ease(6.45, 6.75, c);
      p.move(-0.07 * d); p.leg('L', -0.4 * d, 0.7 * d); p.leg('R', -0.4 * d, 0.7 * d); p.headTo(0.15 * d - 0.12 * o); p.arms(0.6 + o * 1.1, 0.35, 0.2, 0.85); p.chestTo(-0.12 * o);
      return;
    }
    if (c < 10.2) { st('win')(p, c - 7.2); return; } // sa danse à lui, couronne sur la tête
    // Salue d'un coup de tête : la couronne saute et retombe dans la main.
    const n = ease(10.2, 10.5, c) * (1 - ease(10.52, 10.7, c)), h = ease(10.55, 10.8, c);
    p.headTo(0.35 * n - 0.25 * h); p.chestTo(0.2 * n - 0.06 * h); p.arm(sd, 0.6 + 1.3 * h, 0.5, 0.7); p.leg('L', -0.2 * n, 0.4 * n); p.leg('R', -0.2 * n, 0.4 * n);
  }

  // Jongle d'une main : la main descend, lance, puis amortit la réception.
  toss(p, sd, c, [a, b]) {
    const d = ease(a - 0.28, a - 0.08, c) * (1 - ease(a - 0.08, a + 0.05, c)), h = ease(a - 0.08, a + 0.05, c) * (1 - ease(a + 0.2, b - 0.1, c)), r = c > b ? sin(clamp((c - b) / 0.3, 0, 1) * PI) : 0;
    const air = ease(a, a + 0.15, c) * (1 - ease(b - 0.15, b, c)), g = d + r * 0.7;
    p.arm(sd, 1.5 - g * 0.45 + h * 0.45, 0.15, 1.15 - h * 0.6 + g * 0.1, 1, 'up');
    p.headTo(0.05 - air * 0.4, sd === 'R' ? 0.18 : -0.18, 0); p.chestTo(g * 0.08); p.move(-g * 0.03 + h * 0.03); p.leg('L', -g * 0.15, g * 0.3); p.leg('R', -g * 0.15, g * 0.3);
  }

  // Bras levé, la couronne tourne autour de la main ; d : élan, h : lâcher.
  twirl(p, st, sd, m, u, d, h) {
    const w = sin(u * 7), od = sd === 'R' ? 'L' : 'R';
    st('idle')(p, this.t);
    p.arm(sd, 2.25 + sin(u * 14) * 0.06 - d * (1 - h) * 0.9, 0.12 + cos(u * 14) * 0.12, 0.25 + d * (1 - h) * 0.6); p.arm(od, 0.95, 0.3, 1.5, 0.6);
    p.move(abs(w) * 0.06); p.turn(0, w * 0.18, -w * 0.05); p.headTo(-0.18, m * 0.1, w * 0.08); p.chestTo(0, 0, w * 0.06);
    p.leg('L', -Math.max(0, w) * 0.35, Math.max(0, w) * 0.5); p.leg('R', -Math.max(0, -w) * 0.35, Math.max(0, -w) * 0.5);
  }

  // Creux de la main libre (repère du podium).
  palm(f, out) {
    const B = f.model.rigBones, sd = this.hand(f), k = f.model.root.scale.x;
    B['hand' + sd].getWorldPosition(out); B['elbow' + sd].getWorldPosition(a1);
    a1.subVectors(out, a1).normalize();
    out.addScaledVector(a1, (REACH[f.def.id] || 0.13) * k);
    return this.group.worldToLocal(out);
  }

  headSpot(f, out) { return this.group.worldToLocal(f.model.head.localToWorld(out.set(f.model.headOff.x, (f.model.headTop ?? 0.36) + 0.04, f.model.headOff.z))); }

  // À appeler après la pose des personnages.
  update(dt) {
    this.t += dt;
    const s = this.state(), cr = this.crown, f = this.winners[s.who], g = this.winners[s.to], lift = this.cup ? -0.42 * cr.scale.x : 0.06;
    this.group.updateMatrixWorld(true);
    const flyKey = s.fly ? s.loop + ':' + s.fly[0] : '';
    if (flyKey !== this.flyKey) { // lâcher ou réception
      const loud = this.t < START + LOOP; // sons au premier passage seulement
      if (flyKey) { this.from.copy(cr.position); this.flip = 0; if (loud) sfx.whoosh(); } else if (this.flyKey && loud) {
        if (this.onHead(s)) sfx.crown(); else sfx.coin(s.loop < 0 ? 0 : 2);
      }
      if (!flyKey && this.flyKey) { const p = this.onHead(s) ? this.headSpot(f, a0) : this.palm(f, a0); this.fx.sparkBurst(p.x, p.y, p.z, this.onHead(s) ? 26 : 8, [1, 0.85, 0.35], this.onHead(s) ? 4.5 : 2.5, 0.6, 0.3, -6); }
      this.flyKey = flyKey;
    }
    if (s.loop < 0 && !s.fly) { // flotte au-dessus du vainqueur
      if (!this.cup) { this.spin += dt; cr.position.y = this.home.y + sin(this.t * 2) * 0.12; cr.rotation.set(0.25, this.spin, 0); }
      return;
    }
    if (this.cup) cr.scale.setScalar(lerp(this.scale0, this.scale0 * 0.72, clamp((this.t - HOVER) / FALL, 0, 1)));
    if (s.fly) {
      const k = s.k, head = s.fly[3] === 'head';
      if (head) this.headSpot(g, a0); else this.palm(g, a0).addScaledVector(up, lift);
      cr.position.lerpVectors(this.from, a0, s.loop < 0 && !this.cup ? k * k : k); cr.position.y += 4 * k * (1 - k) * s.fly[2];
      // Pirouettes en l'air, à plat à l'arrivée.
      const e = ease(0, 1, k);
      e0.set(s.loop < 0 ? 0.25 * (1 - e) : e * PI * 2, this.spin + e * PI * 2, 0);
      cr.quaternion.setFromEuler(e0);
    } else if (this.onHead(s)) {
      this.headSpot(f, cr.position);
      f.model.head.getWorldQuaternion(cr.quaternion); cr.quaternion.premultiply(this.group.getWorldQuaternion(q0).invert());
    } else {
      const solo = this.winners.length === 1, tw = !this.cup && (solo ? ease(2.95, 3.2, s.c) * (1 - ease(4.6, 4.85, s.c)) : ease(0.05, 0.3, s.c) * (1 - ease(PASS - FLY - 0.35, PASS - FLY - 0.1, s.c)));
      this.palm(f, cr.position).addScaledVector(up, lift);
      this.spin += dt * (this.cup ? 1.5 : 1.2 + tw * 15);
      // Tourne autour du bras comme un cerceau : l'anneau penche et orbite.
      const r = 0.16 * tw;
      cr.position.x += cos(this.spin) * r; cr.position.z += sin(this.spin) * r; cr.position.y -= tw * 0.12;
      e0.set(sin(this.spin) * 0.3 * tw, this.cup ? this.spin : -this.spin, -cos(this.spin) * 0.3 * tw);
      cr.quaternion.setFromEuler(e0);
    }
    if (nativeRandom() < 0.25) this.fx.glitter(cr.position.x, cr.position.y, cr.position.z, 1, 0.35);
  }
}
