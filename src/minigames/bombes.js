// Mini-jeu « Labyrinthe à Bombes » (famille Lancer) : un labyrinthe de piliers
// d'or et de caisses. Pose des bombes de pièces : leurs flammes partent en croix.
// Une flamme et c'est la statue d'or. Les caisses cachent des bonus.
import { floorMaterial, stoneMaterial, rockMaterial, radialMaterial } from '../engine/materials.js';
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { makeCrate, makeBomb, SHARED_GOLD } from './decor.js';
import { sfx } from '../audio/audio.js';
import { rand } from '../engine/util.js';

const NX = 13, NZ = 11, C = 1.15;
const X0 = -((NX - 1) / 2) * C, Z0 = -((NZ - 1) / 2) * C;
const FUSE = 2.3;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

const cx = (i) => X0 + i * C;
const cz = (j) => Z0 + j * C;
const ci = (x) => Math.round((x - X0) / C);
const cj = (z) => Math.round((z - Z0) / C);

export class Bombes extends MiniGame {
  static meta = {
    id: 'bombes', name: 'Labyrinthe à Bombes', family: 'lancer', world: 'temple', duration: 100,
    rule: 'Pose des bombes de pièces : leurs flammes partent en croix. Ne reste pas dans leur chemin !',
    controls: { action: 'Poser une bombe', jump: '—' },
    tips: ['Les caisses cachent des bonus', 'Pose, puis cache-toi dans un couloir'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'temple');
    const W = (NX * C) / 2 + 0.3, D = (NZ * C) / 2 + 0.3;
    const side = stoneMaterial('#8a6a5a', 4, 1);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(2 * W, 1, 2 * D), [side, side, floorMaterial({ a: '#7ccf8a', b: '#6bbd79', line: '#d8b04a', tiles: NX, ry: NZ / NX }), side, side, side]);
    floor.position.y = -0.5;
    floor.receiveShadow = true;
    this.group.add(floor);
    const under = new THREE.Mesh(new THREE.ConeGeometry(W * 1.1, 7, 8, 2), rockMaterial('#9a6a5a'));
    under.rotation.x = Math.PI; under.scale.z = D / W; under.position.y = -4.4;
    this.group.add(under);
    // Grille : 0 vide, 1 pilier, 2 caisse
    this.grid = new Uint8Array(NX * NZ);
    const safe = new Set();
    for (const [i, j] of [[0, 0], [NX - 1, 0], [0, NZ - 1], [NX - 1, NZ - 1]]) {
      for (const [a, b] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) safe.add((i + a) + ',' + (j + b));
    }
    const pillars = [];
    for (let i = -1; i <= NX; i++) for (let j = -1; j <= NZ; j++) {
      const border = i < 0 || j < 0 || i >= NX || j >= NZ;
      if (border) { pillars.push([i, j, true]); continue; }
      if (i % 2 === 1 && j % 2 === 1) { this.grid[i * NZ + j] = 1; pillars.push([i, j, false]); } else if (!safe.has(i + ',' + j) && Math.random() < (this.variant ? 0.5 : 0.62)) this.grid[i * NZ + j] = 2;
    }
    const pg = new THREE.BoxGeometry(C * 0.96, 1.0, C * 0.96);
    const stone = new THREE.MeshStandardMaterial({ color: 0xf3e2cf, roughness: 0.5 });
    const im = new THREE.InstancedMesh(pg, SHARED_GOLD, pillars.filter((p) => !p[2]).length);
    const ib = new THREE.InstancedMesh(new THREE.BoxGeometry(C, 0.7, C), stone, pillars.filter((p) => p[2]).length);
    im.castShadow = ib.castShadow = true;
    im.receiveShadow = ib.receiveShadow = true;
    im.userData.sharedMat = true;
    const m = new THREE.Matrix4();
    let a = 0, b2 = 0;
    for (const [i, j, border] of pillars) {
      if (border) { m.makeTranslation(cx(i), 0.35, cz(j)); ib.setMatrixAt(b2++, m); } else { m.makeTranslation(cx(i), 0.5, cz(j)); im.setMatrixAt(a++, m); }
    }
    this.group.add(im, ib);
    this.crates = new Map();
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) if (this.grid[i * NZ + j] === 2) {
      const c = makeCrate();
      c.scale.setScalar(1.15);
      c.position.set(cx(i), 0.52, cz(j));
      this.group.add(c);
      this.crates.set(i * NZ + j, c);
    }
    this.bombs = [];
    this.flames = [];
    this.items = new Map();
    this.flameGeo = new THREE.BoxGeometry(C * 0.9, 0.5, C * 0.9);
  }

  spawn() {
    const pts = [[0, 0], [NX - 1, 0], [0, NZ - 1], [NX - 1, NZ - 1]];
    this.fighters.forEach((f, i) => {
      f.reset(cx(pts[i][0]), cz(pts[i][1]), 0);
      f.radius = 0.4;
      f.maxBombs = 1;
      f.range = 2;
    });
  }

  camera() { return { pos: new THREE.Vector3(0, 19, 14), look: new THREE.Vector3(0, -0.8, 0.8) }; }
  canJump() { return false; }
  onBump() {}

  cell(i, j) { return i < 0 || j < 0 || i >= NX || j >= NZ ? 1 : this.grid[i * NZ + j]; }
  bombAt(i, j) { return this.bombs.find((b) => b.i === i && b.j === j); }

  solidFor(f, i, j) {
    const c = this.cell(i, j);
    if (c) return true;
    const b = this.bombAt(i, j);
    return !!b && !b.pass.has(f);
  }

  constrain(f) {
    // Glissement dans les couloirs : on recentre doucement sur l'axe perpendiculaire.
    const I = f.in;
    const i = ci(f.x), j = cj(f.z);
    if (Math.abs(I.mx) > Math.abs(I.mz) && Math.abs(I.mx) > 0.3) {
      const off = f.z - cz(j);
      if (this.solidFor(f, i + Math.sign(I.mx), j + Math.sign(off || 1)) || Math.abs(off) < 0.3) f.z -= off * Math.min(1, 0.16);
    } else if (Math.abs(I.mz) > 0.3) {
      const off = f.x - cx(i);
      if (this.solidFor(f, i + Math.sign(off || 1), j + Math.sign(I.mz)) || Math.abs(off) < 0.3) f.x -= off * Math.min(1, 0.16);
    }
    // Collision cercle / cases pleines
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
      if (!this.solidFor(f, a, b)) continue;
      const hx = C / 2, x0 = cx(a), z0 = cz(b);
      const px = Math.max(x0 - hx, Math.min(f.x, x0 + hx));
      const pz = Math.max(z0 - hx, Math.min(f.z, z0 + hx));
      const dx = f.x - px, dz = f.z - pz;
      const d = Math.hypot(dx, dz);
      if (d < f.radius && d > 1e-5) { f.x = px + (dx / d) * f.radius; f.z = pz + (dz / d) * f.radius; }
    }
    // Quitter une bombe qu'on vient de poser
    for (const b of this.bombs) if (b.pass.has(f) && (Math.abs(f.x - cx(b.i)) > C * 0.5 + f.radius * 0.9 || Math.abs(f.z - cz(b.j)) > C * 0.5 + f.radius * 0.9)) b.pass.delete(f);
  }

  onAction(f) {
    if (f.actCd > 0) return;
    const i = ci(f.x), j = cj(f.z);
    if (this.cell(i, j) || this.bombAt(i, j)) return;
    if (this.bombs.filter((b) => b.owner === f).length >= f.maxBombs) return;
    f.actCd = 0.25;
    const mesh = makeBomb();
    mesh.position.set(cx(i), 0.42, cz(j));
    this.group.add(mesh);
    const pass = new Set(this.fighters.filter((o) => ci(o.x) === i && cj(o.z) === j));
    this.bombs.push({ i, j, t: FUSE, owner: f, range: f.range, mesh, pass });
    sfx.pickup();
  }

  blastCells(i, j, range) {
    const out = [[i, j]];
    for (const [dx, dz] of DIRS) {
      for (let k = 1; k <= range; k++) {
        const a = i + dx * k, b = j + dz * k;
        const c = this.cell(a, b);
        if (c === 1) break;
        out.push([a, b]);
        if (c === 2) break;
      }
    }
    return out;
  }

  explode(bomb) {
    if (bomb.dead) return;
    bomb.dead = true;
    this.group.remove(bomb.mesh);
    sfx.explode();
    this.stage.addShake(0.45);
    for (const [a, b] of this.blastCells(bomb.i, bomb.j, bomb.range)) {
      const k = a * NZ + b;
      if (this.grid[k] === 2) {
        this.grid[k] = 0;
        const c = this.crates.get(k);
        if (c) { this.group.remove(c); this.crates.delete(k); }
        this.fx.coinBurst(cx(a), 0.6, cz(b), 6, 5, 0);
        if (Math.random() < 0.32) this.addItem(a, b, Math.random() < 0.5 ? 'bomb' : 'fire');
      } else if (this.items.has(k)) { this.group.remove(this.items.get(k).mesh); this.items.delete(k); }
      const mesh = new THREE.Mesh(this.flameGeo, new THREE.MeshBasicMaterial({ color: 0xffa21a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
      mesh.position.set(cx(a), 0.3, cz(b));
      this.group.add(mesh);
      this.flames.push({ i: a, j: b, t: 0.55, mesh });
      this.fx.sparkBurst(cx(a), 0.5, cz(b), 8, [1, 0.6, 0.2], 4, 0.4, 0.6);
      const other = this.bombAt(a, b);
      if (other && !other.dead) other.t = Math.min(other.t, 0.06);
    }
  }

  addItem(i, j, kind) {
    const g = new THREE.Group();
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), new THREE.MeshStandardMaterial({ color: kind === 'bomb' ? 0x3a6bff : 0xff5a2a, emissive: kind === 'bomb' ? 0x10206a : 0x6a1a00, roughness: 0.3 }));
    const icon = kind === 'bomb' ? makeBomb() : new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.4, 8), new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xff8a00 }));
    icon.scale.setScalar(kind === 'bomb' ? 0.35 : 1);
    icon.position.y = 0.05;
    g.add(orb, icon);
    g.position.set(cx(i), 0.5, cz(j));
    this.group.add(g);
    this.items.set(i * NZ + j, { kind, mesh: g });
  }

  updateGame(dt) {
    // Mort subite : après 55 s, des bombes tombent du ciel.
    if (this.state === 'play' && this.time > 55) {
      this.rainT = (this.rainT ?? 0) - dt;
      if (this.rainT <= 0) {
        this.rainT = Math.max(0.35, 0.9 - (this.time - 55) * 0.012);
        if (!this.rainAnnounced) { this.rainAnnounced = true; this.events.push({ type: 'msg', text: 'Pluie de bombes !', color: '#ff8a3d' }); }
        for (let t = 0; t < 10; t++) {
          const i = Math.floor(rand(0, NX)), j = Math.floor(rand(0, NZ));
          if (this.cell(i, j) || this.bombAt(i, j)) continue;
          const mesh = makeBomb();
          mesh.position.set(cx(i), 0.42, cz(j));
          this.group.add(mesh);
          this.bombs.push({ i, j, t: 1.6, owner: null, range: 2, mesh, pass: new Set(this.fighters) });
          this.fx.sparkBurst(cx(i), 1.5, cz(j), 10, [1, 0.7, 0.3], 3, 0.4, 0.4);
          break;
        }
      }
    }
    for (const b of this.bombs) {
      b.t -= dt;
      const k = 1 + Math.sin(b.t * (b.t < 0.8 ? 30 : 12)) * 0.08;
      b.mesh.scale.setScalar(k);
      b.mesh.userData.body.material.emissive.setRGB(b.t < 0.8 && Math.sin(b.t * 30) > 0 ? 0.6 : 0, 0.05, 0);
      if (b.t <= 0) this.explode(b);
    }
    this.bombs = this.bombs.filter((b) => !b.dead);
    for (const fl of this.flames) {
      fl.t -= dt;
      fl.mesh.material.opacity = Math.max(0, fl.t / 0.55) * 0.85;
      fl.mesh.scale.y = 1 + (0.55 - fl.t) * 2;
      if (fl.t > 0.1) for (const f of this.fighters) {
        if (f.alive && ci(f.x) === fl.i && cj(f.z) === fl.j) {
          const killer = this.bombs.concat([]).find(() => false);
          void killer;
          this.eliminate(f, 'ko');
          f.statue = true;
          this.stage.addShake(0.6);
        }
      }
      if (fl.t <= 0) this.group.remove(fl.mesh);
    }
    this.flames = this.flames.filter((fl) => fl.t > 0);
    for (const [k, it] of this.items) {
      it.mesh.rotation.y += dt * 2;
      it.mesh.position.y = 0.5 + Math.sin(this.time * 4 + k) * 0.08;
      const i = Math.floor(k / NZ), j = k % NZ;
      for (const f of this.fighters) {
        if (f.alive && ci(f.x) === i && cj(f.z) === j) {
          if (it.kind === 'bomb') f.maxBombs = Math.min(5, f.maxBombs + 1); else f.range = Math.min(6, f.range + 1);
          this.group.remove(it.mesh);
          this.items.delete(k);
          sfx.coin(3);
          this.fx.sparkBurst(cx(i), 0.6, cz(j), 14, [0.6, 0.8, 1], 4, 0.4, 0.35);
          if (!f.isBot) this.events.push({ type: 'msg', text: it.kind === 'bomb' ? '+1 bombe' : '+1 portée', color: f.color });
          break;
        }
      }
    }
  }

  updateVisuals() { this.bd.update(this.vt); }
  rankScore(f) { return f.alive ? 1 : 0; }
  hudInfo(f) { return { kind: 'coins', value: f.maxBombs + ' bombe' + (f.maxBombs > 1 ? 's' : '') + ' · portée ' + f.range }; }

  // --- Bot : carte des dangers + recherche de chemin ---
  dangerMap() {
    const d = new Float32Array(NX * NZ).fill(99);
    for (const b of this.bombs) for (const [a, c] of this.blastCells(b.i, b.j, b.range)) if (a >= 0 && c >= 0 && a < NX && c < NZ) d[a * NZ + c] = Math.min(d[a * NZ + c], b.t);
    for (const fl of this.flames) d[fl.i * NZ + fl.j] = 0;
    return d;
  }

  bfs(f, si, sj, goal, danger, maxSteps = 40) {
    const prev = new Int32Array(NX * NZ).fill(-2);
    const start = si * NZ + sj;
    prev[start] = -1;
    const q = [start];
    const dist = new Int16Array(NX * NZ);
    while (q.length) {
      const k = q.shift();
      const i = Math.floor(k / NZ), j = k % NZ;
      if (goal(i, j, k, dist[k])) {
        const path = [];
        let c = k;
        while (c !== start && c >= 0) { path.unshift(c); c = prev[c]; }
        return { path, k };
      }
      if (dist[k] >= maxSteps) continue;
      for (const [dx, dz] of DIRS) {
        const a = i + dx, b = j + dz;
        if (a < 0 || b < 0 || a >= NX || b >= NZ) continue;
        const nk = a * NZ + b;
        if (prev[nk] !== -2 || this.grid[nk] || this.bombAt(a, b)) continue;
        const tArrive = (dist[k] + 1) * (C / 6) + 0.15;
        if (danger[nk] < tArrive + 0.35 && danger[nk] > tArrive - 0.6) continue;
        if (danger[nk] === 0) continue;
        prev[nk] = k;
        dist[nk] = dist[k] + 1;
        q.push(nk);
      }
    }
    return null;
  }

  botThink(f, b, lvl) {
    const i = ci(f.x), j = cj(f.z);
    const danger = this.dangerMap();
    const here = i * NZ + j;
    let path = null;
    if (danger[here] < 99) {
      const r = this.bfs(f, i, j, (a, c, k) => danger[k] >= 99, danger);
      path = r && r.path;
    } else {
      // Poser une bombe si une cible est à portée et qu'une cachette existe
      const enemies = this.enemiesOf(f);
      const blast = this.blastCells(i, j, f.range);
      const crateNear = blast.some(([a, c]) => this.cell(a, c) === 2);
      const enemyNear = enemies.some((o) => blast.some(([a, c]) => ci(o.x) === a && cj(o.z) === c));
      const mine = this.bombs.filter((x) => x.owner === f).length;
      if ((crateNear || enemyNear) && mine < f.maxBombs && Math.random() < 0.4 + lvl.aggr * 0.6) {
        const d2 = Float32Array.from(danger);
        for (const [a, c] of blast) if (a >= 0 && c >= 0 && a < NX && c < NZ) d2[a * NZ + c] = Math.min(d2[a * NZ + c], FUSE);
        const esc = this.bfs(f, i, j, (a, c, k) => d2[k] >= 99, d2, 8);
        if (esc && esc.path.length <= 6) { b.act = true; path = esc.path; }
      }
      if (!path) {
        // Aller vers une caisse, un bonus ou un ennemi
        const goal = (a, c, k) => {
          if (k === here) return false;
          if (this.items.has(k)) return true;
          for (const [dx, dz] of DIRS) if (this.cell(a + dx, c + dz) === 2) return danger[k] >= 99;
          return enemies.some((o) => Math.abs(ci(o.x) - a) + Math.abs(cj(o.z) - c) <= 1);
        };
        const r = this.bfs(f, i, j, goal, danger);
        path = r && r.path;
        if (path && path.length && danger[path[0]] < 99) path = null;
      }
      if (!path && Math.random() < 0.35) {
        // Rien à faire : flâner vers une case libre et sûre (évite les face-à-face figés)
        const free = DIRS.map(([dx, dz]) => [i + dx, j + dz]).filter(([a, c]) => this.cell(a, c) === 0 && danger[a * NZ + c] >= 99 && !this.bombs.some((x) => x.i === a && x.j === c));
        if (free.length) { const [a, c] = free[Math.floor(Math.random() * free.length)]; path = [a * NZ + c]; }
      }
    }
    if (path && path.length) {
      const n = path[0];
      const ti = Math.floor(n / NZ), tj = n % NZ;
      this.steer(b, f.x, f.z, cx(ti) + rand(-1, 1) * lvl.err * 0.15, cz(tj), 0.05);
    } else {
      this.steer(b, f.x, f.z, cx(i), cz(j), 0.08);
    }
  }
}
