// Mini-jeu « Ring Tournant » (famille Pousse-pousse) : un plateau rond qui
// tourne, balayé par un bras d'or de plus en plus rapide. Saute par-dessus le
// bras et pousse les autres dans le vide.
import { floorMaterial, stoneMaterial, rockMaterial, radialMaterial } from '../engine/materials.js';
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop, seaHeight } from '../engine/backdrop.js';
import { decorCrown, SHARED_GOLD } from './decor.js';
import { sfx } from '../audio/audio.js';
import { rand, angleDiff, TAU } from '../engine/util.js';

const RAD = 7;
const ARM_POWER = 6, ARM_LIFT = 5, ARM_OUT = 0.4; // coup du bras : vitesse, envol, part vers l'extérieur

export class Ring extends MiniGame {
  static meta = {
    id: 'ring', name: 'Ring Tournant', family: 'pousse', world: 'volcan', duration: 75, calmStart: 6,
    rule: 'Le ring tourne et un bras d\'or le balaie : saute par-dessus et pousse les autres dehors !',
    controls: { action: 'Pousser', jump: 'Sauter' },
    tips: ['Le bras catapulte vers le vide : saute quand il arrive !', 'Le bras accélère avec le temps'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'volcan');
    this.plat = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(RAD, RAD * 0.92, 1.2, 64), [
      stoneMaterial('#8a4a3a', 8, 1),
      radialMaterial({ a: '#ffb27a', b: '#ff9a66', line: '#ffd36a', rings: 5 }),
      rockMaterial('#8a4a3a'),
    ]);
    top.position.y = -0.6;
    top.receiveShadow = true;
    this.plat.add(top);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(RAD, 0.12, 8, 80), SHARED_GOLD);
    rim.rotation.x = Math.PI / 2;
    rim.userData.sharedMat = true;
    this.plat.add(rim);
    for (let k = 0; k < 8; k++) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.4, 20), new THREE.MeshBasicMaterial({ color: 0xffe08a }));
      m.rotation.x = -Math.PI / 2;
      const a = (k / 8) * TAU;
      m.position.set(Math.cos(a) * (RAD - 0.8), 0.02, Math.sin(a) * (RAD - 0.8));
      this.plat.add(m);
    }
    this.group.add(this.plat);
    const under = new THREE.Mesh(new THREE.ConeGeometry(RAD * 0.9, 7, 10, 2), new THREE.MeshStandardMaterial({ color: 0x5a3a3a, flatShading: true }));
    under.rotation.x = Math.PI; under.position.y = -4.6;
    this.group.add(under);
    // Bras(s) d'or
    this.arms = [];
    const nArms = this.variant ? 2 : 1;
    for (let k = 0; k < nArms; k++) {
      const g = new THREE.Group();
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, RAD, 16), SHARED_GOLD);
      bar.userData.sharedMat = true;
      bar.rotation.z = Math.PI / 2;
      bar.position.set(RAD / 2, 0.3, 0);
      bar.castShadow = true;
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), new THREE.MeshStandardMaterial({ color: 0xff5a3a, emissive: 0x6a1a00 }));
      tip.position.set(RAD, 0.3, 0);
      g.add(bar, tip);
      this.group.add(g);
      this.arms.push({ g, a: (k / nArms) * TAU });
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1, 0.9, 24), SHARED_GOLD);
    hub.userData.sharedMat = true;
    hub.position.y = 0.45;
    this.group.add(hub);
    this.crown = decorCrown(0.4);
    this.crown.position.y = 1.6;
    this.group.add(this.crown);
    this.spin = 0;
  }

  spawn() {
    this.fighters.forEach((f, i) => {
      const a = (i / this.fighters.length) * TAU + Math.PI / 4;
      f.reset(Math.cos(a) * 3.8, Math.sin(a) * 3.8, Math.atan2(-Math.cos(a), -Math.sin(a)));
    });
  }

  camera() { return { pos: new THREE.Vector3(0, 16.5, 15), look: new THREE.Vector3(0, -1, 0.6) }; }
  armSpeed() { return Math.min(2.6, 0.9 + this.time * 0.022) * (this.variant ? 1.15 : 1); }
  platSpeed() { return 0.3; }

  isGround(x, z) {
    const r = Math.hypot(x, z);
    return r < RAD && r > 0.75;
  }

  constrain(f) {
    // Le moyeu central repousse
    const r = Math.hypot(f.x, f.z);
    if (r < 1.25 && r > 1e-4) { f.x *= 1.25 / r; f.z *= 1.25 / r; }
  }

  onAction(f) {
    if (f.actCd > 0 || f.stun > 0) return;
    f.actCd = 0.5;
    this.shove(f, 1.9, 1.0, this.variant ? 14 : 12.5);
  }

  updateGame(dt) {
    const w = this.state === 'play' ? this.armSpeed() : this.state === 'end' ? 0.3 : 0.5;
    const pw = this.platSpeed();
    this.spin += pw * dt;
    this.plat.rotation.y = -this.spin;
    for (const arm of this.arms) {
      arm.a += w * dt;
      arm.g.rotation.y = -arm.a;
    }
    // Le plateau entraîne les joueurs
    if (this.state === 'play') for (const f of this.fighters) {
      if (!f.alive || f.falling || !f.onGround) continue;
      const c = Math.cos(pw * dt), s = Math.sin(pw * dt);
      const x = f.x * c - f.z * s, z = f.x * s + f.z * c;
      f.x = x; f.z = z;
    }
    if (this.state === 'play') {
      for (const arm of this.arms) {
        const ax = Math.cos(arm.a), az = Math.sin(arm.a);
        for (const f of this.fighters) {
          if (this.time < 1.5 || !f.alive || f.falling || f.y > 0.4 || f.invul > 0) continue;
          const along = f.x * ax + f.z * az;
          if (along < 0.6 || along > RAD + 0.4) continue;
          const perp = -f.x * az + f.z * ax;
          if (Math.abs(perp) < f.radius * 0.55 + 0.22) {
            // Catapulté dans le sens de rotation et vers l'extérieur : au milieu du
            // ring on finit près du bord, plus loin (ou plus tard) on tombe.
            const l = Math.hypot(1, ARM_OUT);
            this.knock(f, (-az + ax * ARM_OUT) / l, (ax + az * ARM_OUT) / l, ARM_POWER + w * 2.4, 0.6);
            f.vy = ARM_LIFT; f.onGround = false;
            f.invul = 0.6;
            this.stage.addShake(0.3);
            sfx.bonk();
          }
        }
      }
    }
    for (const f of this.fighters) {
      if (f.falling && f.alive && f.y < seaHeight(f.x, f.z, this.time) + 0.4) {
        this.fx.splash(f.x, seaHeight(f.x, f.z, this.time), f.z);
        sfx.splash();
        if (f.lastHitBy && this.time - f.lastHitT < 3 && f.lastHitBy.team !== f.team) f.lastHitBy.score++;
        this.eliminate(f, 'fall');
        f.vy = -1;
      }
      if (!f.alive && f.falling && f.y < -7.5) { f.y = -7.5; f.vy = 0; f.model.root.visible = false; }
    }
  }

  updateVisuals(dt) { this.bd.update(this.vt); this.crown.rotation.y += dt; }
  hudInfo(f) { return { kind: 'ko', value: f.score }; }

  botThink(f, b, lvl) {
    b.face = null;
    // Saut au passage du bras : décision une fois par passage, puis réflexion
    // plus fréquente à l'approche pour sauter au bon moment.
    const rr = Math.max(1, Math.hypot(f.x, f.z));
    let meet = false, wait = false;
    this.arms.forEach((arm, k) => {
      const fa = Math.atan2(f.z, f.x);
      let d = fa - arm.a;
      d = ((d % TAU) + TAU) % TAU;
      // Vitesse à laquelle le bras rattrape vraiment le bot (il court aussi).
      const own = (f.z * (f.vx + f.kx) - f.x * (f.vz + f.kz)) / (rr * rr);
      const te = (d - (f.radius * 0.55 + 0.22) / rr) / Math.max(0.4, this.armSpeed() + own);
      const key = 'arm' + k;
      // Se réveiller à temps, même pour un bot lent : le bras ne pardonne pas.
      if (te > 0.6) { b.mem[key] = Math.random() < 0.88 + lvl.dodge * 0.12; b.t = Math.min(b.t, te - 0.4); } else {
        b.t = Math.min(b.t, 0.04);
        b.mem[key] ??= true;
      }
      if (b.mem[key] && te > 0.04 && te < 0.15 && f.onGround) b.jump = true;
      // Au passage, aller à la rencontre du bras : le fuir, c'est retomber dessus.
      if (b.mem[key] && te < 0.3) wait = true;
      if (b.mem[key] && !f.onGround && (te < 0.15 || d > TAU - 0.6)) meet = true;
    });
    if (meet) { b.mx = f.z / rr; b.mz = -f.x / rr; return; }
    if (wait) { b.mx = b.mz = 0; return; }
    const r = Math.hypot(f.x, f.z);
    const ne = this.nearestEnemy(f);
    let gx, gz;
    if (ne) {
      const tl = Math.hypot(ne.f.x, ne.f.z) || 1;
      gx = ne.f.x - (ne.f.x / tl) * 1.3; gz = ne.f.z - (ne.f.z / tl) * 1.3;
      if (ne.d < 1.8 && f.actCd <= 0) {
        const aim = Math.atan2(ne.f.x - f.x, ne.f.z - f.z) + rand(-1, 1) * lvl.err * 0.5;
        b.face = aim;
        if (Math.abs(angleDiff(f.facing, aim)) < 0.7 && Math.random() < lvl.aggr * (this.time < 8 ? 0.15 : 0.45)) b.act = true;
      }
    } else { gx = f.x; gz = f.z; }
    // Rester dans la couronne sûre (rayon 3,4 à 4,6)
    const gr = Math.hypot(gx, gz) || 1;
    const cr = Math.min(4.6, Math.max(3.4, gr));
    gx = (gx / gr) * cr; gz = (gz / gr) * cr;
    if (r > 5.6) { gx = f.x * 0.5; gz = f.z * 0.5; }
    this.steer(b, f.x, f.z, gx, gz, 0.3);
  }
}
