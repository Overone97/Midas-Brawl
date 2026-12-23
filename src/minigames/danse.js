// Mini-jeu « La Danse de Midas » (famille Réflexes) : la statue de Midas enchaîne
// des gestes, chacun les refait dans l'ordre. La danse gagne un geste par tour.
// Deux vies : la première erreur change en or jusqu'au tour suivant, la seconde
// élimine.
import * as THREE from 'three';
import { floorMaterial, stoneMaterial } from '../engine/materials.js';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { makePillar, decorCrown, SHARED_GOLD } from './decor.js';
import { sfx, cry } from '../audio/audio.js';
import { rand, clamp, damp, TAU } from '../engine/util.js';

// Gestes : 0 gauche, 1 saut, 2 droite, 3 tour sur soi (variante corsée).
const MOVES = [
  { name: 'Gauche', color: '#3aa0ff' }, { name: 'Saut', color: '#ffd23f' },
  { name: 'Droite', color: '#ff5a7a' }, { name: 'Tour', color: '#4be08a' },
];
// first/last : longueur de la danse au premier et au dernier tour ; beat : durée
// d'un geste montré (elle raccourcit) ; base + step : temps laissé pour refaire.
const RULES = [
  { first: 3, last: 10, beat: 0.74, faster: 0.04, fastest: 0.48, base: 2.0, step: 0.85 },
  { first: 4, last: 10, beat: 0.6, faster: 0.04, fastest: 0.38, base: 1.6, step: 0.65 },
];
const LIVES = 2;
const PX = [-5.1, -1.7, 1.7, 5.1], HOME_Z = 2.4;
// Bots : longueur retenue sans peine, puis risque d'erreur par geste en trop.
const SPAN = [4.5, 6, 7.5], SLIP = [0.012, 0.006, 0.003], OVER = [0.05, 0.035, 0.025];

function arrowTexture(kind, color) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(36,18,64,.95)';
  g.beginPath(); g.roundRect(4, 4, 120, 120, 28); g.fill();
  g.lineWidth = 7; g.strokeStyle = '#ffcf3a'; g.stroke();
  g.translate(64, 64);
  g.fillStyle = g.strokeStyle = color;
  if (kind === 3) {
    g.lineWidth = 15;
    g.beginPath(); g.arc(0, 0, 28, 0.6, TAU - 0.35); g.stroke();
    g.beginPath(); g.moveTo(8, -20); g.lineTo(46, -14); g.lineTo(30, 14); g.closePath(); g.fill();
  } else {
    g.rotate([Math.PI, -Math.PI / 2, 0][kind]);
    g.beginPath(); g.moveTo(42, 0); g.lineTo(2, -38); g.lineTo(2, -15); g.lineTo(-38, -15); g.lineTo(-38, 15); g.lineTo(2, 15); g.lineTo(2, 38); g.closePath(); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeDancer() {
  const g = new THREE.Group();
  const add = (geo, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, SHARED_GOLD); m.userData.sharedMat = true; m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const robe = [[0, 0], [0.95, 0], [1, 0.12], [0.86, 0.6], [0.66, 1.2], [0.62, 1.6], [0.3, 1.95], [0, 2]].map(([x, y]) => new THREE.Vector2(x, y));
  add(new THREE.LatheGeometry(robe, 32), 0, 0, 0);
  add(new THREE.TorusGeometry(0.69, 0.09, 10, 32).rotateX(Math.PI / 2), 0, 1.15, 0);
  add(new THREE.SphereGeometry(0.62, 28, 20), 0, 2.45, 0);
  // Barbe et moustache claires : on lit bien un visage de roi, même de loin.
  const cream = new THREE.MeshStandardMaterial({ color: 0xfff1d0, roughness: 0.7 });
  const hair = (geo, x, y, z, sx, sy, sz, rz = 0) => { const m = new THREE.Mesh(geo, cream); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.z = rz; m.castShadow = true; g.add(m); };
  const ball = new THREE.SphereGeometry(1, 18, 14);
  hair(ball, 0, 1.98, 0.42, 0.42, 0.46, 0.26);
  for (const s of [-1, 1]) hair(ball, s * 0.17, 2.32, 0.62, 0.2, 0.09, 0.1, s * -0.35);
  add(new THREE.SphereGeometry(0.11, 12, 10), 0, 2.43, 0.64);
  const dark = new THREE.MeshBasicMaterial({ color: 0x3a1c00 });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), dark); e.position.set(s * 0.23, 2.58, 0.55); g.add(e); }
  const crown = decorCrown(0.5);
  crown.rotation.x = 0;
  crown.position.y = 3.05;
  g.add(crown);
  const arms = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.58, 1.62, 0);
    add(new THREE.CapsuleGeometry(0.17, 0.72, 6, 14), 0, -0.45, 0, pivot);
    add(new THREE.SphereGeometry(0.23, 14, 12), 0, -0.95, 0, pivot);
    g.add(pivot);
    return pivot;
  });
  return { g, arms };
}

export class Danse extends MiniGame {
  static meta = {
    id: 'danse', name: 'La Danse de Midas', family: 'reflexes', world: 'temple', duration: 999,
    rule: 'Regarde la statue danser, puis refais ses gestes dans le même ordre : gauche, droite, saut !',
    controls: { action: 'Sauter', jump: 'Sauter', move: 'Danser' },
    tips: ['Une erreur : changé en or pour un tour. Deux : éliminé !', 'La danse s\'allonge d\'un geste à chaque tour'],
  };

  build() {
    this.R = RULES[this.variant ? 1 : 0];
    this.nMoves = this.variant ? 4 : 3;
    if (this.variant) this.meta = { ...this.meta, rule: 'Refais les gestes de la statue dans le même ordre : gauche, droite, saut et tour sur soi !', controls: { action: 'Tourner', jump: 'Sauter', move: 'Danser' } };
    this.bd = buildBackdrop(this.stage, 'temple');
    const side = stoneMaterial('#b98a72', 5, 0.5);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(15.5, 1, 8.6), [side, side, floorMaterial({ a: '#f3dcc0', b: '#e8cba8', line: '#c9862a', tiles: 4, rx: 4, ry: 2.2 }), side, side, side]);
    floor.position.set(0, -0.5, 0);
    floor.receiveShadow = true;
    this.group.add(floor);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 3, 0.7, 40), stoneMaterial('#8f5fb8', 6, 0.6));
    stand.position.set(0, 0.35, -2);
    stand.castShadow = stand.receiveShadow = true;
    this.group.add(stand);
    this.dancer = makeDancer();
    this.dancer.g.position.set(0, 0.7, -2);
    this.group.add(this.dancer.g);
    for (const x of [-7.2, 7.2]) { const p = makePillar(4, 0.32); p.position.set(x, 0, -3.6); this.group.add(p); }
    // Panneaux qui s'allument avec chaque geste (position + couleur + son)
    const order = this.variant ? [0, 1, 3, 2] : [0, 1, 2];
    this.signs = [];
    order.forEach((k, i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: arrowTexture(k, MOVES[k].color), transparent: true, toneMapped: false }));
      const u = i - (order.length - 1) / 2;
      m.position.set(u * (this.variant ? 3 : 3.9), this.variant ? 5.2 - Math.abs(u) * 0.7 : 5.5 - Math.abs(u) * 1.3, -2.9);
      this.group.add(m);
      this.signs[k] = { m, on: 0 };
    });
    // Disque et pastilles de progression de chaque joueur
    this.spots = this.fighters.map((f, i) => {
      const mat = new THREE.MeshStandardMaterial({ color: this.colorOf(f), roughness: 0.5 });
      const d = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.12, 36), mat);
      d.position.set(PX[i], 0.0, HOME_Z);
      d.receiveShadow = true;
      this.group.add(d);
      const c = document.createElement('canvas');
      c.width = 320; c.height = 64;
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const label = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.58), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
      label.position.set(PX[i], 0.32, HOME_Z + 1.42);
      label.rotation.x = -0.45;
      this.group.add(label);
      return { c, tex, key: '' };
    });
    this.seq = [];
    for (let i = 0; i < this.R.last; i++) {
      // Jamais trois fois de suite le même geste : une suite lisible et variée.
      let k;
      do k = Math.floor(rand(0, this.nMoves)); while (i > 1 && k === this.seq[i - 1] && k === this.seq[i - 2]);
      this.seq.push(k);
    }
    this.turn = 0;
    this.pose = { k: -1, t: 9 };
    this.phase = 'wait'; this.phaseT = 0;
  }

  get len() { return this.R.first + this.turn; }
  get beat() { return Math.max(this.R.fastest, this.R.beat - this.turn * this.R.faster); }
  get window() { return this.R.base + this.len * this.R.step; }

  startTurn() {
    this.phase = 'rest'; this.phaseT = 0;
    this.shown = 0;
    this.callout = { text: 'Regarde bien : ' + this.len + ' gestes', color: '#ffffff', key: 'w' + this.turn };
    for (const f of this.fighters) {
      f.step = 0; f.out = false; f.doneT = 0;
      if (f.alive) f.model.setGold(0);
    }
  }

  spawn() {
    this.fighters.forEach((f, i) => {
      f.reset(PX[i], HOME_Z, 0);
      f.score = 0; f.lives = LIVES; f.slowT = 0; f.maxT = 0; f.partial = 0;
      f.step = 0; f.out = false; f.stickHeld = false; f.offX = 0; f.offT = 0; f.spinT = 0;
      f.span = SPAN[f.botLevel] + rand(-1, 1) + rand(-1, 1); // la forme du jour
    });
  }

  camera() { return { pos: new THREE.Vector3(0, 7.9, 15.6), look: new THREE.Vector3(0, 1.95, -0.6) }; }
  speedMul() { return 0; }
  canJump() { return false; }

  // Geste demandé par un joueur à cet instant, ou -1.
  readMove(f) {
    const I = f.in;
    let k = -1;
    if (I.jumpPressed || (I.actionPressed && !this.variant)) k = 1;
    else if (I.actionPressed) k = 3;
    // Le joystick doit revenir au centre entre deux gestes.
    const mx = I.mx, ok = Math.abs(mx) > Math.abs(I.mz);
    if (!f.stickHeld && Math.abs(mx) > 0.5 && ok) { f.stickHeld = true; if (k < 0) k = mx < 0 ? 0 : 2; }
    else if (Math.abs(mx) < 0.3) f.stickHeld = false;
    return k;
  }

  dance(f, k) {
    if (k === 0 || k === 2) { f.offX = k ? 0.75 : -0.75; f.offT = 0.2; }
    else if (k === 1) { f.vy = 6.2; f.y = Math.max(f.y, 0.01); f.onGround = false; }
    else f.spinT = 0.36;
    f.model.squashV += 3;
  }

  tryMove(f, k) {
    this.dance(f, k);
    sfx.note(k);
    if (k === this.seq[f.step]) {
      f.step++;
      if (f.step === this.len) {
        f.score++;
        f.doneT = this.phaseT;
        f.slowT += this.phaseT; f.maxT += this.window;
        this.fx.coinBurst(f.x, 2.2, f.z, 8, 4, 0.2);
        this.fx.ring(f.x, 0.2, f.z, 0x3ee07a, 1.6, 0.35);
        sfx.point();
      }
    } else this.miss(f);
  }

  miss(f) {
    f.out = true;
    f.lives--;
    f.partial = f.step / this.len;
    f.slowT += this.window; f.maxT += this.window;
    f.model.setGold(1);
    this.fx.ring(f.x, 0.3, f.z, 0xffd23f, 1.8, 0.4);
    this.fx.sparkBurst(f.x, 1, f.z, 16, [1, 0.8, 0.3], 5, 0.5, 0.4);
    this.stage.addShake(0.25);
    sfx.bonk(); sfx.goldify();
  }

  planBot(f) {
    // Le bot prévoit ses gestes : rythme selon son niveau, erreur possible quand
    // la danse dépasse ce qu'il retient.
    const lv = f.botLevel;
    const risk = SLIP[lv] + OVER[lv] * Math.max(0, this.len - f.span);
    f.wrongAt = -1;
    for (let i = 0; i < this.len; i++) if (f.wrongAt < 0 && Math.random() < risk * (i < 2 ? 0.3 : 1)) f.wrongAt = i;
    f.pace = [0.6, 0.48, 0.38][lv] * rand(0.88, 1.15);
    f.nextT = rand(0.45, 0.8);
  }

  updateGame(dt) {
    for (const f of this.fighters) {
      f.offT -= dt;
      if (f.offT <= 0) f.offX = 0;
      f.spinT = Math.max(0, f.spinT - dt);
      if (f.alive) {
        f.x = damp(f.x, PX[f.slot] + f.offX, 22, dt);
        f.z = HOME_Z;
        f.facing = f.offX * 0.7 + (f.spinT / 0.36) * TAU;
      }
    }
    if (this.state !== 'play') return;
    this.phaseT += dt;
    const live = this.fighters.filter((f) => f.alive);
    // Le joystick est suivi en permanence : tenu avant « À vous », il ne compte pas.
    const moves = live.map((f) => (f.isBot ? -1 : this.readMove(f)));
    if (this.phase === 'wait') this.startTurn();
    // Le bandeau s'efface pendant la danse pour laisser voir les flèches.
    else if (this.phase === 'rest' && this.phaseT > (this.turn ? 1.1 : 1.4)) { this.phase = 'show'; this.phaseT = this.beat; this.callout = null; }
    else if (this.phase === 'show') {
      if (this.phaseT >= this.beat) {
        this.phaseT -= this.beat;
        if (this.shown < this.len) {
          const k = this.seq[this.shown++];
          this.pose = { k, t: 0 };
          this.signs[k].on = this.beat * 0.72;
          sfx.note(k);
        } else {
          this.phase = 'copy'; this.phaseT = 0; this.lastSec = 99;
          this.callout = { text: 'À vous de danser !', color: '#3ee07a', key: 'c' + this.turn };
          sfx.go();
          for (const f of live) if (f.isBot) this.planBot(f);
        }
      }
    } else if (this.phase === 'copy') {
      live.forEach((f, i) => {
        if (f.out || f.step >= this.len) return;
        if (f.isBot) {
          if (this.phaseT < f.nextT) return;
          f.nextT += f.pace * rand(0.8, 1.2);
          const right = this.seq[f.step];
          this.tryMove(f, f.step === f.wrongAt ? (right + 1 + Math.floor(rand(0, this.nMoves - 1))) % this.nMoves : right);
        } else if (moves[i] >= 0) this.tryMove(f, moves[i]);
      });
      const left = this.window - this.phaseT, sec = Math.ceil(left);
      if (sec !== this.lastSec) { this.lastSec = sec; if (sec <= 3 && sec > 0 && live.some((f) => !f.out && f.step < this.len)) sfx.tick(); }
      if (left <= 0) for (const f of live) if (!f.out && f.step < this.len) { this.miss(f); this.events.push({ type: 'msg', text: f.def.name + ' : trop lent !', color: f.color }); }
      if (live.every((f) => f.out || f.step >= this.len)) { this.phase = 'judge'; this.phaseT = 0; this.judge(live); }
    } else if (this.phase === 'judge' && this.phaseT > 1.1) {
      // Les éliminations tombent ensemble : se tromper une seconde plus tôt ne change rien.
      for (const f of live) if (f.lives <= 0) this.eliminate(f);
      if (this.aliveSides().size <= 1) return;
      if (this.len >= this.R.last) { this.duration = this.time; return; }
      this.turn++;
      this.startTurn();
    }
  }

  judge(live) {
    const ok = live.filter((f) => !f.out);
    this.callout = ok.length === live.length ? { text: 'Parfait !', color: '#3ee07a', key: 'j' + this.turn }
      : ok.length ? { text: live.filter((f) => f.out).map((f) => f.def.name).join(', ') + ' en or !', color: '#ffd23f', key: 'j' + this.turn }
        : { text: 'Tout le monde en or !', color: '#ff8a5a', key: 'j' + this.turn };
    if (ok.length && ok.length < live.length) cry(ok[0].def.cry);
  }

  updateVisuals(dt) {
    this.bd.update(this.vt);
    // La statue danse
    const p = this.pose, d = this.dancer, len = Math.min(0.5, this.beat * 0.85);
    p.t += dt;
    const a = p.k >= 0 && p.t < len ? Math.sin((p.t / len) * Math.PI) : 0;
    const dir = p.k === 0 ? -1 : p.k === 2 ? 1 : 0;
    d.g.position.set(dir * a * 1.25, 0.7 + (p.k === 1 ? a * 0.75 : 0) + Math.abs(Math.sin(this.vt * 3)) * 0.04, -2);
    d.g.rotation.set(0, p.k === 3 && p.t < len ? (p.t / len) * TAU : 0, -dir * a * 0.32);
    d.arms[0].rotation.z = -0.35 - (dir < 0 ? a * 1.4 : p.k === 1 || p.k === 3 ? a * 2.1 : 0);
    d.arms[1].rotation.z = 0.35 + (dir > 0 ? a * 1.4 : p.k === 1 || p.k === 3 ? a * 2.1 : 0);
    for (const s of this.signs) {
      if (!s) continue;
      s.on = Math.max(0, s.on - dt);
      const on = s.on > 0;
      s.m.material.opacity = on ? 1 : 0.3;
      s.m.scale.setScalar(damp(s.m.scale.x, on ? 1.3 : 0.9, 18, dt));
    }
    // Pastilles : gestes réussis de chacun
    for (const [i, f] of this.fighters.entries()) {
      const s = this.spots[i], n = this.len;
      const key = !f.alive ? 'x' : this.phase === 'copy' || this.phase === 'judge' ? f.step + '/' + n + (f.out ? 'o' : '') : '-';
      if (key === s.key) continue;
      s.key = key;
      const g = s.c.getContext('2d');
      g.clearRect(0, 0, 320, 64);
      if (key !== 'x' && key !== '-') {
        g.fillStyle = 'rgba(36,18,64,.88)';
        g.beginPath(); g.roundRect(2, 2, 316, 60, 26); g.fill();
        for (let k = 0; k < n; k++) {
          const x = 160 + (k - (n - 1) / 2) * Math.min(42, 296 / n);
          g.beginPath(); g.arc(x, 32, 12, 0, TAU);
          g.fillStyle = k < f.step ? '#3ee07a' : f.out && k === f.step ? '#ff5a5a' : 'rgba(255,255,255,.28)';
          g.fill();
        }
      }
      s.tex.needsUpdate = true;
    }
  }

  // Tours réussis, puis avancée dans la danse ratée, puis rapidité.
  rankScore(f) { return (f.score + f.partial * 0.6 + 0.35 * (1 - clamp(f.slowT / Math.max(1, f.maxT), 0, 1))) * 10; }
  hudInfo(f) { return { kind: 'hearts', value: Math.max(0, f.lives ?? LIVES), max: LIVES }; }
  botThink(f, b) { b.mx = 0; b.mz = 0; }
}
