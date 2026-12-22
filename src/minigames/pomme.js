// Mini-jeu « Pomme Maudite » (famille Survie) : une pomme d'or maudite passe
// de main en main. Touche quelqu'un ou appuie pour la lui refiler. Quand elle
// éclate, celui qui la tient devient une statue d'or.
import { floorMaterial, stoneMaterial, rockMaterial, radialMaterial } from '../engine/materials.js';
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { sfx } from '../audio/audio.js';
import { rand, pick, TAU } from '../engine/util.js';

const R = 7.0;

export class Pomme extends MiniGame {
  static meta = {
    id: 'pomme', name: 'Pomme Maudite', family: 'survie', world: 'temple', duration: 150,
    rule: 'Ne garde pas la pomme maudite ! Touche un adversaire ou appuie près de lui pour la lui refiler.',
    controls: { action: 'Refiler la pomme', jump: 'Sauter' },
    tips: ['La mèche accélère avant d\'éclater', 'Celui qui tient la pomme court un peu plus vite'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'temple');
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.6, R + 0.2, 1.2, 64), [
      stoneMaterial('#b98a6a', 10, 1),
      radialMaterial({ a: '#f3dcc0', b: '#e6c8a4', line: '#e8b84a', rings: 5 }),
      rockMaterial('#b98a6a'),
    ]);
    floor.position.y = -0.6;
    floor.receiveShadow = true;
    this.group.add(floor);
    const inlay = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.5, 48), new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.25 }));
    inlay.rotation.x = -Math.PI / 2;
    inlay.position.y = 0.01;
    this.group.add(inlay);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(R + 0.35, 0.14, 8, 72), new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.2 }));
    rail.rotation.x = Math.PI / 2;
    rail.position.y = 0.55;
    this.group.add(rail);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.55, 8), rail.material);
      p.position.set(Math.cos(a) * (R + 0.35), 0.28, Math.sin(a) * (R + 0.35));
      this.group.add(p);
    }
    // La pomme
    const apple = new THREE.Group();
    this.appleMat = new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 0.9, roughness: 0.2, emissive: 0xff2200, emissiveIntensity: 0 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 16), this.appleMat);
    body.scale.y = 0.92;
    body.castShadow = true;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.25, 6), new THREE.MeshStandardMaterial({ color: 0x5a3a1a }));
    stem.position.y = 0.45;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshStandardMaterial({ color: 0x3ab04a }));
    leaf.scale.set(1.4, 0.3, 0.7);
    leaf.position.set(0.14, 0.5, 0);
    apple.add(body, stem, leaf);
    this.apple = apple;
    this.group.add(apple);
    this.holder = null;
    this.ax = 0; this.ay = 3; this.az = 0;
    this.wait = 1.0;
  }

  spawn() {
    this.fighters.forEach((f, i) => {
      const a = (i / this.fighters.length) * TAU + Math.PI / 4;
      f.reset(Math.cos(a) * 4.2, Math.sin(a) * 4.2, Math.atan2(-Math.cos(a), -Math.sin(a)));
      f.passCd = 0;
    });
  }

  camera() { return { pos: new THREE.Vector3(0, 17, 14.5), look: new THREE.Vector3(0, -0.5, 0.8) }; }
  speedMul(f) { return f === this.holder ? 1.2 : 1; }
  constrain(f) {
    const r = Math.hypot(f.x, f.z), lim = R - f.radius * 0.8;
    if (r > lim) { f.x *= lim / r; f.z *= lim / r; f.kx *= -0.3; f.kz *= -0.3; }
  }

  giveTo(f) {
    this.holder = f;
    f.passCd = 0.7;
    if (this.fuse == null) { this.fuseMax = rand(9, 14) * (this.variant ? 0.75 : 1); this.fuse = this.fuseMax; }
    sfx.pickup();
    this.fx.ring(f.x, 0.3, f.z, 0xff5a3a, 1.4, 0.3);
  }

  pass(from, to) {
    if (!to.alive) return;
    from.passCd = 0;
    this.giveTo(to);
    to.passCd = 0.7;
    sfx.throw();
    this.fx.sparkBurst(to.x, 2.2, to.z, 14, [1, 0.5, 0.2], 4, 0.4, 0.35);
    this.knock(to, Math.sin(from.facing), Math.cos(from.facing), 4, 0.15, from, false);
    // Celui qui reçoit la pomme est sonné un instant : pas de renvoi immédiat.
    to.stun = Math.max(to.stun, 0.5);
    to.passCd = 1.1;
    this.fx.ring(to.x, 2.4, to.z, 0xffe08a, 1.2, 0.5);
  }

  onAction(f) {
    if (f !== this.holder || f.passCd > 0) return;
    f.model.swing();
    const fx = Math.sin(f.facing), fz = Math.cos(f.facing);
    // Lancer : devant soi jusqu'à 2,8 m, ou tout autour si l'autre est tout près.
    let best = null, bd = 2.8;
    for (const o of this.enemiesOf(f)) {
      const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz);
      if (d < bd && (d < 1.6 || (dx * fx + dz * fz) / (d || 1) > 0)) { bd = d; best = o; }
    }
    if (best) this.pass(f, best);
    else sfx.whoosh();
  }

  onBump(a, b, nx, nz) {
    super.onBump(a, b, nx, nz);
    const h = this.holder;
    // Jamais à une statue (joueur déjà changé en or).
    if (!h || this.state !== 'play' || a.team === b.team || !a.alive || !b.alive) return;
    if (a === h && h.passCd <= 0) this.pass(a, b);
    else if (b === h && h.passCd <= 0) this.pass(b, a);
  }

  updateGame(dt) {
    for (const f of this.fighters) f.passCd = Math.max(0, (f.passCd || 0) - dt);
    if (this.state !== 'play') return;
    if (!this.holder) {
      this.wait -= dt;
      if (this.wait <= 0) {
        const alive = this.fighters.filter((f) => f.alive);
        if (alive.length) { this.fuse = null; this.giveTo(pick(alive)); this.holder.passCd = 1.2; }
      }
      return;
    }
    // Toucher suffit : un adversaire au contact (avec un peu de marge) prend la pomme.
    if (this.holder.passCd <= 0) {
      const hd = this.holder;
      for (const o of this.enemiesOf(hd)) {
        if (Math.hypot(o.x - hd.x, o.z - hd.z) < hd.radius + o.radius + 0.35 && Math.abs(o.y - hd.y) < 1.2) { this.pass(hd, o); break; }
      }
    }
    this.fuse -= dt;
    const k = 1 - this.fuse / this.fuseMax;
    this.tickT = (this.tickT || 0) - dt;
    if (this.tickT <= 0) { this.tickT = 0.55 - k * 0.45; sfx.tick(); }
    if (Math.random() < 0.3 + k) this.fx.sparkBurst(this.ax, this.ay + 0.55, this.az, 1, [1, 0.6, 0.2], 2, 0.3, 0.25);
    if (this.fuse <= 0) {
      const f = this.holder;
      this.holder = null;
      this.wait = 1.8;
      sfx.explode();
      this.stage.addShake(0.7);
      this.fx.sparkBurst(f.x, 2, f.z, 60, [1, 0.6, 0.2], 9, 0.8, 0.5);
      this.fx.coinBurst(f.x, 2, f.z, 14, 6, 0.2);
      this.fx.ring(f.x, 0.3, f.z, 0xff7a3a, 4, 0.5);
      // Le souffle repousse les voisins.
      for (const o of this.fighters) {
        if (o === f || !o.alive) continue;
        const dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz);
        if (d < 3) this.knock(o, dx / (d || 1), dz / (d || 1), 9 * (1 - d / 3) + 3, 0.3, null, false);
      }
      this.eliminate(f, 'ko');
      f.statue = true;
    }
  }

  updateVisuals(dt) {
    this.bd.update(this.vt);
    const h = this.holder;
    let tx = 0, ty = 3.2, tz = 0;
    if (h) { tx = h.x; ty = h.y + 2.25; tz = h.z; }
    const k = Math.min(1, 1 - dt * 14);
    this.ax = this.ax * k + tx * (1 - k);
    this.ay = this.ay * k + ty * (1 - k);
    this.az = this.az * k + tz * (1 - k);
    const pulse = h ? 1 - this.fuse / this.fuseMax : 0;
    const beat = 0.5 + 0.5 * Math.sin(this.vt * (6 + pulse * 22));
    this.apple.position.set(this.ax, this.ay + Math.sin(this.vt * 5) * 0.08, this.az);
    this.apple.scale.setScalar(1 + beat * pulse * 0.25);
    this.apple.rotation.y += dt * 2;
    this.appleMat.emissiveIntensity = pulse * beat * 1.4;
    this.apple.visible = !!h || this.state !== 'play';
  }

  hudInfo(f) { return { kind: 'coins', value: f === this.holder ? 'La pomme !' : f.alive ? 'Libre' : 'Statue' }; }

  botThink(f, b, lvl) {
    b.face = null;
    const h = this.holder;
    if (f === h) {
      const ne = this.nearestEnemy(f);
      if (!ne) return;
      this.steer(b, f.x, f.z, ne.f.x + ne.f.vx * 0.3, ne.f.z + ne.f.vz * 0.3, 0);
      if (ne.d < 2.2 && f.passCd <= 0) { b.face = Math.atan2(ne.f.x - f.x, ne.f.z - f.z); if (Math.random() < lvl.aggr) b.act = true; }
      return;
    }
    // Fuir le porteur en restant loin du bord.
    let gx = -f.x * 0.25, gz = -f.z * 0.25;
    if (h && h.team !== f.team) {
      const dx = f.x - h.x, dz = f.z - h.z, d = Math.hypot(dx, dz) || 1;
      const w = Math.max(0, 7 - d) * (0.4 + lvl.dodge);
      gx += (dx / d) * w; gz += (dz / d) * w;
      // Esquive latérale près du mur
      if (Math.hypot(f.x, f.z) > R - 1.8) { gx += -dz / d * 3; gz += dx / d * 3; }
    }
    gx += rand(-1, 1) * lvl.err; gz += rand(-1, 1) * lvl.err;
    const l = Math.hypot(gx, gz);
    if (l > 0.3) { b.mx = gx / l; b.mz = gz / l; } else { b.mx = 0; b.mz = 0; }
  }
}
