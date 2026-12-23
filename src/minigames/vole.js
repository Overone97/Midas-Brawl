// Mini-jeu « L'Objet Volé » (famille Réflexes) : des trésors sont exposés, tout
// s'éteint et l'un d'eux disparaît. Cours sur l'image du trésor volé !
// Aucune des quatre images n'est encore sur l'étagère : on ne peut pas trouver
// par élimination, il faut vraiment avoir retenu.
import * as THREE from 'three';
import { floorMaterial, stoneMaterial } from '../engine/materials.js';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { makePillar, SHARED_GOLD } from './decor.js';
import { makeTreasure, SHAPES, COLORS } from './tresors.js';
import { sfx, cry } from '../audio/audio.js';
import { rand, shuffle, clamp, TAU } from '../engine/util.js';

// Un tour par ligne. n : trésors exposés ; look : temps pour les retenir ;
// twins : images pièges (un trésor déjà vu, mais d'une autre couleur) ;
// mix : l'étagère est réarrangée dans le noir ; time : temps pour choisir.
const EASY = [
  { n: 4, look: 4.0, twins: 0, mix: false, time: 5.5 },
  { n: 5, look: 4.4, twins: 0, mix: false, time: 5.0 },
  { n: 6, look: 4.8, twins: 1, mix: true, time: 4.8 },
  { n: 7, look: 5.2, twins: 1, mix: true, time: 4.6 },
  { n: 8, look: 5.6, twins: 2, mix: true, time: 4.4 },
];
const HARD = [
  { n: 5, look: 3.6, twins: 1, mix: true, time: 4.6 },
  { n: 6, look: 3.9, twins: 1, mix: true, time: 4.4 },
  { n: 7, look: 4.2, twins: 2, mix: true, time: 4.2 },
  { n: 8, look: 4.5, twins: 2, mix: true, time: 4.0 },
  { n: 9, look: 4.8, twins: 3, mix: true, time: 4.0 },
];
const DARK = 1.1, REVEAL = 2.6;
const PADS = [-5.7, -1.9, 1.9, 5.7], PAD_Z = 0.9, PAD_R = 1.65;
const W = 8, ZMIN = -2.6, ZMAX = 2.5, SHELF_Z = -4.6;
// Nombre de trésors que chaque niveau de bot retient en moyenne.
const SPAN = [3, 4.6, 6.6];

export class Vole extends MiniGame {
  static meta = {
    id: 'vole', name: 'L\'Objet Volé', family: 'reflexes', world: 'cour', duration: 999,
    rule: 'Retiens les trésors. Tout s\'éteint et l\'un d\'eux est volé : cours te placer sur son image !',
    controls: { action: 'Bousculer', jump: 'Sauter' },
    tips: ['Bonne image : 2 points, et 1 de plus pour le premier arrivé', 'Attention aux copies d\'une autre couleur !'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'cour');
    const side = stoneMaterial('#c9a88a', 5, 0.5);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(2 * W + 1, 1, 10.6), [side, side, floorMaterial({ a: '#f6e6d2', b: '#ecd6bc', line: '#e0a83a', tiles: 4, rx: 4, ry: 2.6 }), side, side, side]);
    floor.position.set(0, -0.5, -0.9);
    floor.receiveShadow = true;
    this.group.add(floor);
    // Étagère des trésors, au fond
    const wood = new THREE.MeshStandardMaterial({ color: 0x5b2f86, roughness: 0.55 });
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(15.6, 1.1, 1.5), wood);
    shelf.position.set(0, 0.55, SHELF_Z);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(15.8, 0.14, 1.7), SHARED_GOLD);
    trim.userData.sharedMat = true;
    trim.position.set(0, 1.12, SHELF_Z);
    const back = new THREE.Mesh(new THREE.BoxGeometry(15.6, 3.1, 0.2), new THREE.MeshStandardMaterial({ color: 0x2c1748, roughness: 0.9 }));
    back.position.set(0, 2.4, SHELF_Z - 0.85);
    for (const m of [shelf, trim, back]) { m.castShadow = m.receiveShadow = true; this.group.add(m); }
    for (const x of [-8.1, 8.1]) { const p = makePillar(3.4, 0.3); p.position.set(x, 0, SHELF_Z); this.group.add(p); }
    // Les quatre images au sol
    this.pads = PADS.map((x) => {
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, emissive: 0x000000 });
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(PAD_R, PAD_R, 0.08, 44), mat);
      disc.position.set(x, 0.02, PAD_Z);
      disc.receiveShadow = true;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(PAD_R, 0.09, 10, 48), SHARED_GOLD);
      ring.userData.sharedMat = true;
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, 0.07, PAD_Z);
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.5, 28), wood);
      stand.position.set(x, 0.25, 3.55);
      stand.castShadow = true;
      this.group.add(disc, ring, stand);
      return { x, mat, item: null, mesh: null, good: false };
    });
    // Voile noir devant la caméra quand tout s'éteint
    this.veil = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ color: 0x07030f, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    this.veil.renderOrder = 999;
    this.veil.frustumCulled = false;
    this.veil.visible = false;
    this.group.add(this.veil);
    this.shelfItems = [];
    this.plan = this.variant ? HARD : EASY;
    this.roundN = 0;
    this.answerMax = this.plan.reduce((s, r) => s + r.time, 0);
    // L'étagère reste vide pendant les règles : personne ne prend d'avance.
    this.phase = 'wait'; this.phaseT = 0;
  }

  spawn() {
    this.fighters.forEach((f, i) => { f.reset((i - (this.fighters.length - 1) / 2) * 2.4, -1.6, 0); f.score = 0; f.thinkT = 0; f.goldT = 0; f.pad = -1; f.padT = 0; f.done = true; });
  }

  camera() { return { pos: new THREE.Vector3(0, 14.4, 15), look: new THREE.Vector3(0, 0.1, -1.7) }; }
  constrain(f) {
    const r = f.radius * 0.8;
    const x = clamp(f.x, -W + r, W - r), z = clamp(f.z, ZMIN + r, ZMAX - r);
    if (x !== f.x) { f.x = x; f.kx *= -0.3; }
    if (z !== f.z) { f.z = z; f.kz *= -0.3; }
  }
  // Tous à la même allure : c'est la mémoire qui compte, pas le choix du perso.
  speedMul(f) { return f.goldT > 0 ? 0 : 1 / (f.def?.speed || 1); }
  aliveSides() { return new Set(this.fighters.map((f) => f.team)); }

  onAction(f) {
    if (f.actCd > 0 || f.stun > 0 || f.goldT > 0) return;
    f.actCd = 0.9;
    this.shove(f, 1.6, 0.9, 6.5);
  }

  // Place les trésors sur l'étagère, de gauche à droite.
  layShelf(list) {
    for (const it of this.shelfItems) it.mesh.removeFromParent();
    const step = Math.min(2.2, 14.2 / list.length);
    this.shelfItems = list.map((item, i) => {
      if (!item) return null;
      const mesh = makeTreasure(item);
      mesh.scale.setScalar(1.45);
      mesh.position.set((i - (list.length - 1) / 2) * step, 1.2, SHELF_Z + 0.1);
      mesh.rotation.x = -0.12;
      this.group.add(mesh);
      return { mesh };
    }).filter(Boolean);
  }

  startRound() {
    const r = (this.cfg = this.plan[this.roundN]);
    const shapes = shuffle(SHAPES.map((_, i) => i));
    const color = () => Math.floor(rand(0, COLORS.length));
    // Couleurs réparties : jamais une étagère presque toute de la même teinte.
    const hues = shuffle([...COLORS.keys(), ...COLORS.keys()].slice(0, Math.max(COLORS.length, r.n)));
    this.items = shapes.slice(0, r.n).map((shape, i) => ({ shape, color: hues[i] }));
    this.missing = Math.floor(rand(0, r.n));
    const stolen = this.items[this.missing];
    // Pièges : le volé dans une autre couleur, puis d'autres trésors recolorés.
    const recolor = (it) => ({ shape: it.shape, color: (it.color + 1 + Math.floor(rand(0, COLORS.length - 1))) % COLORS.length });
    const others = shuffle(this.items.filter((it) => it !== stolen));
    const decoys = [];
    for (let i = 0; i < 3; i++) {
      if (i < r.twins) decoys.push(recolor(i === 0 ? stolen : others[i]));
      else decoys.push({ shape: shapes[r.n + i], color: color() });
    }
    this.choices = shuffle([stolen, ...decoys]);
    this.good = this.choices.indexOf(stolen);
    this.clearPads();
    this.layShelf(this.items);
    this.phase = 'look'; this.phaseT = 0;
    this.callout = { text: 'Retiens les ' + r.n + ' trésors !', color: '#ffffff', key: 'look' + this.roundN };
  }

  clearPads() {
    for (const p of this.pads) {
      if (p.mesh) p.mesh.removeFromParent();
      p.mesh = null;
      p.mat.color.set('#cdb89c'); p.mat.emissive.set(0x000000);
    }
  }

  // Dans le noir : le voleur passe, l'étagère est réarrangée, les images arrivent.
  steal() {
    const left = this.items.map((it, i) => (i === this.missing ? null : it));
    this.layShelf(this.cfg.mix ? shuffle(left.filter(Boolean)) : left);
    this.pads.forEach((p, i) => {
      p.mesh = makeTreasure(this.choices[i]);
      p.mesh.scale.setScalar(1.35);
      p.mesh.position.set(p.x, 0.52, 3.55);
      this.group.add(p.mesh);
      p.mat.color.set('#fff3da');
    });
  }

  padAt(f) {
    if (f.y > 1.6) return f.pad;
    // Tolérant : à quatre sur la même image, personne ne doit être poussé dehors.
    return this.pads.findIndex((p) => Math.abs(f.x - p.x) < 1.9 && Math.hypot(f.x - p.x, f.z - PAD_Z) < PAD_R + 0.5);
  }

  updateGame(dt) {
    for (const f of this.fighters) if (f.goldT > 0) { f.goldT -= dt; if (f.goldT <= 0) f.model.setGold(0); }
    if (this.state !== 'play') return;
    this.phaseT += dt;
    // Le bandeau s'efface vite : il ne doit pas cacher l'étagère.
    if ((this.phase === 'look' || this.phase === 'answer') && this.phaseT > 1.2) this.callout = null;
    if (this.phase === 'wait') this.startRound();
    else if (this.phase === 'look' && this.phaseT >= this.cfg.look) {
      this.phase = 'dark'; this.phaseT = 0; this.stolen = false;
      this.callout = null;
      sfx.gong();
    } else if (this.phase === 'dark') {
      if (!this.stolen && this.phaseT > DARK * 0.45) { this.stolen = true; this.steal(); sfx.whoosh(); }
      if (this.phaseT >= DARK) {
        this.phase = 'answer'; this.phaseT = 0; this.lastSec = 9;
        this.callout = { text: 'Quel trésor a été volé ?', color: '#ffd23f', key: 'ask' + this.roundN };
        sfx.go();
        for (const f of this.fighters) {
          f.pad = -1; f.padT = this.cfg.time;
          if (!f.isBot) continue;
          const span = SPAN[f.botLevel] * rand(0.85, 1.15);
          const knows = Math.random() < Math.min(0.97, span / this.cfg.n);
          f.choice = knows ? this.good : Math.floor(rand(0, 4));
          f.spotA = rand(0, TAU);
          f.goAt = rand(0.5, 1.1) + (knows ? 0 : rand(0.4, 1.2)) + [0.7, 0.35, 0.1][f.botLevel];
        }
      }
    } else if (this.phase === 'answer') {
      for (const f of this.fighters) {
        const p = this.padAt(f);
        if (p !== f.pad) { f.pad = p; f.padT = this.phaseT; if (p >= 0) sfx.move(); }
      }
      const sec = Math.ceil(this.cfg.time - this.phaseT);
      if (sec !== this.lastSec) { this.lastSec = sec; if (sec <= 3 && sec > 0) sfx.tick(); }
      if (this.phaseT >= this.cfg.time) this.reveal();
    } else if (this.phase === 'reveal' && this.phaseT >= REVEAL) {
      this.roundN++;
      for (const f of this.fighters) f.victory = null;
      if (this.roundN >= this.plan.length) { this.duration = this.time; return; }
      this.startRound();
    }
  }

  reveal() {
    this.phase = 'reveal'; this.phaseT = 0;
    this.callout = { text: 'C\'était ' + SHAPES[this.items[this.missing].shape].name + ' !', color: '#3ee07a', key: 'rev' + this.roundN };
    this.pads.forEach((p, i) => { p.mat.color.set(i === this.good ? '#3ee07a' : '#ff6b5a'); p.mat.emissive.set(i === this.good ? 0x0a5a24 : 0x4a0a05); });
    const right = this.fighters.filter((f) => f.pad === this.good);
    for (const f of this.fighters) {
      f.thinkT += f.pad === this.good ? f.padT : this.cfg.time;
      if (f.pad === this.good) {
        f.score += 2;
        this.fx.coinBurst(f.x, 2.2, f.z, 10, 5, 0.2);
      } else {
        // Raté : changé en or un instant.
        f.goldT = 1.6; f.vx = f.vz = f.kx = f.kz = 0;
        f.model.setGold(1);
        this.fx.ring(f.x, 0.3, f.z, 0xffd23f, 1.6, 0.4);
      }
    }
    if (!right.length) { sfx.bonk(); return; }
    const t = Math.min(...right.map((f) => f.padT));
    const first = right.filter((f) => f.padT === t);
    if (new Set(right.map((f) => f.team)).size > 1 && first.length === 1) {
      first[0].score += 1;
      // Dans le bandeau, pas en message flottant : il cacherait l'étagère du tour suivant.
      this.callout.text += ' ' + first[0].def.name + ' premier, +1';
      this.callout.key += 'b';
    }
    sfx.goal();
    cry(first[0].def.cry);
  }

  updateVisuals(dt) {
    this.bd.update(this.vt);
    for (const it of this.shelfItems) it.mesh.rotation.y = Math.sin(this.vt * 1.3 + it.mesh.position.x) * 0.3;
    for (const p of this.pads) if (p.mesh) p.mesh.rotation.y = Math.sin(this.vt * 1.6 + p.x) * 0.3;
    // Noir complet au milieu, fondus courts de chaque côté.
    const k = this.phase === 'dark' ? clamp(Math.min(this.phaseT / 0.22, (DARK - this.phaseT) / 0.25), 0, 1) : 0;
    this.veil.visible = k > 0;
    if (k > 0) {
      const cam = this.stage.camera;
      this.veil.material.opacity = k;
      this.veil.quaternion.copy(cam.quaternion);
      this.veil.position.set(0, 0, -1).applyQuaternion(cam.quaternion).add(cam.position);
    }
    void dt;
  }

  // Score du camp = son meilleur joueur ; à égalité, le plus rapide passe devant.
  rankScore(f) { return f.score + 0.5 * (1 - clamp(f.thinkT / this.answerMax, 0, 1)); }
  hudInfo(f) { return { kind: 'coins', value: f.score + (f.score > 1 ? ' pts' : ' pt') }; }

  botThink(f, b, lvl) {
    b.face = null; b.mx = 0; b.mz = 0;
    if (this.phase === 'answer') {
      if (this.phaseT < f.goAt) return;
      const p = this.pads[f.choice], a = f.spotA;
      const d = this.steer(b, f.x, f.z, p.x + Math.cos(a) * 0.6, PAD_Z + Math.sin(a) * 0.6, 0.25);
      const ne = this.nearestEnemy(f);
      if (d < 1.5 && ne && ne.d < 1.5 && f.actCd <= 0 && Math.random() < lvl.aggr * lvl.react * 0.35) { b.face = Math.atan2(ne.f.x - f.x, ne.f.z - f.z); b.act = true; }
    } else if (this.phase === 'look') {
      this.steer(b, f.x, f.z, (f.slot - 1.5) * 2.4, -1.5, 0.4);
      if (!b.mx && !b.mz) b.face = Math.PI; // il regarde l'étagère
    }
  }
}
