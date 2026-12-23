// Entraînement royal (premier lancement) : trois gestes en quelques secondes,
// sans panneau de texte. 1. bouger pour ramasser des pièces, 2. pousser un
// mannequin, 3. sauter par-dessus une barrière. Le roi commente.
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { makeCourt, clampRect, SHARED_COIN } from './decor.js';
import { sfx } from '../audio/audio.js';
import { input } from '../input/input.js';

const W = 7, D = 4.2, WALL_X = 2.2;
const COINS = [[-4, -2], [-1.5, 2], [-5, 1.5]];

export class Tuto extends MiniGame {
  static meta = {
    id: 'tuto', name: 'Entraînement royal', family: 'collecte', world: 'cour', duration: 999,
    rule: 'Trois petits exercices pour apprendre les gestes. Le roi te regarde !',
    controls: { action: 'Pousser', jump: 'Sauter' },
    tips: ['Bouger', 'Pousser', 'Sauter'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'cour');
    makeCourt(this.group, W, D, { a: '#bfe8d8', b: '#a6dcc8', line: '#e0b04a' });
    // La pièce à chercher : grosse, cerclée de sombre, avec une colonne de
    // lumière et un anneau au sol pour la repérer du premier coup d'œil.
    this.coin = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.16, 32), SHARED_COIN);
    const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.1, 32), new THREE.MeshBasicMaterial({ color: 0x5a2a08 }));
    const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 5), SHARED_COIN);
    for (const m of [disc, boss]) m.userData.sharedMat = true;
    disc.castShadow = true;
    this.coinSpin = new THREE.Group();
    this.coinSpin.position.y = 0.95;
    this.coinSpin.add(disc, edge, boss);
    for (const m of [disc, edge, boss]) m.rotation.x = Math.PI / 2;
    const glow = (o) => new THREE.MeshBasicMaterial({ color: 0xff9a1a, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...o });
    this.halo = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.86, 40), glow({ opacity: 0.9 }));
    this.halo.rotation.x = -Math.PI / 2; this.halo.position.y = 0.05;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 2.6, 28, 1, true), glow({ color: 0xffb52e, opacity: 0.22 }));
    beam.position.y = 1.3;
    this.coin.add(this.coinSpin, this.halo, beam);
    this.group.add(this.coin);
    // Mannequin d'entraînement en paille
    const dm = new THREE.Group();
    const straw = new THREE.MeshStandardMaterial({ color: 0xe8c070, roughness: 0.9 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, 1.1, 16), straw);
    body.position.y = 0.75;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), straw);
    head.position.y = 1.55;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0x8a5a30 }));
    post.position.y = 0.15;
    for (const m of [body, head]) m.castShadow = true;
    dm.add(body, head, post);
    this.group.add(dm);
    this.dummy = { m: dm, x: -1, z: 0, vx: 0, vz: 0, y: 0, vy: 0, tilt: 0, home: [-1, 0] };
    // Barrière basse
    this.wall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.5, D * 2), new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.5 }));
    this.wall.position.set(WALL_X, 0.25, 0);
    this.wall.castShadow = true;
    this.group.add(this.wall);
    this.flag = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.06, 32), new THREE.MeshStandardMaterial({ color: 0x3ee07a, emissive: 0x0a4a20, transparent: true, opacity: 0.8 }));
    this.flag.position.set(5, 0.04, 0);
    this.group.add(this.flag);
    this.ex = 0; this.n = 0; this.stepT = 0;
  }

  spawn() {
    const f = this.fighters[0];
    f.reset(-5.5, 0, Math.PI / 2);
    this.coin.position.set(COINS[0][0], 0, COINS[0][1]);
    this.say();
  }

  camera() { return { pos: new THREE.Vector3(0, 13, 12.5), look: new THREE.Vector3(0, -0.5, 0.5) }; }
  // La manche ne s'arrête pas faute d'adversaires : c'est l'exercice qui décide.
  aliveSides() { return new Set(['a', 'b']); }

  say() {
    const f = this.fighters[0];
    const k = (w) => (w === 'move' && input.real(f.dev) === 'touch' ? 'le joystick' : input.label(f.dev, w));
    const lines = [
      ['Bouge avec ' + k('move') + ' et ramasse les pièces (' + this.n + '/3)', '#ffd23f'],
      ['Approche le mannequin et appuie sur ' + k('action') + ' pour le pousser (' + this.n + '/2)', '#ff8a3d'],
      ['Saute par-dessus la barrière avec ' + k('jump') + ' et va sur le rond vert', '#3ee07a'],
      ['Pas mal ! Tu n\'es pas encore digne de ma couronne… mais tu peux essayer !', '#ffd23f'],
    ];
    const [text, color] = lines[this.ex];
    this.callout = { text, color, key: 'tuto' + this.ex + '-' + this.n };
  }

  next() {
    this.ex++; this.n = 0; this.stepT = 0;
    sfx.goal();
    this.fx.sparkBurst(this.fighters[0].x, 2, this.fighters[0].z, 20, [1, 0.85, 0.35], 5, 0.5, 0.4);
    this.say();
  }

  onAction(f) {
    if (f.actCd > 0) return;
    f.actCd = 0.45;
    this.shove(f, 1.9, 1.1, 12);
    const d = this.dummy;
    const dx = d.x - f.x, dz = d.z - f.z, dist = Math.hypot(dx, dz);
    if (this.ex === 1 && dist < 2.2 && d.y <= 0) {
      d.vx = (dx / dist) * 9; d.vz = (dz / dist) * 9; d.vy = 4;
      sfx.hit(0.7); this.stage.addShake(0.3);
      this.fx.ring(d.x, 1, d.z, 0xfff0b0, 1.4, 0.3);
      this.n++;
      this.say();
      if (this.n >= 2) this.next();
    }
  }

  constrain(f) {
    clampRect(f, W, D);
    // La barrière bloque si on ne saute pas.
    if (f.y < 0.45 && Math.abs(f.x - WALL_X) < 0.17 + f.radius) f.x = f.x < WALL_X ? WALL_X - 0.17 - f.radius : WALL_X + 0.17 + f.radius;
  }

  updateGame(dt) {
    if (this.state !== 'play') return;
    const f = this.fighters[0];
    this.stepT += dt;
    if (this.ex === 0 && Math.hypot(f.x - this.coin.position.x, f.z - this.coin.position.z) < f.radius + 0.6) {
      this.n++;
      sfx.coin(this.n);
      this.fx.coinBurst(this.coin.position.x, 0.8, this.coin.position.z, 8, 3, 0.2);
      if (this.n >= 3) { this.coin.visible = false; this.next(); } else { this.coin.position.set(COINS[this.n][0], 0, COINS[this.n][1]); this.say(); }
    }
    if (this.ex === 2 && f.x > WALL_X + 0.5 && Math.hypot(f.x - 5, f.z) < 1.1) this.next();
    if (this.ex === 3 && this.stepT > 3.2) this.duration = this.time;
    // Le mannequin revient à sa place après une poussée
    const d = this.dummy;
    d.x += d.vx * dt; d.z += d.vz * dt; d.vy -= 20 * dt; d.y = Math.max(0, d.y + d.vy * dt);
    d.vx *= Math.exp(-3 * dt); d.vz *= Math.exp(-3 * dt);
    if (d.y === 0 && Math.hypot(d.vx, d.vz) < 0.3) { d.x += (d.home[0] - d.x) * dt * 1.5; d.z += (d.home[1] - d.z) * dt * 1.5; }
  }

  updateVisuals(dt) {
    this.bd.update(this.vt);
    this.halo.scale.setScalar(1 + Math.sin(this.time * 5) * 0.12);
    this.coinSpin.rotation.y = Math.sin(this.time * 2.6) * 0.8; // toujours presque de face
    const d = this.dummy;
    d.m.position.set(d.x, d.y, d.z);
    d.m.rotation.z = -d.vx * 0.06; d.m.rotation.x = d.vz * 0.06;
    this.flag.material.opacity = this.ex === 2 ? 0.6 + Math.sin(this.vt * 6) * 0.3 : 0.25;
    this.wall.material.emissive.setRGB(this.ex === 2 ? 0.3 + Math.sin(this.vt * 6) * 0.2 : 0, 0, 0);
  }

  hudInfo() { return { kind: 'coins', value: 'Exercice ' + Math.min(3, this.ex + 1) + ' / 3' }; }
}
