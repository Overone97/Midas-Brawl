// Mini-jeu « Réflexe Doré » (famille Réflexes) : quand le gong affiche « OR ! »,
// le premier qui appuie sur sa touche gagne la pièce. Attention aux faux
// signaux : appuyer trop tôt bloque pour la manche.
import { floorMaterial, stoneMaterial, rockMaterial, radialMaterial } from '../engine/materials.js';
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { makePillar, SHARED_GOLD } from './decor.js';
import { sfx, cry } from '../audio/audio.js';
import { rand } from '../engine/util.js';

const PX = [-4.5, -1.5, 1.5, 4.5];
const DECOYS = [['PLOMB', '#9aa3b0'], ['ARGENT', '#d8e2ee'], ['CUIVRE', '#d08a4a'], ['OS', '#f0e6d0']];

export class Reflexe extends MiniGame {
  static meta = {
    id: 'reflexe', name: 'Réflexe Doré', family: 'reflexes', world: 'cour', duration: 999,
    rule: 'Quand le gong affiche « OR ! », appuie le premier. Trop tôt, et tu es bloqué !',
    controls: { action: 'Frapper le gong', jump: '—' },
    tips: ['Méfie-toi de PLOMB et ARGENT', 'Le premier à 5 pièces gagne'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'cour');
    this.goal = this.variant ? 7 : 5;
    const side = stoneMaterial('#c9a88a', 5, 0.5);
    const stagePlat = new THREE.Mesh(new THREE.BoxGeometry(14, 1, 7), [side, side, floorMaterial({ a: '#f6e6d2', b: '#ecd6bc', line: '#e0a83a', tiles: 4, rx: 2, ry: 1 }), side, side, side]);
    stagePlat.position.set(0, -0.5, 0.5);
    stagePlat.receiveShadow = true;
    this.group.add(stagePlat);
    this.peds = PX.map((x) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.5, 28), SHARED_GOLD);
      p.userData.sharedMat = true;
      p.position.set(x, 0.0, 1.2);
      p.receiveShadow = true;
      this.group.add(p);
      return p;
    });
    // Gong géant
    const gong = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.25, 48), new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.18, emissive: 0x000000 }));
    gong.rotation.x = Math.PI / 2;
    gong.position.set(0, 3.6, -2.2);
    gong.castShadow = true;
    this.group.add(gong);
    this.gong = gong;
    for (const s of [-1, 1]) { const p = makePillar(5.6, 0.3); p.position.set(s * 2.9, 0, -2.2); this.group.add(p); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.4, 0.5), SHARED_GOLD);
    beam.userData.sharedMat = true;
    beam.position.set(0, 6.0, -2.2);
    this.group.add(beam);
    this.signCanvas = document.createElement('canvas');
    this.signCanvas.width = 512; this.signCanvas.height = 256;
    this.signTex = new THREE.CanvasTexture(this.signCanvas);
    this.signTex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.CircleGeometry(1.9, 48), new THREE.MeshBasicMaterial({ map: this.signTex, transparent: true }));
    sign.position.set(0, 3.6, -2.05);
    this.group.add(sign);
    this.drawSign('Prêts ?', '#ffffff', 64);
    this.phase = 'ready';
    this.phaseT = 0;
    this.wait = rand(1.6, 3.6);
    this.rounds = 0;
    this.shine = 0;
  }

  drawSign(text, color, size = 110) {
    const g = this.signCanvas.getContext('2d');
    g.clearRect(0, 0, 512, 256);
    g.font = size + 'px "Lilita One", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 14; g.strokeStyle = '#2a1530'; g.strokeText(text, 256, 132);
    g.fillStyle = color; g.fillText(text, 256, 132);
    this.signTex.needsUpdate = true;
  }

  spawn() {
    this.fighters.forEach((f, i) => { f.reset(PX[i], 1.2, Math.PI); f.y = 0.25; f.score = 0; });
  }

  camera() { return { pos: new THREE.Vector3(0, 5.5, 13.5), look: new THREE.Vector3(0, 2.0, 0) }; }
  speedMul() { return 0; }
  canJump() { return false; }
  isGround() { return true; }
  constrain(f) { f.y = Math.max(f.y, 0.25); if (f.y <= 0.26) { f.onGround = true; f.vy = 0; } }
  aliveSides() { return new Set(this.fighters.map((f) => f.team)); }

  newRound() {
    this.phase = 'ready';
    this.phaseT = 0;
    this.wait = rand(1.5, 3.8);
    this.decoyAt = Math.random() < 0.55 ? rand(0.6, this.wait - 0.5) : -1;
    this.winner = null;
    for (const f of this.fighters) { f.stun = 0; f.locked = false; f.victory = null; f.pressAt = -1; }
    this.drawSign('Prêts ?', '#ffffff', 64);
    this.gong.material.emissive.setRGB(0, 0, 0);
  }

  onAction(f) {
    if (f.locked || this.state !== 'play') return;
    if (this.phase === 'ready' || this.phase === 'decoy') {
      f.locked = true;
      f.stun = 3;
      sfx.locked();
      this.events.push({ type: 'msg', text: f.def.name + ' : trop tôt !', color: '#ff6b6b' });
      if (this.fighters.every((o) => o.locked)) this.newRound();
      return;
    }
    if (this.phase === 'go' && !this.winner) {
      this.winner = f;
      f.score++;
      f.model.swing();
      sfx.coin(5); sfx.hit(0.6);
      this.fx.coinBurst(f.x, 2, f.z, 16, 6, 0.25);
      this.fx.ring(f.x, 0.3, f.z, 0xffe08a, 2, 0.4);
      this.stage.addShake(0.3);
      f.victory = 0;
      cry(f.def.cry);
      this.drawSign(f.def.name.split(' ').pop(), f.color, 84);
      this.phase = 'result';
      this.phaseT = 0;
    }
  }

  updateGame(dt) {
    if (this.state !== 'play') return;
    this.phaseT += dt;
    this.shine = Math.max(0, this.shine - dt * 2);
    this.gong.material.emissive.setRGB(this.shine * 0.8, this.shine * 0.5, 0);
    if (this.phase === 'ready') {
      if (this.decoyAt > 0 && this.phaseT >= this.decoyAt) {
        const d = DECOYS[Math.floor(rand(0, DECOYS.length))];
        this.drawSign(d[0], d[1], 96);
        sfx.bonk();
        this.phase = 'decoy';
        this.decoyT = 0;
        for (const f of this.fighters) if (f.isBot && !f.locked && Math.random() < [0.3, 0.12, 0.03][f.botLevel]) f.pressAt = this.phaseT + rand(0.25, 0.5);
      } else if (this.phaseT >= this.wait) this.go();
    } else if (this.phase === 'decoy') {
      this.decoyT += dt;
      if (this.decoyT > 0.9) { this.phase = 'ready'; this.decoyAt = -1; this.drawSign('…', '#ffffff', 90); if (this.phaseT >= this.wait - 0.3) this.wait = this.phaseT + rand(0.6, 1.4); }
    } else if (this.phase === 'go') {
      if (this.phaseT > 2) { this.drawSign('Personne !', '#ffffff', 70); this.phase = 'result'; this.phaseT = 0; }
    } else if (this.phase === 'result' && this.phaseT > 1.8) {
      this.rounds++;
      const best = Math.max(...this.fighters.map((f) => f.score));
      if (best >= this.goal || this.rounds >= 14) { this.duration = this.time; return; }
      this.newRound();
    }
    // Appuis des bots, programmés à l'avance
    for (const f of this.fighters) if (f.isBot && f.pressAt >= 0 && this.phaseT >= f.pressAt && (this.phase === 'go' || this.phase === 'decoy')) { f.pressAt = -1; this.onAction(f); }
  }

  go() {
    this.phase = 'go';
    this.phaseT = 0;
    this.shine = 1;
    this.drawSign('OR !', '#ffd23f', 150);
    sfx.goal();
    this.stage.addShake(0.2);
    this.fx.sparkBurst(0, 3.6, -1.9, 40, [1, 0.85, 0.35], 7, 0.6, 0.6);
    for (const f of this.fighters) if (f.isBot && !f.locked) f.pressAt = [0.5, 0.36, 0.25][f.botLevel] + rand(0, 0.18);
  }

  botThink(f, b) { b.mx = 0; b.mz = 0; }
  updateVisuals(dt) {
    this.bd.update(this.vt);
    for (const f of this.fighters) if (f.victory != null && this.phase !== 'result') f.victory = null;
    void dt;
  }
  rankScore(f) { return this.fighters.filter((o) => o.team === f.team).reduce((s, o) => s + o.score, 0); }
  hudInfo(f) { return { kind: 'coins', value: f.score + ' / ' + this.goal + ' pièces' }; }
}
