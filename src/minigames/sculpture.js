// Mini-jeu « Sculpture Vivante » (famille Réflexes) : avance vers la statue du
// roi pendant qu'il a le dos tourné. Quand il se retourne, fige-toi ! Celui qui
// bouge est changé en or un instant et renvoyé au départ.
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { makeCourt, clampRect, decorCrown, SHARED_GOLD } from './decor.js';
import { sfx } from '../audio/audio.js';
import { rand } from '../engine/util.js';

const W = 8.4, D = 5, START = -7.4, GOAL = 6.2, MOVE = 0.35;

export class Sculpture extends MiniGame {
  static meta = {
    id: 'sculpture', name: 'Sculpture Vivante', family: 'reflexes', world: 'temple', duration: 75,
    rule: 'Avance vers le roi quand il a le dos tourné. Quand il se retourne : STATUE ! Celui qui bouge repart du début.',
    controls: { action: 'Bousculer', jump: '—' },
    tips: ['Bousculer un rival quand le roi regarde le fait bouger…', 'Le premier qui touche la statue gagne'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'temple');
    makeCourt(this.group, W, D, { a: '#f3dcc0', b: '#e8cba8', line: '#c9862a' });
    // Ligne d'arrivée
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, D * 2), new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0x664400 }));
    line.position.set(GOAL, 0.04, 0);
    this.group.add(line);
    const startL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, D * 2), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    startL.position.set(START + 0.6, 0.04, 0);
    this.group.add(startL);
    // Le roi-statue
    const king = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.1, 2.2, 24), SHARED_GOLD);
    body.position.y = 1.1;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.7, 24, 18), SHARED_GOLD);
    head.position.y = 2.75;
    for (const m of [body, head]) { m.userData.sharedMat = true; m.castShadow = true; }
    const crown = decorCrown(0.3);
    const bb = new THREE.Box3().setFromObject(crown);
    crown.scale.multiplyScalar(1.1 / Math.max(0.01, bb.max.x - bb.min.x));
    crown.position.y = 3.3;
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0x331a00 });
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), this.eyeMat); e.position.set(s * 0.25, 2.85, 0.62); head.add(e); e.position.y -= 2.75; }
    king.add(body, head, crown);
    king.position.set(W - 0.9, 0, 0);
    king.rotation.y = Math.PI / 2;
    this.group.add(king);
    this.king = king;
    this.phase = 'walk';
    this.phaseT = 0;
    this.walkFor = 2.2;
    this.turn = 0; // 0 = dos tourné, 1 = regarde les joueurs
  }

  spawn() {
    const n = this.fighters.length;
    this.fighters.forEach((f, i) => { f.reset(START, (i - (n - 1) / 2) * 2.2, Math.PI / 2); f.score = 0; f.best = START; f.frozen = 0; });
  }

  camera() { return { pos: new THREE.Vector3(-1, 15, 15), look: new THREE.Vector3(0, -0.5, 0.5) }; }
  constrain(f) { clampRect(f, W, D); }
  canJump() { return false; }
  speedMul(f) { return f.frozen > 0 ? 0 : 0.3; }

  onAction(f) {
    if (f.actCd > 0 || f.stun > 0 || f.frozen > 0) return;
    f.actCd = 0.8;
    this.shove(f, 1.7, 1.0, 11);
  }

  caught(f) {
    f.frozen = 1.2;
    f.model.setGold(1);
    f.vx = f.vz = f.kx = f.kz = 0;
    sfx.bonk();
    this.fx.ring(f.x, 0.3, f.z, 0xffd23f, 1.6, 0.4);
    this.events.push({ type: 'msg', text: f.def.name + ' a bougé !', color: '#ff6b6b' });
  }

  updateGame(dt) {
    if (this.state !== 'play') return;
    this.phaseT += dt;
    if (this.phase === 'walk' && this.phaseT > this.walkFor) {
      this.phase = 'warn'; this.phaseT = 0; sfx.tick();
    } else if (this.phase === 'warn' && this.phaseT > 0.7) {
      this.phase = 'look'; this.phaseT = 0; this.lookFor = rand(1.6, 2.8);
      sfx.gong ? sfx.gong() : sfx.whistle();
      this.callout = { text: 'STATUE !', color: '#ff5a5a', key: 'look' + this.time.toFixed(1) };
    } else if (this.phase === 'look' && this.phaseT > this.lookFor) {
      this.phase = 'walk'; this.phaseT = 0; this.walkFor = rand(1.6, 4);
      this.callout = { text: 'Avancez !', color: '#3ee07a', key: 'walk' + this.time.toFixed(1) };
    }
    for (const f of this.fighters) {
      if (f.frozen > 0) {
        f.frozen -= dt;
        if (f.frozen <= 0) { f.x = START; f.model.setGold(0); this.fx.dust(f.x, f.z, 8); }
        continue;
      }
      // Bouger pendant que le roi regarde (après un court temps de grâce)
      const sp = Math.hypot(f.vx + f.kx, f.vz + f.kz);
      if (this.phase === 'look' && this.phaseT > 0.25 && sp > MOVE) this.caught(f);
      f.best = Math.max(f.best, f.x);
      if (f.x >= GOAL && !this.winner) {
        this.winner = f;
        f.score = 1;
        sfx.goal();
        this.fx.coinBurst(f.x, 2, f.z, 20, 6, 0.3);
        this.duration = this.time;
      }
    }
  }

  updateVisuals(dt) {
    this.bd.update(this.vt);
    const want = this.phase === 'look' ? 1 : this.phase === 'warn' ? 0.5 : 0;
    this.turn += (want - this.turn) * Math.min(1, dt * (this.phase === 'look' ? 14 : 5));
    // Dos tourné : regarde vers +x ; regarde les joueurs : vers -x.
    this.king.rotation.y = Math.PI / 2 + this.turn * Math.PI;
    this.eyeMat.color.setRGB(0.2 + this.turn * 0.8, 0.1, 0);
  }

  aliveSides() { return new Set(this.fighters.map((f) => f.team)); }
  rankScore(f) { return (f.score ? 100 : 0) + (f.x - START); }
  hudInfo(f) { return { kind: 'coins', value: f.frozen > 0 ? 'En or !' : Math.max(0, Math.round(((f.x - START) / (GOAL - START)) * 100)) + ' %' }; }

  botThink(f, b, lvl) {
    b.mx = 0; b.mz = 0;
    // Réflexe imparfait : certains bots continuent un peu trop longtemps.
    const risky = this.phase === 'warn' && Math.random() < [0.5, 0.25, 0.08][f.botLevel] ;
    if (this.phase === 'walk' || risky) this.steer(b, f.x, f.z, GOAL + 1, f.z, 0);
    const ne = this.nearestEnemy(f);
    if (this.phase === 'look' && ne && ne.d < 1.6 && f.actCd <= 0 && Math.random() < lvl.aggr * 0.5) { b.face = Math.atan2(ne.f.x - f.x, ne.f.z - f.z); b.act = true; }
  }
}
