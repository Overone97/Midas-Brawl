// Mini-jeu « Gonfle le Dragon » (famille Réflexes) : tape pour gonfler ton
// dragon. Le plus gros au coup de sifflet gagne, mais trop gonflé il éclate et
// il faut recommencer avec un petit.
// Ce n'est pas une course au spam : au-delà de 5 appuis par seconde, taper
// plus vite ne gonfle pas plus. Tout se joue sur le moment où l'on s'arrête.
import * as THREE from 'three';
import { floorMaterial, stoneMaterial } from '../engine/materials.js';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { SHARED_GOLD } from './decor.js';
import { sfx } from '../audio/audio.js';
import { rand, clamp, damp, vrand } from '../engine/util.js';

const FULL_TAP = 0.2; // écart entre deux appuis pour un souffle complet
const LIMIT = [36, 46]; // souffles avant l'éclatement, tiré à chaque manche
const BURST_WAIT = 1.5;
// leak : air perdu par seconde quand le dragon est plein ; sign : part de la
// limite à partir de laquelle il rougit et tremble (blur : imprécision du signe).
const RULES = [
  { leak: 1.6, sign: 0.7, blur: 0.05 },
  { leak: 2.6, sign: 0.82, blur: 0.06 },
];
const PX = [-6.3, -2.1, 2.1, 6.3], HOME_Z = 3, DRAGON_Z = -0.6;
// Bots : remplissage visé, imprécision, appuis par seconde.
const AIM = [0.8, 0.86, 0.9], NOISE = [0.13, 0.08, 0.05], RATE = [3.8, 4.6, 5.2];
const RED = new THREE.Color('#ff2a1a');

function makeDragon(color) {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color, roughness: 0.42 });
  const belly = new THREE.MeshStandardMaterial({ color: 0xffe9b8, roughness: 0.55 });
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });
  const black = new THREE.MeshBasicMaterial({ color: 0x1a0d24 });
  const mk = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); if (mat === SHARED_GOLD) m.userData.sharedMat = true; m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  // Le ballon : ventre, dos, pattes
  const body = new THREE.Group();
  g.add(body);
  mk(new THREE.SphereGeometry(1, 36, 26), skin, 0, 1, 0, body);
  mk(new THREE.SphereGeometry(0.86, 30, 22), belly, 0, 0.94, 0.2, body);
  // Accessoires posés à la surface du ballon : ils gardent leur taille.
  const bits = [];
  const bit = (x, y, z, fill) => { const b = new THREE.Group(); g.add(b); bits.push({ b, x, y, z }); fill(b); return b; };
  const head = bit(0, 1.0, 0.25, (b) => {
    mk(new THREE.SphereGeometry(0.62, 28, 20), skin, 0, 0.35, 0, b);
    const snout = mk(new THREE.SphereGeometry(0.42, 24, 18), skin, 0, 0.18, 0.46, b); snout.scale.set(1.1, 0.72, 0.9);
    for (const s of [-1, 1]) {
      mk(new THREE.SphereGeometry(0.06, 10, 8), black, s * 0.16, 0.28, 0.82, b);
      const horn = mk(new THREE.ConeGeometry(0.13, 0.5, 14), SHARED_GOLD, s * 0.34, 0.98, -0.1, b); horn.rotation.z = -s * 0.35;
    }
  });
  const eyes = [-1, 1].map((s) => { const e = new THREE.Group(); e.position.set(s * 0.27, 0.62, 0.42); mk(new THREE.SphereGeometry(0.19, 16, 14), white, 0, 0, 0, e); mk(new THREE.SphereGeometry(0.095, 12, 10), black, 0, 0, 0.13, e); head.add(e); return e; });
  const wings = [-1, 1].map((s) => bit(s * 0.92, 0.35, -0.3, (b) => { const w = mk(new THREE.ConeGeometry(0.42, 0.9, 4), belly, s * 0.32, 0.2, 0, b); w.scale.z = 0.18; w.rotation.z = -s * 1.1; }));
  for (const s of [-1, 1]) bit(s * 0.5, -0.86, 0.45, (b) => { const p = mk(new THREE.SphereGeometry(0.27, 16, 12), skin, 0, 0, 0.05, b); p.scale.set(1, 0.7, 1.25); });
  for (let i = 0; i < 3; i++) bit(0, 0.75 - i * 0.55, -0.72 - i * 0.12, (b) => { const c = mk(new THREE.ConeGeometry(0.16, 0.38, 10), SHARED_GOLD, 0, 0.05, -0.05, b); c.rotation.x = -0.9; });
  return { g, body, bits, eyes, wings, skin, base: new THREE.Color(color) };
}

export class Dragon extends MiniGame {
  static meta = {
    id: 'dragon', name: 'Gonfle le Dragon', family: 'reflexes', world: 'volcan', duration: 15,
    rule: 'Tape pour gonfler ton dragon. Le plus gros à la fin gagne, mais trop gonflé, il éclate !',
    controls: { action: 'Souffler', jump: '—' },
    tips: ['Il rougit et tremble ? Il va bientôt éclater', 'Il se dégonfle tout seul : garde-le bien rond jusqu\'au bout'],
  };

  build() {
    this.R = RULES[this.variant ? 1 : 0];
    this.limit = rand(LIMIT[0], LIMIT[1]); // la même pour tous : personne n'est lésé
    this.signAt = this.R.sign + rand(-this.R.blur, this.R.blur);
    this.bd = buildBackdrop(this.stage, 'volcan');
    const side = stoneMaterial('#7a4a3a', 6, 0.5);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(18, 1, 8.4), [side, side, floorMaterial({ a: '#f0d6b8', b: '#e4c4a0', line: '#d9a24a', tiles: 4, rx: 4.4, ry: 2 }), side, side, side]);
    floor.position.set(0, -0.5, 0.6);
    floor.receiveShadow = true;
    this.group.add(floor);
    const tubeMat = new THREE.MeshStandardMaterial({ color: 0x4a2a6a, roughness: 0.6 });
    this.rigs = this.fighters.map((f, i) => {
      const d = makeDragon(this.colorOf(f));
      d.g.position.set(PX[i], 0, DRAGON_Z);
      this.group.add(d.g);
      // Soufflet doré, relié au dragon par un tuyau
      const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.6, 24), SHARED_GOLD);
      pump.userData.sharedMat = true;
      pump.castShadow = true;
      pump.position.set(PX[i], 0.3, HOME_Z - 1.05);
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2, 12).rotateX(Math.PI / 2), tubeMat);
      tube.position.set(PX[i], 0.12, HOME_Z - 2);
      this.group.add(pump, tube);
      return { ...d, pump, squash: 0, r: 0.6, pop: 1, puff: 0 };
    });
  }

  spawn() {
    this.fighters.forEach((f, i) => {
      f.reset(PX[i], HOME_Z, Math.PI);
      f.air = 0; f.best = 0; f.tapT = -1; f.burstT = 0; f.bursts = 0; f.warnT = 0;
      f.aim = null; f.nextT = 0; f.score = 0;
    });
  }

  camera() { return { pos: new THREE.Vector3(0, 9.4, 15.6), look: new THREE.Vector3(0, 1.25, 0) }; }
  speedMul() { return 0; }
  canJump() { return false; }
  aliveSides() { return new Set(this.fighters.map((f) => f.team)); }
  size(f) { return Math.round(40 + f.air * 5); }

  onAction(f) {
    if (this.state !== 'play' || f.burstT > 0) return;
    const gap = this.time - f.tapT;
    f.tapT = this.time;
    f.air += clamp(gap / FULL_TAP, 0, 1);
    const rig = this.rigs[f.slot];
    rig.squash = 1; rig.puff = 1;
    f.model.squashV -= 2.5;
    sfx.pump(f.air / this.limit);
    if (f.air >= this.limit) this.burst(f);
  }

  burst(f) {
    f.air = 0; f.burstT = BURST_WAIT; f.bursts++; f.aim = null;
    const rig = this.rigs[f.slot], x = PX[f.slot];
    sfx.explode();
    this.fx.coinBurst(x, 2, DRAGON_Z, 30, 8, 0);
    this.fx.sparkBurst(x, 2, DRAGON_Z, 40, [1, 0.6, 0.3], 9, 0.7, 0.55);
    this.fx.ring(x, 0.3, DRAGON_Z, 0xff8a3a, 4, 0.5);
    this.stage.addShake(0.6);
    rig.pop = 0;
    this.events.push({ type: 'msg', text: 'BOUM ! Le dragon de ' + f.def.name + ' éclate', color: f.color });
  }

  updateGame(dt) {
    for (const f of this.fighters) { f.x = PX[f.slot]; f.z = HOME_Z; f.facing = this.state === 'end' && f.victory != null ? 0 : Math.PI; }
    if (this.state !== 'play') return;
    for (const f of this.fighters) {
      if (f.burstT > 0) { f.burstT -= dt; continue; }
      const p = f.air / this.limit;
      f.air = Math.max(0, f.air - this.R.leak * p * p * dt);
      if (f.isBot) this.botBlow(f);
      // Petit tic d'alerte pour les joueurs humains, de plus en plus rapide.
      const d = this.danger(f);
      if (!f.isBot && d > 0.15 && (f.warnT -= dt) <= 0) { f.warnT = 0.5 - 0.36 * d; sfx.warn(); }
    }
  }

  // 0 : tout va bien ; 1 : il éclate au prochain souffle.
  danger(f) { return clamp((f.air / this.limit - this.signAt) / (1 - this.signAt), 0, 1); }

  botBlow(f) {
    const lv = f.botLevel;
    if (f.aim == null) f.aim = AIM[lv] + rand(-1, 1) * NOISE[lv] + rand(-1, 1) * NOISE[lv] * 0.6;
    if (this.time < f.nextT) return;
    const p = f.air / this.limit;
    // Dernières secondes : un bot dépassé par un rival tente sa chance.
    const behind = this.time > 11.5 && this.fighters.some((o) => o.team !== f.team && o.air > f.air + 1);
    const goal = f.aim + (behind ? 0.05 : 0);
    if (p < goal) { this.onAction(f); f.nextT = this.time + rand(0.8, 1.2) / RATE[lv] * (p > goal - 0.08 ? 2 : 1); }
    else f.nextT = this.time + 0.12;
  }

  updateVisuals(dt) {
    this.bd.update(this.vt);
    for (const f of this.fighters) {
      const rig = this.rigs[f.slot], d = this.danger(f), hidden = f.burstT > 0.25;
      rig.g.visible = !hidden;
      rig.pop = damp(rig.pop, hidden ? 0 : 1, 9, dt);
      rig.squash = Math.max(0, rig.squash - dt * 7);
      rig.puff = Math.max(0, rig.puff - dt * 5);
      rig.r = damp(rig.r, 0.6 + (f.air / LIMIT[1]) * 1.25, 14, dt);
      const r = Math.max(0.05, rig.r * (1 + rig.puff * 0.05) * rig.pop);
      const sh = d * 0.09;
      rig.g.position.set(PX[f.slot] + vrand(-sh, sh), 0, DRAGON_Z + vrand(-sh, sh));
      rig.body.scale.setScalar(r);
      rig.bits.forEach((q) => { q.b.position.set(q.x * r, (1 + q.y) * r, q.z * r); q.b.scale.setScalar(rig.pop * (0.72 + r * 0.22)); });
      rig.eyes.forEach((e) => e.scale.setScalar(1 + d * 0.55));
      rig.wings.forEach((w, i) => { w.rotation.z = Math.sin(this.vt * (4 + d * 22)) * 0.3 * (i ? 1 : -1); });
      rig.skin.color.copy(rig.base).lerp(RED, d * 0.85);
      rig.skin.emissive.setRGB(d * 0.35, 0, 0);
      rig.pump.scale.y = 1 - rig.squash * 0.45;
      rig.pump.position.y = 0.3 * rig.pump.scale.y;
    }
  }

  rankScore(f) { return f.air; }
  hudInfo(f) { return { kind: 'coins', value: f.burstT > 0 ? 'BOUM !' : this.size(f) + ' cm' }; }
  botThink(f, b) { b.mx = 0; b.mz = 0; }
}
