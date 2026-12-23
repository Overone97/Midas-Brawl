// Mini-jeu « La Grande Cavale » (famille Survie) : tout le monde fuit la vague
// d'or de Midas. La piste défile : on saute les haies et les fosses, on se
// décale devant les statues et les boules, et des pans de sol s'effondrent.
// Heurter un obstacle fait reculer vers la vague ; tomber ou se faire rattraper
// coûte une vie.
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { floorMaterial, rippleNormal } from '../engine/materials.js';
import { SHARED_GOLD, SHARED_COIN } from './decor.js';
import { sfx } from '../audio/audio.js';
import { rand, randi, pick, shuffle, clamp, damp, angleDamp, nativeRandom } from '../engine/util.js';

const COLS = 6, T = 2, HALF = (COLS * T) / 2; // 6 colonnes de dalles de 2 × 2
const FAR = 38, NEAR = 12; // portion de piste générée devant / gardée derrière
const HOME = 1, FRONT = -5; // place naturelle des coureurs, limite avant
const LIVES = 3;
const SOLID = 0, HOLE = 1, DOOMED = 2, CRACKED = 3, FALLING = 4;
const colX = (c) => (c + 0.5) * T - HALF;

// Géométries et matières partagées d'une manche à l'autre.
const keep = (o) => { o.userData.shared = true; return o; };
const mat = (o) => keep(new THREE.MeshStandardMaterial(o));
const RED = mat({ color: 0xe8364f, roughness: 0.4 });
const DARK = mat({ color: 0x3d2466, roughness: 0.55 });
const IVORY = mat({ color: 0xfff1dc, roughness: 0.5 });
const tileGeo = keep(new THREE.BoxGeometry(T - 0.06, 0.7, T - 0.06).translate(0, -0.35, 0));
const coinGeo = keep(new THREE.CylinderGeometry(0.3, 0.3, 0.09, 18).rotateX(Math.PI / 2));
const box = keep(new THREE.BoxGeometry(1, 1, 1));
const cyl = keep(new THREE.CylinderGeometry(0.5, 0.5, 1, 16));
const ball = keep(new THREE.SphereGeometry(1, 24, 16));
const cone = keep(new THREE.ConeGeometry(0.5, 1, 8));
const torus = keep(new THREE.TorusGeometry(1, 0.1, 8, 28));
const capsule = keep(new THREE.CapsuleGeometry(0.5, 1.4, 6, 12));

function part(g, geo, m, x, y, z, sx = 1, sy = sx, sz = sx) {
  const o = new THREE.Mesh(geo, m);
  o.userData.sharedMat = true;
  o.position.set(x, y, z);
  o.scale.set(sx, sy, sz);
  o.castShadow = true;
  g.add(o);
  return o;
}

function makeHurdle() {
  const g = new THREE.Group();
  for (const s of [-1, 1]) part(g, cyl, SHARED_GOLD, s * 0.86, 0.45, 0, 0.18, 0.9, 0.18);
  for (let i = 0; i < 5; i++) part(g, box, i % 2 ? IVORY : RED, (i - 2) * 0.34, 0.66, 0, 0.34, 0.26, 0.16);
  part(g, box, SHARED_GOLD, 0, 0.3, 0, 1.7, 0.1, 0.1);
  return g;
}

// Statue trop haute pour être sautée : vase ou roi sur un socle sombre.
function makeStatue(kind) {
  const g = new THREE.Group();
  part(g, box, DARK, 0, 0.3, 0, 1.6, 0.6, 1.3);
  part(g, box, SHARED_GOLD, 0, 0.64, 0, 1.7, 0.1, 1.4);
  if (kind) {
    part(g, ball, SHARED_GOLD, 0, 1.45, 0, 0.72, 0.8, 0.72);
    part(g, cyl, SHARED_GOLD, 0, 2.35, 0, 0.6, 0.5, 0.6);
    part(g, cyl, SHARED_GOLD, 0, 2.65, 0, 0.95, 0.14, 0.95);
  } else {
    part(g, cyl, SHARED_GOLD, 0, 1.25, 0, 1.15, 1.2, 0.9);
    part(g, ball, SHARED_GOLD, 0, 2.2, 0, 0.48);
    part(g, cyl, RED, 0, 2.55, 0, 0.8, 0.2, 0.8);
    for (let i = 0; i < 5; i++) part(g, cone, SHARED_GOLD, Math.cos(i * 1.257) * 0.34, 2.8, Math.sin(i * 1.257) * 0.34, 0.2, 0.36, 0.2);
  }
  return g;
}

function makeRam() {
  const g = new THREE.Group();
  part(g, box, RED, 0, 0.95, 0, 3.6, 1.5, 1);
  for (const x of [-1.5, 0, 1.5]) part(g, box, SHARED_GOLD, x, 0.95, 0, 0.3, 1.6, 1.1);
  for (const s of [-1, 1]) {
    part(g, cone, SHARED_GOLD, s * 2.05, 0.95, 0, 0.9, 0.7, 0.9).rotation.z = -s * Math.PI / 2;
    for (const z of [-0.45, 0.45]) part(g, cyl, DARK, s * 1.2, 0.28, z, 0.56, 0.2, 0.56).rotation.x = Math.PI / 2;
  }
  return g;
}

function makeBoulder() {
  const g = new THREE.Group();
  part(g, ball, SHARED_GOLD, 0, 0, 0, 0.92);
  part(g, torus, RED, 0, 0, 0, 0.9);
  part(g, torus, DARK, 0, 0, 0, 0.9).rotation.y = Math.PI / 2;
  return g;
}

// Main dorée de Midas qui dépasse de la vague.
function makeHand(side) {
  const g = new THREE.Group();
  part(g, ball, SHARED_GOLD, 0, 0.6, 0, 0.75, 0.85, 0.4);
  g.userData.fingers = [];
  for (let i = 0; i < 4; i++) {
    const f = part(g, capsule, SHARED_GOLD, (i - 1.5) * 0.38, 1.55 - Math.abs(i - 1.5) * 0.12, -0.1, 0.32, 0.42, 0.32);
    f.rotation.z = -(i - 1.5) * 0.14;
    g.userData.fingers.push(f);
  }
  part(g, capsule, SHARED_GOLD, side * 0.85, 0.85, -0.1, 0.34, 0.36, 0.34).rotation.z = -side * 0.9;
  return g;
}

const TINT = {
  a: new THREE.Color(0xffffff), b: new THREE.Color(0xe9dcff),
  crack: new THREE.Color(0xc79a6a), hot: new THREE.Color(0xff5a3a), lane: new THREE.Color(0xffb07a),
};

export class Cavale extends MiniGame {
  static meta = {
    id: 'cavale', name: 'La Grande Cavale', family: 'survie', world: 'temple', duration: 75, calmStart: 5,
    rule: 'Fuis la vague d\'or ! Saute les haies et les fosses, esquive les statues, et méfie-toi du sol qui s\'effondre.',
    controls: { action: 'Bousculer', jump: 'Sauter' },
    tips: ['Un choc te projette vers la vague : esquive !', 'Une dalle qui rougit va tomber', 'Bouscule un rival vers un trou'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'temple', { islands: [[-19, -4, -16], [19, -4, -20], [-23, -5, 2], [23, -5, -2]] });
    this.S = 0; // distance parcourue
    this.V = 0;
    this.rows = new Map();
    this.obs = [];
    this.coins = [];
    this.quakes = [];
    this.nextRow = -NEAR / T;
    this.lastPat = '';
    this.patN = 0;
    this.waveZ = 7;
    this._m = new THREE.Matrix4();
    this._c = new THREE.Color();

    const max = (FAR + NEAR + 40) / T * COLS;
    this.tiles = new THREE.InstancedMesh(tileGeo, floorMaterial({ a: '#efe4ff', b: '#dccdf8', line: '#d9ab3e', tiles: 2 }), max);
    this.tiles.frustumCulled = false;
    this.tiles.receiveShadow = true;
    this.group.add(this.tiles);
    // Rails latéraux et bornes qui défilent : elles donnent la vitesse.
    for (const s of [-1, 1]) part(this.group, box, SHARED_GOLD, s * (HALF + 0.2), -0.1, -14, 0.26, 0.4, 52);
    this.posts = [];
    for (let i = 0; i < 10; i++) for (const s of [-1, 1]) {
      const g = new THREE.Group();
      part(g, box, DARK, 0, 0, 0, 0.8, 0.8, 0.8);
      part(g, cyl, IVORY, 0, 1.1, 0, 0.42, 1.6, 0.42);
      part(g, ball, SHARED_COIN, 0, 2.15, 0, 0.32);
      g.position.x = s * (HALF + 0.85);
      this.group.add(g);
      this.posts.push({ g, i });
    }
    this.buildWave();
    while (this.nextRow < 9) this.addRow(); // départ dégagé
    this.generate();
  }

  buildWave() {
    this.wave = new THREE.Group();
    const ripple = rippleNormal().clone();
    ripple.repeat.set(5, 2);
    ripple.needsUpdate = true;
    const m = new THREE.MeshStandardMaterial({ color: 0xffb52a, metalness: 0.75, roughness: 0.22, normalMap: ripple, emissive: 0xc05a00, emissiveIntensity: 0.55 });
    this.waveMat = m;
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 2 * HALF + 3, 28, 1).rotateZ(Math.PI / 2), m);
    roll.scale.z = 1.3;
    this.wave.add(roll);
    this.blobs = [];
    for (let i = 0; i < 11; i++) {
      const b = new THREE.Mesh(ball, m);
      b.position.x = (i / 10 - 0.5) * (2 * HALF + 2);
      this.wave.add(b);
      this.blobs.push(b);
    }
    this.hands = [-1, 1].map((s) => { const h = makeHand(-s); h.position.set(s * 3.6, 0.5, 0); this.wave.add(h); return h; });
    this.group.add(this.wave);
  }

  spawn() {
    const n = this.fighters.length;
    this.fighters.forEach((f, i) => {
      f.reset((i - (n - 1) / 2) * 2.6, HOME, Math.PI);
      f.hp = LIVES;
      f.safeT = f.hitT = f.tumble = f.roll = 0;
    });
  }

  camera() { return { pos: new THREE.Vector3(0, 13, 17), look: new THREE.Vector3(0, 0, -3) }; }

  // ---------- Fabrication de la piste ----------
  addRow(fn = null) {
    const cells = [];
    for (let c = 0; c < COLS; c++) cells.push({ s: fn ? fn(c) : SOLID, t: 0, y: 0, vy: 0 });
    this.rows.set(this.nextRow, cells);
    return this.nextRow++;
  }

  addRows(n, fn = null) { const first = this.nextRow; for (let i = 0; i < n; i++) this.addRow(fn && ((c) => fn(c, i))); return first; }

  addOb(kind, row, x, extra = {}) {
    const mesh = kind === 'low' ? makeHurdle() : kind === 'tall' ? makeStatue(randi(0, 1)) : kind === 'ram' ? makeRam() : makeBoulder();
    const size = { low: [1, 0.72, 0.15], tall: [0.75, 9, 0.6], ram: [2, 9, 0.5], ball: [0.75, 9, 0.75] }[kind];
    this.group.add(mesh);
    const o = { kind, d: (row + 0.5) * T, x, hw: size[0], h: size[1], hd: size[2], mesh, sink: 0, ...extra };
    this.obs.push(o);
    return o;
  }

  addCoins(row, c, n, h = 0.6) {
    for (let i = 0; i < n; i++) {
      const mesh = new THREE.Mesh(coinGeo, SHARED_COIN);
      mesh.userData.sharedMat = true;
      mesh.castShadow = true;
      this.group.add(mesh);
      this.coins.push({ d: (row + i * 0.75 + 0.5) * T, x: colX(c), y: h, mesh });
    }
  }

  speedAt(t) { return (this.variant ? 9.5 : 8) + Math.min(1, t / 48) * 7; }

  // Nombre de dalles parcourues pendant « s » secondes à l'allure actuelle.
  span(s) { return Math.max(1, Math.ceil((this.genV * s) / T)); }

  generate() {
    while (this.nextRow * T < this.S + FAR) {
      this.genV = this.speedAt(this.time + FAR / Math.max(8, this.V));
      const lvl = this.time + (this.variant ? 14 : 0);
      const list = ['haie', 'statues', 'bord'];
      if (lvl > 7) list.push('fosse', 'boules', 'effondre', 'effondre');
      if (lvl > 20) list.push('slalom', 'belier', 'pont', 'mixte');
      if (lvl > 34) list.push('damier', 'pont', 'belier');
      const order = ['haie', 'statues', 'bord'];
      const p = this.patN < 3 ? order[this.patN] : pick(list.filter((x) => x !== this.lastPat));
      this.patN++;
      this.lastPat = p;
      this[p]();
      this.addRows(this.span(this.time < 20 ? 0.75 : 0.5)); // répit
    }
  }

  haie() {
    const free = this.patN <= 2 ? randi(0, COLS - 2) : -9;
    const n = this.time > 25 && Math.random() < 0.5 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const r = this.addRow();
      for (let c = 0; c < COLS; c++) if (c !== free && c !== free + 1) this.addOb('low', r, colX(c));
      this.addCoins(r - 1, randi(0, COLS - 1), 3, 1.5);
      if (k < n - 1) this.addRows(this.span(0.85));
    }
  }

  statues(free = null) {
    const w = this.time < 15 ? 3 : 2;
    const f = free ?? randi(0, COLS - w);
    const r = this.addRow();
    for (let c = 0; c < COLS; c++) if (c < f || c >= f + w) this.addOb('tall', r, colX(c));
    this.addCoins(r - 1, f + randi(0, w - 1), 4);
    return f;
  }

  slalom() {
    let f = randi(0, COLS - 2);
    for (let k = 0; k < 3; k++) {
      this.statues(f);
      const opts = [f - 2, f + 2, f - 1, f + 1].filter((x) => x >= 0 && x <= COLS - 2);
      f = pick(opts);
      if (k < 2) this.addRows(this.span(0.8));
    }
  }

  bord() {
    const w = this.time < 15 ? 2 : 3, left = Math.random() < 0.5;
    const r = this.addRows(this.span(0.6), (c) => ((left ? c < w : c >= COLS - w) ? HOLE : SOLID));
    this.addCoins(r, left ? w : COLS - w - 1, 4);
  }

  fosse() {
    const n = this.genV > 11 ? 2 : 1;
    const r = this.addRows(n, () => HOLE);
    this.addCoins(r - 1, randi(0, COLS - 1), 4, 1.5);
  }

  pont() {
    let f = randi(1, COLS - 3);
    for (let k = 0; k < 2; k++) {
      const at = f;
      const r = this.addRows(this.span(0.55), (c) => (c === at || c === at + 1 ? SOLID : HOLE));
      this.addCoins(r, at + randi(0, 1), 3);
      f = clamp(f + pick([-1, 1]), 0, COLS - 2);
    }
  }

  damier() {
    const odd = randi(0, 1);
    this.addRows(this.span(0.9), (c, i) => ((c + i + odd) % 3 === 0 ? HOLE : CRACKED));
  }

  mixte() {
    const r = this.addRow();
    const tall = shuffle([0, 1, 2, 3, 4, 5]).slice(0, 3);
    for (let c = 0; c < COLS; c++) this.addOb(tall.includes(c) ? 'tall' : 'low', r, colX(c));
  }

  belier() {
    this.addRow();
    const r = this.addRow();
    this.addOb('ram', r, 0, { ph: rand(0, 6), w: rand(1.5, 2.1) });
    this.addRow();
  }

  // Les boules roulent plus vite que la piste : il leur faut du sol plat devant.
  boules() {
    this.addRows(this.span(1));
    const n = this.time < 20 ? 2 : 3;
    shuffle([0, 1, 2, 3, 4, 5]).slice(0, n).forEach((c, i) => {
      this.addRows(i ? 2 : 0);
      this.addOb('ball', this.addRow(), colX(c), { roll: rand(3, 4.5) });
    });
  }

  // Un pan entier rougit sous les pieds des coureurs, puis s'effondre.
  effondre() {
    const n = this.span(2.1) + 2;
    const first = this.addRows(n);
    const kind = this.time > 28 ? randi(0, 2) : randi(0, 1);
    const hit = [(c) => c < 3, (c) => c >= 3, (c) => c < 2 || c >= 4][kind];
    this.quakes.push({ first, n, hit, kind, done: false });
  }

  // ---------- Règles ----------
  cellAt(x, z) {
    const c = Math.floor((x + HALF) / T);
    const row = this.rows.get(Math.floor((this.S - z) / T));
    return row && c >= 0 && c < COLS ? row[c] : null;
  }

  solid(x, z) { const c = this.cellAt(x, z); return !!c && (c.s === SOLID || c.s === DOOMED || c.s === CRACKED); }

  // Un peu de tolérance au bord des dalles.
  isGround(x, z, f) {
    if (f && f.safeT > 0) return true;
    const m = 0.3;
    return this.solid(x - m, z - m) || this.solid(x + m, z - m) || this.solid(x - m, z + m) || this.solid(x + m, z + m);
  }

  speedMul() { return 1.05; }

  constrain(f) {
    const lim = HALF - f.radius * 0.8;
    if (Math.abs(f.x) > lim) { f.x = Math.sign(f.x) * lim; f.kx = 0; }
    if (f.z < FRONT) { f.z = FRONT; f.kz = Math.max(0, f.kz); }
    // Sans commande avant/arrière, chacun revient doucement à sa place.
    if (this.state === 'play' && f.stun <= 0 && Math.abs(f.in.mz) < 0.2) f.z += clamp(HOME - f.z, -1, 1) * 1.6 * this.sdt;
    if (this.state === 'play' && f.actCd < 0.35) f.facing = angleDamp(f.facing, Math.atan2(f.in.mx * 0.8, -1), 14, this.sdt);
  }

  step(dt) { this.sdt = dt; super.step(dt); }

  onAction(f) {
    if (f.actCd > 0 || f.stun > 0) return;
    f.actCd = 0.65;
    // Vise le rival à portée, sinon la direction demandée.
    const near = this.nearestEnemy(f);
    if (near && near.d < 2.4) f.facing = Math.atan2(near.f.x - f.x, near.f.z - f.z);
    else if (Math.hypot(f.in.mx, f.in.mz) > 0.3) f.facing = Math.atan2(f.in.mx, f.in.mz);
    this.shove(f, 1.9, 1.0, 10);
  }

  loseLife(f, how) {
    f.hp--;
    if (f.hp <= 0) {
      const y = f.y;
      this.eliminate(f, how === 'fall' ? 'fall' : 'ko');
      f.falling = true;
      if (how === 'wave') { f.y = Math.max(y, 0.5); f.vy = 11; f.kz = -2; }
      return;
    }
    sfx.goldify();
    this.fx.splash(f.x, how === 'wave' ? 1 : -1, f.z);
    this.stage.addShake(0.4);
    // Retour par le ciel, intouchable le temps de se replacer.
    f.falling = false;
    f.onGround = false;
    f.x = clamp(f.x * 0.5, -3, 3); f.z = -1; f.y = 7;
    f.vx = f.vz = f.vy = f.kx = f.kz = 0;
    f.stun = 0; f.dashT = 0; f.tumble = 0;
    f.safeT = 1.8; f.invul = 1.8;
    f.lastHitBy = null;
  }

  collapse(cell) { cell.s = FALLING; cell.vy = 0; }

  smash(o) {
    o.dead = true;
    const z = this.S - o.d;
    this.fx.coinBurst(o.x, 0.9, z, 12, 6, 0);
    this.fx.dust(o.x, z, 8);
    if (o.kind === 'low') sfx.bonk(); else sfx.crash();
  }

  // Choc : le coureur est catapulté en arrière, vers la vague, et reste au sol.
  // Une haie fait trébucher ; une statue, une boule ou un bélier fait bien pire.
  crashInto(f, o) {
    const heavy = o.kind !== 'low';
    this.knock(f, 0, 1, 12, heavy ? 1.15 : 0.8);
    f.kx = clamp((f.x - o.x) * 2, -2, 2);
    f.kz = heavy ? 6 : 4.2;
    f.vy = heavy ? 7.5 : 5;
    f.vx = f.vz = 0;
    f.y = Math.max(f.y, 0.02);
    f.onGround = false;
    f.hitT = 0.3; // les morceaux voisins du même obstacle ne comptent pas deux fois
    f.tumble = heavy ? 2 : 1;
    this.stage.addShake(heavy ? 0.5 : 0.2);
    if (heavy) this.fx.freeze(0.09);
  }

  updateGame(dt) {
    const play = this.state === 'play';
    this.V = damp(this.V, play ? this.speedAt(this.time) : 0, play ? 3 : 2.2, dt);
    this.S += this.V * dt;
    if (play) this.generate();
    this.waveZ = 7 - Math.min(1, this.time / 50) * 1.8;

    // Pièces tombées d'une élimination : elles suivent la piste.
    for (const c of this.loot) { c.z += this.V * dt; c.sz += this.V * dt; }

    // Effondrements : l'alerte part quand le pan arrive sous les coureurs.
    for (const q of this.quakes) {
      if (q.done || !play || this.S - q.first * T < 1) continue;
      q.done = true;
      for (let r = q.first; r < q.first + q.n; r++) {
        const row = this.rows.get(r);
        if (row) row.forEach((cell, c) => { if (q.hit(c)) { cell.s = DOOMED; cell.t = 1.15 + (r - q.first) * 0.035; } });
      }
      sfx.warn(); sfx.crumble();
      this.stage.addShake(0.35);
      this.events.push({ type: 'msg', text: ['Le sol s\'effondre à gauche !', 'Le sol s\'effondre à droite !', 'Tous au milieu !'][q.kind], color: '#ff8a5a' });
    }
    this.quakes = this.quakes.filter((q) => !q.done);

    let fell = false;
    for (const [r, row] of this.rows) {
      if (this.S - r * T > NEAR + T) { this.rows.delete(r); continue; }
      for (const cell of row) {
        if (cell.s === DOOMED && play) { cell.t -= dt; if (cell.t <= 0) { this.collapse(cell); fell = true; } }
        if (cell.s === FALLING) { cell.vy -= 26 * dt; cell.y += cell.vy * dt; if (cell.y < -9) cell.s = HOLE; }
      }
    }
    if (fell) { sfx.crumble(); this.stage.addShake(0.12); }

    // Obstacles
    for (const o of this.obs) {
      if (o.kind === 'ram') { o.ph += o.w * dt; o.x = Math.sin(o.ph) * (HALF - 2.2); }
      if (o.kind === 'ball' && play && this.S - o.d > -FAR + 4) o.d -= o.roll * dt;
      const z = this.S - o.d;
      if (o.kind === 'ball' && !this.solid(o.x, z) && z < this.waveZ) o.fall = (o.fall || 0) + dt;
      if (o.fall > 0.12) o.sink += (o.vy = (o.vy || 0) + 26 * dt) * dt;
      if (!play) o.sink += dt * 4;
      if (z > this.waveZ + 1.5 || o.sink > 8) { o.dead = true; continue; }
      if (!play || o.sink > 0.6) continue;
      for (const f of this.fighters) {
        if (!f.alive || f.falling || o.dead || f.y > o.h) continue;
        if (Math.abs(f.x - o.x) > o.hw + f.radius * 0.6 || Math.abs(f.z - z) > o.hd + f.radius * 0.6) continue;
        // On ne traverse jamais un obstacle : il vole en éclats à chaque contact.
        this.smash(o);
        if (!(f.safeT > 0) && !(f.hitT > 0)) this.crashInto(f, o);
      }
    }
    this.obs = this.obs.filter((o) => { if (o.dead) o.mesh.removeFromParent(); return !o.dead; });

    // Coureurs
    if (play) for (const f of this.fighters) {
      if (!f.alive) continue;
      f.safeT = Math.max(0, f.safeT - dt);
      f.hitT = Math.max(0, f.hitT - dt);
      if (f.falling) { if (f.y < -5) this.loseLife(f, 'fall'); continue; }
      // La protection du retour ne s'arrête jamais au-dessus d'un trou.
      if (f.safeT > 0 && f.safeT < 0.1 && !this.solid(f.x, f.z)) f.safeT = f.invul = 0.1;
      if (f.onGround && !(f.safeT > 0)) {
        const cell = this.cellAt(f.x, f.z);
        if (cell && cell.s === CRACKED) { cell.s = DOOMED; cell.t = 0.4; }
      }
      if (f.z > this.waveZ - 1) this.loseLife(f, 'wave');
    } else if (this.state === 'end') {
      // Manche finie : le sol se referme sous les survivants.
      for (const f of this.fighters) if (f.alive && f.falling) { f.falling = false; f.y = 0; f.vy = 0; f.x = clamp(f.x, -4, 4); f.z = HOME; }
      for (const row of this.rows.values()) for (const cell of row) if (cell.s !== SOLID) { cell.s = SOLID; cell.y = Math.max(-5, Math.min(cell.y, -2)); cell.vy = 0; }
      for (const row of this.rows.values()) for (const cell of row) cell.y = damp(cell.y, 0, 7, dt);
    }

    // Pièces de la piste (elles départagent les ex æquo)
    for (const c of this.coins) {
      const z = this.S - c.d;
      if (z > this.waveZ) { c.dead = true; continue; }
      if (!play) continue;
      for (const f of this.fighters) {
        if (!f.alive || f.falling || Math.abs(f.y + 0.6 - c.y) > 1.1 || Math.hypot(f.x - c.x, f.z - z) > f.radius + 0.4) continue;
        f.score++;
        c.dead = true;
        sfx.coin(f.score);
        this.fx.glitter(c.x, c.y, z, 5, 0.3);
        break;
      }
    }
    this.coins = this.coins.filter((c) => { if (c.dead) c.mesh.removeFromParent(); return !c.dead; });
  }

  // ---------- Affichage ----------
  animSpeed(f, sp) { return Math.max(sp, clamp(this.V / 9, 0, 1.15)); }

  updateVisuals(dt) {
    this.bd.update(this.vt);
    // Danger des boules : la colonne rougit devant elles.
    const lanes = [0, 0, 0, 0, 0, 0];
    for (const o of this.obs) {
      const z = this.S - o.d;
      o.mesh.position.set(o.x, (o.kind === 'ball' ? 0.92 : 0) - o.sink, z);
      o.mesh.visible = z > -FAR;
      if (o.kind === 'ball') {
        o.mesh.rotation.x += (dt * (this.V + o.roll)) / 0.92;
        if (z < 3 && z > -FAR + 4) lanes[Math.floor((o.x + HALF) / T)] = 1;
      }
    }
    let n = 0;
    const blink = 0.5 + 0.5 * Math.sin(this.vt * 22);
    for (const [r, row] of this.rows) {
      const z = this.S - (r + 0.5) * T;
      if (z < -FAR) continue;
      // Les dalles montent du vide au loin.
      const rise = clamp((z + FAR) / 7, 0, 1);
      for (let c = 0; c < COLS; c++) {
        const cell = row[c];
        if (cell.s === HOLE || n >= this.tiles.instanceMatrix.count) continue;
        const shake = cell.s === DOOMED ? (nativeRandom() - 0.5) * 0.09 : 0;
        this._m.makeTranslation(colX(c) + shake, cell.y - (1 - rise) * (1 - rise) * 6 + shake, z);
        this.tiles.setMatrixAt(n, this._m);
        this._c.copy((r + c) % 2 ? TINT.a : TINT.b);
        if (cell.s === CRACKED) this._c.copy(TINT.crack);
        else if (cell.s === DOOMED || cell.s === FALLING) this._c.lerp(TINT.hot, 0.55 + 0.45 * blink);
        else if (lanes[c]) this._c.lerp(TINT.lane, 0.45 + 0.25 * blink);
        this.tiles.setColorAt(n++, this._c);
      }
    }
    this.tiles.count = n;
    this.tiles.instanceMatrix.needsUpdate = true;
    if (this.tiles.instanceColor) this.tiles.instanceColor.needsUpdate = true;

    for (const p of this.posts) p.g.position.z = 8 - ((((p.i * 4.8 - this.S) % 48) + 48) % 48);
    for (const c of this.coins) {
      const z = this.S - c.d;
      c.mesh.visible = z > -FAR + 4;
      c.mesh.position.set(c.x, c.y, z);
      c.mesh.rotation.y = this.vt * 3 + c.d;
    }
    // Culbute après un choc : pirouette en l'air, à plat dos, puis on se relève.
    for (const f of this.fighters) {
      const root = f.model.root;
      if (!f.alive || f.falling || f.stun < 0.2) f.tumble = 0;
      const lie = 1.4;
      if (f.tumble && !f.onGround) f.roll = Math.min(f.roll + dt * (f.tumble === 2 ? 13 : 5), lie + (f.tumble === 2 ? Math.PI * 2 : 0));
      else if (f.tumble) f.roll = damp(f.roll > Math.PI ? f.roll - Math.PI * 2 : f.roll, lie, 16, dt);
      else f.roll = damp(f.roll > Math.PI ? f.roll - Math.PI * 2 : f.roll, 0, 12, dt);
      root.rotation.x = f.roll;
      // Pivote autour du ventre, pas des pieds.
      const h = 0.8 * root.scale.y;
      root.position.y = f.y + h * (1 - Math.cos(f.roll)) * (f.onGround ? 0.35 : 1);
      root.position.z = f.z - h * Math.sin(f.roll);
    }
    // Vague d'or
    const w = this.wave;
    w.position.set(0, -0.2 + Math.sin(this.vt * 3) * 0.12, damp(w.position.z || 9, this.state === 'end' ? 12 : this.waveZ + 0.9, 3, dt));
    this.waveMat.normalMap.offset.y = -this.vt * 0.5;
    this.blobs.forEach((b, i) => {
      const k = this.vt * 3.2 + i * 1.9;
      b.position.y = 0.9 + Math.sin(k) * 0.35;
      b.position.z = -0.5 + Math.cos(k * 0.8) * 0.3;
      b.scale.setScalar(0.75 + Math.sin(k * 1.3) * 0.18);
    });
    this.hands.forEach((h, i) => {
      h.position.y = 0.55 + Math.sin(this.vt * 2.4 + i * 2) * 0.25;
      h.rotation.x = -0.35 + Math.sin(this.vt * 4 + i) * 0.2;
      h.userData.fingers.forEach((f, j) => { f.rotation.x = -0.25 + Math.sin(this.vt * 7 + j * 0.7 + i) * 0.3; });
    });
    if (this.state === 'play') {
      if (nativeRandom() < 0.5) this.fx.sparkBurst((nativeRandom() - 0.5) * 2 * HALF, 1.2, w.position.z - 1, 2, [1, 0.75, 0.25], 4, 0.5, 0.35);
      for (const f of this.fighters) if (f.alive && f.onGround && nativeRandom() < 0.12) this.fx.dust(f.x, f.z + 0.4, 1);
    }
  }

  dispose() { for (const f of this.fighters) f.model.root.rotation.x = 0; super.dispose(); }

  // Les vivants d'abord (vies, puis pièces) ; les autres selon leur durée de survie.
  rankScore(f) { return f.alive ? f.hp * 100 + Math.min(99, f.score) : 0; }
  hudInfo(f) { return { kind: 'hearts', value: Math.max(0, f.hp), max: LIVES }; }

  // ---------- Bots ----------
  botThink(f, b, lvl) {
    b.face = null;
    if (f.falling) { b.mx = b.mz = 0; return; }
    if (b.leap) { b.leap = false; b.jump = true; return; }
    const V = Math.max(6, this.V);
    const here = clamp(Math.floor((f.x + HALF) / T), 0, COLS - 1);
    // Danger de chaque colonne sur la prochaine seconde et demie.
    const cost = [0, 0, 0, 0, 0, 0];
    let leapT = Infinity, leapKind = '';
    const seeing = Math.random() > (1 - lvl.dodge) * 0.22; // distraction des bots faibles
    for (const o of this.obs) {
      const tt = (f.z - (this.S - o.d)) / (V + (o.roll || 0));
      if (tt < -0.05 || tt > 1.6) continue;
      const ox = o.kind === 'ram' ? Math.sin(o.ph + o.w * tt) * (HALF - 2.2) : o.x;
      for (let c = 0; c < COLS; c++) {
        if (Math.abs(colX(c) - ox) > o.hw + 0.6) continue;
        cost[c] += o.kind === 'low' ? 0.5 : 6 * (1.8 - tt);
        if (o.kind === 'low' && c === here && tt < leapT) { leapT = tt; leapKind = 'low'; }
      }
    }
    const r0 = Math.floor((this.S - f.z) / T);
    for (let c = 0; c < COLS; c++) for (let r = r0; r < r0 + Math.ceil((V * 1.4) / T); r++) {
      const cell = this.rows.get(r)?.[c];
      if (!cell) continue;
      const tt = Math.max(0, (r * T - (this.S - f.z)) / V);
      if (cell.s === HOLE || cell.s === FALLING || (cell.s === DOOMED && cell.t < tt + 0.5)) {
        cost[c] += 1.5 * (1.8 - tt);
        if (c === here && tt < leapT) { leapT = tt; leapKind = 'hole'; }
      }
    }
    // Colonne visée : la moins risquée, avec une préférence pour rester là.
    let best = here, bc = Infinity;
    for (let c = 0; c < COLS; c++) {
      let k = cost[c] + Math.abs(colX(c) - f.x) * 0.22 + rand(0, 1) * lvl.err * 1.6;
      for (const o of this.fighters) if (o !== f && o.alive && Math.abs(o.x - colX(c)) < 1 && Math.abs(o.z - f.z) < 1.5) k += 0.5;
      if (k < bc) { bc = k; best = c; }
    }
    if (seeing) {
      const dx = colX(best) - f.x;
      b.mx = Math.abs(dx) < 0.25 ? 0 : clamp(dx / 0.8, -1, 1);
    }
    b.mz = f.z > HOME + 1.2 ? -1 : f.z < FRONT + 2 ? 0.4 : 0;
    // Saut programmé pour le bon instant (plus ou moins précis selon le niveau).
    const want = leapKind === 'low' ? 0.3 : 0.1;
    if (seeing && f.onGround && leapT < want + f.bot.react * 1.3 + 0.05) {
      b.leap = true;
      b.t = Math.max(0.01, leapT - want + rand(-0.5, 0.5) * lvl.err * 0.55);
      return;
    }
    const near = this.nearestEnemy(f);
    if (near && near.d < 1.9 && f.actCd <= 0 && f.safeT <= 0 && leapT > 0.6 && Math.random() < lvl.aggr * 0.2) b.act = true;
  }
}
