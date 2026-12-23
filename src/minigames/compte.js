// Mini-jeu « Compte les Trésors » (famille Réflexes) : des trésors défilent
// derrière les joueurs. Compte ceux que le roi demande, puis donne ton chiffre.
// Le compte exact rapporte 3 points ; à égalité, le plus rapide en gagne 1 de plus.
import { floorMaterial, stoneMaterial, rockMaterial, radialMaterial } from '../engine/materials.js';
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { makePillar, SHARED_GOLD } from './decor.js';
import { sfx, cry } from '../audio/audio.js';
import { rand, clamp } from '../engine/util.js';

const KINDS = [
  { name: 'PIÈCES', color: '#ffc83d' },
  { name: 'RUBIS', color: '#ff3b5e' },
  { name: 'SAPHIRS', color: '#3b8bff' },
];
const geos = [
  (() => { const g = new THREE.CylinderGeometry(0.42, 0.42, 0.12, 20); g.rotateX(Math.PI / 2); g.userData.shared = true; return g; })(),
  (() => { const g = new THREE.OctahedronGeometry(0.45); g.userData.shared = true; return g; })(),
  (() => { const g = new THREE.IcosahedronGeometry(0.42); g.userData.shared = true; return g; })(),
];
const mats = [
  SHARED_GOLD,
  new THREE.MeshStandardMaterial({ color: 0xff3b5e, metalness: 0.3, roughness: 0.15, emissive: 0x400010 }),
  new THREE.MeshStandardMaterial({ color: 0x3b8bff, metalness: 0.3, roughness: 0.15, emissive: 0x001040 }),
];
mats[1].userData.shared = true;
mats[2].userData.shared = true;
const ANSWER_TIME = 9;
const PX = [-4.5, -1.5, 1.5, 4.5];

function makeLabel() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.9), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  return { c, tex, m, key: '' };
}

export class Compte extends MiniGame {
  static meta = {
    id: 'compte', name: 'Compte les Trésors', family: 'reflexes', world: 'cour', duration: 999,
    rule: 'Compte les trésors demandés qui passent. Puis choisis ton chiffre avec ← → et valide !',
    controls: { action: 'Valider', jump: '—' },
    tips: ['Compte exact : 3 points. Sinon, 1 point au plus proche', 'Égalité ? 1 point de plus au plus rapide !'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'cour');
    const side = stoneMaterial('#c9a88a', 5, 0.5);
    const plat = new THREE.Mesh(new THREE.BoxGeometry(15, 1, 4), [side, side, floorMaterial({ a: '#f6e6d2', b: '#ecd6bc', line: '#e0a83a', tiles: 4, rx: 4, ry: 1 }), side, side, side]);
    plat.position.set(0, -0.5, 2.6);
    plat.receiveShadow = true;
    this.group.add(plat);
    // Tapis roulant des trésors
    const belt = new THREE.Mesh(new THREE.BoxGeometry(30, 0.6, 2.2), new THREE.MeshStandardMaterial({ color: 0x6a3a8a, roughness: 0.6 }));
    belt.position.set(0, 0.4, -2.2);
    belt.receiveShadow = true;
    this.group.add(belt);
    for (const s of [-1, 1]) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(30, 0.18, 0.15), SHARED_GOLD);
      edge.userData.sharedMat = true;
      edge.position.set(0, 0.75, -2.2 + s * 1.1);
      this.group.add(edge);
    }
    for (const x of [-7.5, 7.5]) { const p = makePillar(4.5, 0.35); p.position.set(x, 0, -4); this.group.add(p); }
    this.signCanvas = document.createElement('canvas');
    this.signCanvas.width = 1024; this.signCanvas.height = 160;
    this.signTex = new THREE.CanvasTexture(this.signCanvas);
    this.signTex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.2), new THREE.MeshBasicMaterial({ map: this.signTex, transparent: true }));
    sign.position.set(0, 4.7, -4);
    this.group.add(sign);
    this.labels = this.fighters.map(() => { const l = makeLabel(); this.group.add(l.m); return l; });
    this.items = [];
    this.rounds = this.variant ? 4 : 3;
    this.roundN = 0;
    this.startRound();
  }

  drawSign(text, color = '#ffffff') {
    const g = this.signCanvas.getContext('2d');
    g.clearRect(0, 0, 1024, 160);
    g.fillStyle = 'rgba(36,18,64,0.88)';
    g.beginPath(); g.roundRect(8, 8, 1008, 144, 36); g.fill();
    g.lineWidth = 8; g.strokeStyle = '#ffcf3a'; g.stroke();
    g.font = '78px "Lilita One", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 12; g.strokeStyle = '#2a1530'; g.strokeText(text, 512, 86);
    g.fillStyle = color; g.fillText(text, 512, 86);
    this.signTex.needsUpdate = true;
  }

  startRound() {
    this.phase = 'intro'; this.phaseT = 0;
    this.target = Math.floor(rand(0, 3));
    for (const it of this.items) this.group.remove(it.mesh);
    this.items = [];
    const nT = Math.floor(this.variant ? rand(10, 19) : rand(6, 14));
    const nD = Math.floor(rand(5, 13));
    const span = 7.5;
    const add = (kind) => {
      const fromLeft = Math.random() < 0.6;
      const mesh = new THREE.Mesh(geos[kind], mats[kind]);
      mesh.userData.sharedMat = true;
      mesh.castShadow = true;
      mesh.visible = false;
      this.group.add(mesh);
      this.items.push({ kind, at: rand(0, span), sp: rand(3.5, 7.5) * (fromLeft ? 1 : -1), x: fromLeft ? -15 : 15, hop: rand(0, 1) < 0.4 ? rand(5, 9) : 0, mesh, z: -2.2 + rand(-0.5, 0.5) });
    };
    for (let i = 0; i < nT; i++) add(this.target);
    for (let i = 0; i < nD; i++) add((this.target + 1 + Math.floor(rand(0, 2))) % 3);
    // Quelques paquets serrés pour corser le comptage
    if (Math.random() < 0.6) { const t = rand(1, span - 1); for (const it of this.items.slice(0, 3)) it.at = t + rand(0, 0.35); }
    this.count = nT;
    this.showEnd = span + 30 / 3.5;
    for (const [i, f] of this.fighters.entries()) {
      f.guess = 0; f.locked = false; f.lockT = ANSWER_TIME; f.repT = 0; f.victory = null;
      const err = [[2, 0.85], [1, 0.55], [1, 0.15]][f.botLevel] || [2, 1];
      let d = Math.round(rand(-err[0], err[0]));
      if (!d) d = Math.random() < 0.5 ? 1 : -1;
      f.botGuess = Math.random() < err[1] ? Math.max(0, nT + d) : nT;
      f.botDone = rand(1.5, 4.5);
      void i;
    }
    this.drawSign(this.variant ? 'Regarde bien…' : 'Compte les ' + KINDS[this.target].name + ' !', this.variant ? '#ffffff' : KINDS[this.target].color);
  }

  spawn() { this.fighters.forEach((f, i) => { f.reset(PX[i], 2.8, 0); f.score = 0; f.thinkT = 0; }); }

  camera() { return { pos: new THREE.Vector3(0, 6.5, 14.5), look: new THREE.Vector3(0, 1.6, -1) }; }
  speedMul() { return 0; }
  canJump() { return false; }
  aliveSides() { return new Set(this.fighters.map((f) => f.team)); }

  onAction(f) {
    if (this.phase !== 'answer' || f.locked) return;
    f.locked = true;
    f.lockT = this.phaseT;
    sfx.confirm();
    f.model.swing();
  }

  updateGame(dt) {
    if (this.state !== 'play') return;
    this.phaseT += dt;
    if (this.phase === 'intro' && this.phaseT > 1.6) { this.phase = 'show'; this.phaseT = 0; sfx.go(); }
    else if (this.phase === 'show') {
      for (const it of this.items) {
        if (this.phaseT < it.at) continue;
        it.mesh.visible = true;
        it.x += it.sp * dt;
      }
      if (this.phaseT > this.showEnd || this.items.every((it) => Math.abs(it.x) > 14.5 && this.phaseT > it.at + 1)) {
        this.phase = 'answer'; this.phaseT = 0;
        this.drawSign('Combien de ' + KINDS[this.target].name + ' ?', KINDS[this.target].color);
        sfx.whistle();
      }
    } else if (this.phase === 'answer') {
      for (const f of this.fighters) {
        if (f.locked) continue;
        if (f.isBot) {
          if (this.phaseT > f.botDone * 0.4 && f.guess !== f.botGuess && Math.floor(this.phaseT * 8) !== Math.floor((this.phaseT - dt) * 8)) { f.guess += Math.sign(f.botGuess - f.guess); sfx.move(); }
          if (f.guess === f.botGuess && this.phaseT > f.botDone) this.onAction(f);
          continue;
        }
        f.repT -= dt;
        const mx = f.in.mx;
        if (Math.abs(mx) < 0.4) f.repT = 0;
        else if (f.repT <= 0) {
          f.guess = clamp(f.guess + Math.sign(mx), 0, 40);
          f.repT = f.repHeld ? 0.11 : 0.3;
          f.repHeld = true;
          sfx.move();
        }
        if (Math.abs(mx) < 0.4) f.repHeld = false;
      }
      if (this.fighters.every((f) => f.locked) || this.phaseT > ANSWER_TIME) this.reveal();
    } else if (this.phase === 'reveal' && this.phaseT > 3.2) {
      this.roundN++;
      if (this.roundN >= this.rounds) { this.breakFinalTie(); this.duration = this.time; return; }
      this.startRound();
    }
  }

  reveal() {
    this.phase = 'reveal'; this.phaseT = 0;
    this.drawSign('Il y en avait ' + this.count + ' !', KINDS[this.target].color);
    const exact = this.fighters.filter((f) => f.guess === this.count);
    if (exact.length) {
      for (const f of exact) { f.score += 3; f.victory = 0; this.fx.coinBurst(f.x, 2.4, f.z, 14, 5, 0.2); }
      this.speedBonus(exact);
      cry(exact[0].def.cry);
      sfx.goal();
    } else {
      const best = Math.min(...this.fighters.map((f) => Math.abs(f.guess - this.count)));
      const near = this.fighters.filter((f) => Math.abs(f.guess - this.count) === best);
      for (const f of near) { f.score += 1; f.victory = 0; }
      this.speedBonus(near);
      sfx.point();
    }
    for (const f of this.fighters) f.thinkT += f.lockT;
  }

  // Plusieurs camps ont aussi bien répondu : 1 point de plus au plus rapide.
  speedBonus(winners) {
    if (new Set(winners.map((f) => f.team)).size < 2) return;
    const t = Math.min(...winners.map((f) => f.lockT));
    if (t >= ANSWER_TIME) return; // personne n'a validé
    const first = winners.filter((f) => f.lockT === t);
    if (first.length > 1) return;
    this.givePoint(first[0], 'Le plus rapide');
  }

  // Égalité en tête à la fin : le point décisif va au camp le plus rapide sur toute la partie.
  breakFinalTie() {
    const top = Math.max(...this.fighters.map((f) => this.rankScore(f)));
    const tied = this.fighters.filter((f) => this.rankScore(f) === top);
    if (new Set(tied.map((f) => f.team)).size < 2) return;
    const mean = (f) => { const t = this.fighters.filter((o) => o.team === f.team); return t.reduce((s, o) => s + o.thinkT, 0) / t.length; };
    const best = Math.min(...tied.map(mean));
    const first = tied.filter((f) => mean(f) === best);
    if (new Set(first.map((f) => f.team)).size > 1) return;
    this.givePoint(first.reduce((a, b) => (b.thinkT < a.thinkT ? b : a)), 'Égalité ! Le plus rapide');
  }

  givePoint(f, why) {
    f.score += 1;
    this.events.push({ type: 'msg', text: `${why} : ${f.def.name}, +1 point`, color: f.color });
  }

  updateVisuals(dt) {
    this.bd.update(this.vt);
    for (const it of this.items) {
      const y = 1.25 + (it.hop ? Math.abs(Math.sin(this.vt * it.hop)) * 1.2 : 0);
      it.mesh.position.set(it.x, y, it.z);
      it.mesh.rotation.y += dt * 3;
    }
    for (const [i, f] of this.fighters.entries()) {
      const l = this.labels[i];
      l.m.position.set(f.x, 3.0, f.z);
      l.m.visible = this.phase === 'answer' || this.phase === 'reveal';
      const ok = this.phase === 'reveal' ? (f.guess === this.count ? 'ok' : 'no') : '';
      const key = f.guess + (f.locked ? 'L' : '') + ok + (f.isBot && this.phase === 'answer' && !f.locked ? 'h' : '');
      if (key === l.key) continue;
      l.key = key;
      const g = l.c.getContext('2d');
      g.clearRect(0, 0, 256, 128);
      g.fillStyle = ok === 'ok' ? '#3ee07a' : f.locked ? f.color : 'rgba(36,18,64,0.85)';
      g.beginPath(); g.roundRect(6, 6, 244, 116, 30); g.fill();
      g.lineWidth = 6; g.strokeStyle = '#ffcf3a'; g.stroke();
      g.font = '84px "Lilita One", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      // Les bots cachent leur chiffre tant qu'ils n'ont pas validé.
      const txt = this.phase === 'answer' && f.isBot && !f.locked ? '…' : (this.phase === 'answer' && !f.locked ? '◀ ' + f.guess + ' ▶' : String(f.guess));
      if (txt.length > 4) g.font = '64px "Lilita One", sans-serif';
      g.lineWidth = 10; g.strokeStyle = '#2a1530'; g.strokeText(txt, 128, 70);
      g.fillStyle = '#ffffff'; g.fillText(txt, 128, 70);
      l.tex.needsUpdate = true;
    }
  }

  botThink(f, b) { b.mx = 0; b.mz = 0; }
  rankScore(f) { return this.fighters.filter((o) => o.team === f.team).reduce((s, o) => s + o.score, 0); }
  hudInfo(f) { return { kind: 'coins', value: f.score + ' pts' }; }
}
