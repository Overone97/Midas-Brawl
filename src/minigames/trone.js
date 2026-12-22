// Mini-jeu « Trône du Roi » (famille Pousse-pousse) : un cercle royal se
// déplace dans la cour. Reste dedans seul pour gagner de l'or, pousse les
// autres dehors avec ta touche.
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { makeCourt, clampRect, decorCrown } from './decor.js';
import { sfx } from '../audio/audio.js';
import { rand, angleDiff } from '../engine/util.js';

const W = 8.2, D = 5.8, ZR = 1.9;

export class Trone extends MiniGame {
  static meta = {
    id: 'trone', name: 'Trône du Roi', family: 'pousse', world: 'cour', duration: 75,
    rule: 'Reste dans le cercle royal pour gagner de l\'or : seul, ça va deux fois plus vite. Pousse les autres dehors !',
    controls: { action: 'Pousser', jump: 'Sauter' },
    tips: ['Le cercle change de place régulièrement', 'À plusieurs dedans, seul le plus proche du centre marque'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'cour');
    makeCourt(this.group, W, D, { a: '#ffd9e6', b: '#f6c4d6', line: '#d79a2a' });
    this.zoneMat = new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.45, depthWrite: false });
    this.zone = new THREE.Mesh(new THREE.CircleGeometry(ZR, 48), this.zoneMat);
    this.zone.rotation.x = -Math.PI / 2;
    this.zone.position.y = 0.03;
    this.edgeMat = new THREE.MeshBasicMaterial({ color: 0xffc83d });
    this.edge = new THREE.Mesh(new THREE.RingGeometry(ZR - 0.12, ZR, 48), this.edgeMat);
    this.edge.rotation.x = -Math.PI / 2;
    this.edge.position.y = 0.04;
    this.crown = decorCrown(0.45);
    this.group.add(this.zone, this.edge, this.crown);
    this.zx = 0; this.zz = 0; this.tx = 0; this.tz = 0;
    this.moveT = 11;
    this.goal = this.variant ? 32 : 25;
    this.owner = null;
    this.gainT = 0;
  }

  spawn() {
    const pts = [[-6, -4], [6, -4], [-6, 4], [6, 4]];
    this.fighters.forEach((f, i) => { f.reset(pts[i][0], pts[i][1], Math.atan2(-pts[i][0], -pts[i][1])); f.score = 0; });
  }

  camera() { return { pos: new THREE.Vector3(0, 17, 15.5), look: new THREE.Vector3(0, -1, 0.8) }; }
  constrain(f) { clampRect(f, W, D); }
  aliveSides() { return new Set(this.fighters.map((f) => f.team)); }
  teamScore(f) { return this.fighters.filter((o) => o.team === f.team).reduce((s, o) => s + o.score, 0); }
  rankScore(f) { return this.teamScore(f); }

  onAction(f) {
    if (f.actCd > 0 || f.stun > 0) return;
    f.actCd = 0.5;
    this.shove(f, 1.9, 1.0, this.variant ? 13 : 11.5);
  }

  inZone(f) { return f.alive && Math.hypot(f.x - this.zx, f.z - this.zz) < ZR + 0.15; }

  updateGame(dt) {
    if (this.state !== 'play') return;
    this.moveT -= dt;
    if (this.moveT <= 0) {
      this.moveT = this.variant ? rand(6, 9) : rand(8, 12);
      let x, z;
      do { x = rand(-W + 2.2, W - 2.2); z = rand(-D + 2, D - 2); } while (Math.hypot(x - this.tx, z - this.tz) < 5);
      this.tx = x; this.tz = z;
      sfx.warn();
      this.events.push({ type: 'msg', text: 'Le trône se déplace !', color: '#ffe08a' });
    }
    const sp = this.variant ? 3.4 : 2.6;
    const dx = this.tx - this.zx, dz = this.tz - this.zz, d = Math.hypot(dx, dz);
    if (d > 0.01) { const s = Math.min(d, sp * dt); this.zx += (dx / d) * s; this.zz += (dz / d) * s; }
    const inside = this.fighters.filter((f) => this.inZone(f));
    const teams = new Set(inside.map((f) => f.team));
    // Seul dans le cercle : or rapide. À plusieurs : seul le plus proche du
    // centre gagne, deux fois moins vite.
    let scorers = [];
    if (teams.size === 1) scorers = inside;
    else if (inside.length) {
      const c = inside.reduce((b, f) => (Math.hypot(f.x - this.zx, f.z - this.zz) < Math.hypot(b.x - this.zx, b.z - this.zz) ? f : b));
      scorers = inside.filter((f) => f.team === c.team);
    }
    this.owner = scorers.length ? scorers[0].team : null;
    this.contested = teams.size > 1;
    if (this.owner != null) {
      this.gainT += dt * (this.contested ? 0.5 : 1);
      if (this.gainT >= 0.4) {
        this.gainT = 0;
        // Un seul point par tic pour l'équipe qui tient le trône (sinon une équipe de 3 gagnait en 4 s)
        const f = scorers[(this.tick = (this.tick || 0) + 1) % scorers.length];
        f.score++;
        sfx.coin(this.teamScore(f));
        for (const o of scorers) this.fx.sparkBurst(o.x, 1.8, o.z, 5, [1, 0.85, 0.35], 2.5, 0.35, 0.3);
        const best = Math.max(...this.fighters.map((f) => this.teamScore(f)));
        if (best >= this.goal) this.duration = this.time;
      }
    } else this.gainT = 0;
  }

  updateVisuals(dt) {
    this.bd.update(this.vt);
    this.zone.position.set(this.zx, 0.03, this.zz);
    this.edge.position.set(this.zx, 0.04, this.zz);
    const ownerF = this.owner != null ? this.fighters.find((f) => f.team === this.owner) : null;
    const col = ownerF ? this.colorOf(ownerF) : '#ffe08a';
    this.zoneMat.color.set(col);
    this.edgeMat.color.set(ownerF ? col : '#ffc83d');
    this.zoneMat.opacity = 0.35 + 0.15 * Math.sin(this.vt * (ownerF ? (this.contested ? 5 : 10) : 3));
    this.crown.position.set(this.zx, 3.2 + Math.sin(this.vt * 2) * 0.25, this.zz);
    this.crown.rotation.y += dt * 1.2;
  }

  hudInfo(f) { return { kind: 'coins', value: this.teamScore(f) + ' / ' + this.goal + ' or' }; }

  botThink(f, b, lvl) {
    b.face = null;
    const ne = this.nearestEnemy(f);
    if (ne && ne.d < 1.9 && f.actCd <= 0) {
      const aim = Math.atan2(ne.f.x - f.x, ne.f.z - f.z) + rand(-1, 1) * lvl.err * 0.4;
      b.face = aim;
      if (Math.abs(angleDiff(f.facing, aim)) < 0.8 && Math.random() < lvl.aggr * 0.8) b.act = true;
    }
    const lead = 0.6 + lvl.aggr * 0.4;
    const gx = this.zx + (this.tx - this.zx) * 0.15 * lead + rand(-1, 1) * lvl.err * 0.6;
    const gz = this.zz + (this.tz - this.zz) * 0.15 * lead + rand(-1, 1) * lvl.err * 0.6;
    this.steer(b, f.x, f.z, gx, gz, 0.35);
  }
}
