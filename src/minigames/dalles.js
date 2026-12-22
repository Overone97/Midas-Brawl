// Mini-jeu « Dalles d'Or » (famille Pousse-pousse) : un plateau hexagonal dont
// les dalles se changent en or puis tombent dans la mer d'or. On charge pour
// pousser les autres dans le vide ; le dernier debout gagne.
import { floorMaterial, stoneMaterial, rockMaterial, radialMaterial } from '../engine/materials.js';
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop, seaHeight } from '../engine/backdrop.js';
import { decorCrown } from './decor.js';
import { sfx } from '../audio/audio.js';
import { rand, pick, angleDiff, clamp } from '../engine/util.js';

const S = 0.95; // rayon d'une dalle
const SQ3 = Math.sqrt(3);
const H = 3.2;

function axialToXZ(q, r) { return [S * 1.5 * q, S * SQ3 * (r + q / 2)]; }
function xzToAxial(x, z) {
  const q = (2 / 3 * x) / S;
  const r = (-1 / 3 * x + SQ3 / 3 * z) / S;
  let rx = Math.round(q), rz = Math.round(r), ry = Math.round(-q - r);
  const dx = Math.abs(rx - q), dz = Math.abs(rz - r), dy = Math.abs(ry + q + r);
  if (dx > dy && dx > dz) rx = -ry - rz; else if (dy <= dz) rz = -rx - ry;
  return [rx, rz];
}

export class Dalles extends MiniGame {
  static meta = {
    id: 'dalles', name: 'Dalles d\'Or', family: 'pousse', world: 'plaine', duration: 75, calmStart: 6,
    rule: 'Pousse tes rivaux hors du plateau : les dalles dorées vont tomber !',
    controls: { action: 'Pousser', jump: 'Sauter' },
    tips: ['Approche-toi et pousse', 'Les dalles qui brillent vont tomber', 'Saute pour esquiver'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'plaine');
    this.crown = decorCrown();
    this.crown.position.set(0, -2.5, -24);
    this.group.add(this.crown);
    const N = this.variant ? 4 : 5;
    this.tiles = [];
    this.map = new Map();
    for (let q = -N; q <= N; q++) {
      for (let r = Math.max(-N, -q - N); r <= Math.min(N, -q + N); r++) {
        const ring = (Math.abs(q) + Math.abs(r) + Math.abs(-q - r)) / 2;
        const [x, z] = axialToXZ(q, r);
        const t = { q, r, x, z, ring, state: 0, t: 0, y: 0, vy: 0, rot: 0, mesh: null, idx: this.tiles.length };
        this.tiles.push(t);
        this.map.set(q + ',' + r, t);
      }
    }
    const geo = new THREE.CylinderGeometry(S * 0.965, S * 0.9, H, 6, 1);
    geo.rotateY(Math.PI / 6);
    geo.translate(0, -H / 2, 0);
    const top = floorMaterial({ a: '#ffffff', b: '#ffffff', line: '#c8c0b8', tiles: 1 });
    const side = stoneMaterial('#9a6a5a', 1, 0.6);
    this.inst = new THREE.InstancedMesh(geo, [side, top, side], this.tiles.length);
    this.inst.castShadow = true;
    this.inst.receiveShadow = true;
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    const palette = ['#ffe3a6', '#7fd8c8', '#ffbfa8', '#a9b8ff', '#fff0c8'];
    for (const t of this.tiles) {
      m.makeTranslation(t.x, 0, t.z);
      this.inst.setMatrixAt(t.idx, m);
      c.set(palette[t.ring % palette.length]);
      if (t.ring === 0) c.set('#ffd86b');
      this.inst.setColorAt(t.idx, c);
    }
    this.group.add(this.inst);
    // Dalles dorées (alerte puis chute) : meshes individuels en or.
    this.goldGeo = geo;
    this.goldMat = new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.22, emissive: 0x6a3a00, emissiveIntensity: 0.0 });
    this.nextCrumble = this.variant ? 3.5 : 6;
    this.crumbled = 0;
  }

  spawn() {
    const n = this.fighters.length;
    this.fighters.forEach((f, i) => {
      const a = (i / n) * Math.PI * 2 + Math.PI / 4;
      const d = 3.2;
      f.reset(Math.cos(a) * d, Math.sin(a) * d, Math.atan2(-Math.cos(a), -Math.sin(a)));
    });
  }

  camera() {
    return { pos: new THREE.Vector3(0, 15.5, 16.5), look: new THREE.Vector3(0, -1.2, 0.6) };
  }

  tileAt(x, z) {
    const [q, r] = xzToAxial(x, z);
    return this.map.get(q + ',' + r);
  }

  isGround(x, z) {
    const t = this.tileAt(x, z);
    return !!t && t.state < 2;
  }

  safeAt(x, z) {
    const t = this.tileAt(x, z);
    return !!t && t.state === 0;
  }

  // Poussée : un coup d'épaule immédiat qui projette tout ennemi devant soi.
  onAction(f) {
    if (f.actCd > 0 || f.stun > 0) return;
    f.actCd = 0.5;
    this.shove(f, 1.95, 1.0, this.variant ? 14 : 12);
  }

  get pushPower() { return this.variant ? 14 : 12.5; }

  // Choisit les prochaines dalles à tomber : surtout les bords, parfois un trou.
  crumble() {
    const solid = this.tiles.filter((t) => t.state === 0);
    const minLeft = 7;
    if (solid.length <= minLeft) return;
    const lateGame = this.time > 50;
    const count = this.time > 40 ? 3 : this.time > 20 ? 2 : 1;
    for (let k = 0; k < count; k++) {
      const pool = this.tiles.filter((t) => t.state === 0 && (lateGame || t.ring > 1));
      if (pool.length <= minLeft) return;
      const edge = pool.filter((t) => this.neighbors(t) < 6);
      let tile;
      if (Math.random() < 0.18 && pool.length > 20) tile = pick(pool);
      else {
        const maxRing = Math.max(...edge.map((t) => t.ring));
        const outer = edge.filter((t) => t.ring >= maxRing - 1);
        tile = pick(outer.length ? outer : edge.length ? edge : pool);
      }
      this.warn(tile);
    }
  }

  neighbors(t) {
    const dirs = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
    let n = 0;
    for (const [dq, dr] of dirs) {
      const o = this.map.get(t.q + dq + ',' + (t.r + dr));
      if (o && o.state === 0) n++;
    }
    return n;
  }

  warn(t) {
    t.state = 1;
    t.t = 0;
    const mesh = new THREE.Mesh(this.goldGeo, this.goldMat.clone());
    mesh.position.set(t.x, 0, t.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    t.mesh = mesh;
    const m = new THREE.Matrix4().makeScale(0, 0, 0);
    this.inst.setMatrixAt(t.idx, m);
    this.inst.instanceMatrix.needsUpdate = true;
    this.fx.glitter(t.x, 0.1, t.z, 4, 0.6);
    sfx.warn();
  }

  updateGame(dt) {
    if (this.state === 'play') {
      this.nextCrumble -= dt;
      if (this.nextCrumble <= 0) {
        const base = this.variant ? 0.75 : 1.15;
        this.nextCrumble = Math.max(0.45, base - this.time * 0.008);
        this.crumble();
      }
    }
    const warnDur = this.variant ? 1.15 : 1.6;
    for (const t of this.tiles) {
      if (t.state === 1) {
        t.t += dt;
        const k = t.t / warnDur;
        t.mesh.position.x = t.x + Math.sin(t.t * 60) * 0.04 * k;
        t.mesh.material.emissiveIntensity = 0.3 + Math.sin(t.t * 18) * 0.3 * k;
        if (t.t >= warnDur) { t.state = 2; t.vy = 0; t.t = 0; t.spin = rand(-1, 1); sfx.crumble(); this.fx.dust(t.x, t.z, 4, 0); }
      } else if (t.state === 2) {
        t.t += dt;
        t.vy -= 20 * dt;
        t.y += t.vy * dt;
        t.mesh.position.y = t.y;
        t.mesh.rotation.x += t.spin * dt * 0.6;
        t.mesh.rotation.z += t.spin * dt * 0.4;
        if (t.y < -8.5) {
          t.state = 3;
          this.group.remove(t.mesh);
          t.mesh.material.dispose();
          t.mesh = null;
          if (Math.random() < 0.5) this.fx.sparkBurst(t.x, -6, t.z, 8, [1, 0.8, 0.3], 4, 0.6, 0.4);
        }
      }
    }
    // Chutes dans la mer d'or
    for (const f of this.fighters) {
      if (f.falling && f.alive && f.y < seaHeight(f.x, f.z, this.time) + 0.4) {
        this.fx.splash(f.x, seaHeight(f.x, f.z, this.time), f.z);
        sfx.splash();
        this.stage.addShake(0.4);
        // Le dernier à avoir poussé marque un point
        if (f.lastHitBy && this.time - f.lastHitT < 3 && f.lastHitBy.team !== f.team) f.lastHitBy.score++;
        this.eliminate(f, 'fall');
        f.vy = -1.5; f.vx *= 0.1; f.vz *= 0.1; f.kx = 0; f.kz = 0;
      }
      if (!f.alive && f.falling && f.y < -7.5) { f.vy = 0; f.y = -7.5; f.model.root.visible = false; }
    }
  }

  updateVisuals() {
    this.bd.update(this.vt);
    this.crown.rotation.y += 0.004;
  }

  hudInfo(f) {
    return { kind: 'ko', value: f.score };
  }

  rankScore(f) { return f.score; }

  // --- Bot ---
  botThink(f, b, lvl) {
    const enemies = this.fighters.filter((o) => o.alive && o.team !== f.team && !o.falling);
    let target = null;
    let best = Infinity;
    for (const o of enemies) {
      const d = Math.hypot(o.x - f.x, o.z - f.z) - (o.def.weight - 1) * 2;
      if (d < best) { best = d; target = o; }
    }
    // Esquive : un ennemi charge vers moi ?
    for (const o of enemies) {
      if (o.dashT > 0) {
        const d = Math.hypot(o.x - f.x, o.z - f.z);
        const ang = Math.abs(angleDiff(o.facing, Math.atan2(f.x - o.x, f.z - o.z)));
        if (d < 2.8 && ang < 0.5 && Math.random() < lvl.dodge) b.jump = true;
      }
    }
    let gx = 0, gz = 0;
    if (target) {
      // Se placer entre le centre et la cible, puis charger vers l'extérieur.
      const tl = Math.hypot(target.x, target.z) || 1;
      const ox = target.x / tl, oz = target.z / tl;
      gx = target.x - ox * 1.6;
      gz = target.z - oz * 1.6;
      const d = Math.hypot(target.x - f.x, target.z - f.z);
      const aim = Math.atan2(target.x - f.x, target.z - f.z) + rand(-1, 1) * lvl.err * 0.6;
      const behind = Math.hypot(gx - f.x, gz - f.z) < 1.3 || d < 2.2;
      if (behind) { gx = target.x; gz = target.z; b.face = aim; } else b.face = null;
      if (d < 1.9 && Math.abs(angleDiff(f.facing, aim)) < 0.7 && f.actCd <= 0 && Math.random() < lvl.aggr * (this.time > 35 ? 0.9 : 0.55)) {
        const fx = f.x + Math.sin(aim) * 3, fz = f.z + Math.cos(aim) * 3;
        // Ne pas charger droit dans le vide
        if (this.safeAt(fx, fz) || lvl.err > 0.5) b.act = true;
      }
    } else {
      b.face = null;
    }
    // Choix de direction : on évalue 16 directions et on évite les dalles dangereuses.
    let bestDir = null;
    let bestScore = -Infinity;
    const want = Math.atan2(gx - f.x, gz - f.z);
    const distGoal = Math.hypot(gx - f.x, gz - f.z);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      let score = distGoal > 0.3 ? Math.cos(angleDiff(a, want)) * 1.2 : 0;
      for (const step of [0.7, 1.4, 2.1]) {
        const px = f.x + Math.sin(a) * step;
        const pz = f.z + Math.cos(a) * step;
        const t = this.tileAt(px, pz);
        if (!t || t.state >= 2) score -= 3 / step;
        else if (t.state === 1) score -= 1.2 / step;
      }
      score -= Math.hypot(f.x + Math.sin(a), f.z + Math.cos(a)) * 0.08;
      if (score > bestScore) { bestScore = score; bestDir = a; }
    }
    const here = this.tileAt(f.x, f.z);
    const stay = distGoal < 0.4 && here && here.state === 0;
    if (stay) { b.mx = 0; b.mz = 0; } else {
      b.mx = Math.sin(bestDir);
      b.mz = Math.cos(bestDir);
    }
    // Au-dessus d'un trou sous les pieds : sauter vers le sûr.
    if (here && here.state === 1 && here.t > 0.9 && Math.random() < lvl.dodge) b.jump = true;
    void clamp;
  }
}
