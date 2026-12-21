// Mini-jeu « Mât de Cocagne » (famille Course et collecte) : chacun grimpe à
// son mât d'or en alternant ses deux touches. Le premier en haut décroche la
// couronne. Taper deux fois la même touche fait patiner.
import { floorMaterial, stoneMaterial, rockMaterial, radialMaterial } from '../engine/materials.js';
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { decorCrown, SHARED_GOLD } from './decor.js';
import { sfx, cry } from '../audio/audio.js';
import { rand, clamp } from '../engine/util.js';

const TOP = 15, GAP = 3.3;

export class Grimpe extends MiniGame {
  static meta = {
    id: 'grimpe', name: 'Mât de Cocagne', family: 'collecte', world: 'plaine', duration: 999,
    rule: 'Alterne Action et Saut le plus vite possible pour grimper au mât. Le premier en haut gagne !',
    controls: { action: 'Grimper (gauche)', jump: 'Grimper (droite)' },
    tips: ['Deux fois la même touche, tu patines', 'Si tu t\'arrêtes, tu glisses'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'plaine');
    const n = this.fighters.length;
    this.px = this.fighters.map((_, i) => (i - (n - 1) / 2) * GAP);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(n * GAP * 0.62 + 1.2, n * GAP * 0.62 + 1.6, 1, 40), [
      stoneMaterial('#7aa85a', 10, 1),
      radialMaterial({ a: '#b4e488', b: '#9ed874', line: '#e8c050', rings: 4 }),
      rockMaterial('#7a5a3a'),
    ]);
    base.position.y = -0.5;
    base.receiveShadow = true;
    this.group.add(base);
    this.crowns = [];
    this.px.forEach((x, i) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, TOP + 1.5, 16), SHARED_GOLD);
      pole.userData.sharedMat = true;
      pole.position.set(x, (TOP + 1.5) / 2, 0);
      pole.castShadow = true;
      this.group.add(pole);
      // Spirale de couleur du joueur
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.27, 0.12, 16), new THREE.MeshStandardMaterial({ color: this.fighters[i].color, roughness: 0.5 }));
      for (let y = 1; y < TOP; y += 2) { const s = stripe.clone(); s.position.set(x, y, 0); this.group.add(s); }
      const plat = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.7, 0.2, 20), SHARED_GOLD);
      plat.userData.sharedMat = true;
      plat.position.set(x, TOP + 1.6, 0);
      this.group.add(plat);
      const c = decorCrown(0.32);
      c.position.set(x, TOP + 2.1, 0);
      this.group.add(c);
      this.crowns.push(c);
    });
    // Banderole d'arrivée
    const banner = new THREE.Mesh(new THREE.BoxGeometry(n * GAP + 1, 0.12, 0.08), new THREE.MeshStandardMaterial({ color: 0xff3b4e, emissive: 0x400010 }));
    banner.position.set(0, TOP, -0.3);
    this.group.add(banner);
    this.climbs = this.variant ? 3 : 2;
    this.climbN = 0;
    this.phase = 'ready';
    this.phaseT = 0;
    this.camY = 3;
    this.order = [];
  }

  spawn() {
    this.fighters.forEach((f, i) => { f.reset(this.px[i], 0.55, Math.PI); f.score = 0; f.h = 0; f.v = 0; f.lastKey = 0; f.botT = 0; });
  }

  resetClimb() {
    this.phase = 'ready'; this.phaseT = 0; this.order = [];
    for (const f of this.fighters) { f.h = 0; f.v = 0; f.lastKey = 0; f.done = false; f.victory = null; }
    this.crowns.forEach((c) => (c.visible = true));
  }

  camera() {
    return { pos: new THREE.Vector3(0, this.camY + 3, 17 + this.fighters.length * 0.6), look: new THREE.Vector3(0, this.camY, 0) };
  }

  speedMul() { return 0; }
  canJump() { return false; }
  isGround() { return true; }
  constrain(f) { f.x = this.px[this.fighters.indexOf(f)]; f.z = 0.5; f.y = f.h; f.vy = 0; f.onGround = true; f.facing = Math.PI; }
  aliveSides() { return new Set(this.fighters.map((f) => f.team)); }
  onAction() {}

  press(f, key) {
    if (f.done) return;
    const good = key !== f.lastKey;
    f.lastKey = key;
    f.v += good ? 1.15 : 0.15;
    f.model.squashV += good ? 3 : 1;
    if (good && Math.random() < 0.3) sfx.tick();
  }

  updateGame(dt) {
    if (this.state !== 'play') return;
    this.phaseT += dt;
    if (this.phase === 'ready') {
      if (this.phaseT > 1.2) { this.phase = 'climb'; this.phaseT = 0; sfx.go(); this.events.push({ type: 'msg', text: 'Grimpe ! (' + (this.climbN + 1) + ' / ' + this.climbs + ')', color: '#ffe08a' }); }
      return;
    }
    if (this.phase === 'climb') {
      for (const f of this.fighters) {
        if (f.done) continue;
        if (f.isBot) {
          f.botT -= dt;
          if (f.botT <= 0) {
            const rate = [5.8, 7.4, 8.8][f.botLevel] * rand(0.85, 1.12);
            f.botT = 1 / rate;
            const ok = Math.random() < [0.86, 0.93, 0.98][f.botLevel];
            this.press(f, ok ? (f.lastKey === 1 ? 2 : 1) : (f.lastKey || 1));
          }
        } else {
          if (f.in.actionPressed) this.press(f, 1);
          if (f.in.jumpPressed) this.press(f, 2);
        }
        // Montée amortie, glissade si on s'arrête
        f.h += f.v * dt;
        f.v *= Math.exp(-7 * dt);
        if (f.v < 0.25) f.h = Math.max(0, f.h - 0.9 * dt);
        if (f.h >= TOP) {
          f.h = TOP + 1.7; f.done = true; this.order.push(f);
          const place = this.order.length;
          f.score += [3, 2, 1, 0][place - 1];
          if (place === 1) {
            f.victory = 0;
            cry(f.def.cry);
            sfx.goal();
            const c = this.crowns[this.fighters.indexOf(f)];
            c.visible = false;
            this.fx.coinBurst(f.x, TOP + 2, 0.5, 20, 7, TOP + 1.7);
            this.stage.addShake(0.3);
            this.events.push({ type: 'msg', text: f.def.name + ' décroche la couronne !', color: f.color });
          } else sfx.point();
        }
      }
      if (this.order.length >= Math.max(1, this.fighters.length - 1) || this.phaseT > 30) {
        this.phase = 'show'; this.phaseT = 0;
      }
      return;
    }
    if (this.phase === 'show' && this.phaseT > 2.4) {
      this.climbN++;
      if (this.climbN >= this.climbs) { this.duration = this.time; return; }
      this.resetClimb();
    }
  }

  updateVisuals(dt) {
    this.bd.update(this.vt);
    const lead = Math.max(...this.fighters.map((f) => f.h));
    this.camY += (clamp(lead * 0.75 + 2, 3, TOP - 1) - this.camY) * Math.min(1, dt * 2.5);
    for (const c of this.crowns) c.rotation.y += dt;
  }

  botThink(f, b) { b.mx = 0; b.mz = 0; }
  rankScore(f) { return this.fighters.filter((o) => o.team === f.team).reduce((s, o) => s + o.score, 0) * 100 + f.h; }
  hudInfo(f) { return { kind: 'coins', value: f.score + ' pts · ' + Math.round(clamp(f.h / TOP, 0, 1) * 100) + ' %' }; }
}
