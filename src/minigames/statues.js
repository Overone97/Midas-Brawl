// Mini-jeu « Pluie de Statues » (famille Survie) : des statues d'or tombent
// du ciel. Leur ombre grandit avant l'impact : écarte-toi ! Ramasse les pièces
// pour départager les survivants.
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { makeCourt, clampRect, SHARED_GOLD, SHARED_COIN } from './decor.js';
import { sfx } from '../audio/audio.js';
import { rand, pick, TAU } from '../engine/util.js';

const W = 8.0, D = 5.8, HIT = 1.15, WARN = 1.25;
const shadowGeo = new THREE.CircleGeometry(1, 32);
shadowGeo.userData.shared = true;
const coinGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.08, 18);
coinGeo.rotateX(Math.PI / 2);
coinGeo.userData.shared = true;

// Trois silhouettes de statues : vase, buste, enclume.
const geoCache = new Map();
const G = (key, make) => {
  if (!geoCache.has(key)) { const g = make(); g.userData.shared = true; geoCache.set(key, g); }
  return geoCache.get(key);
};
function makeStatue(kind) {
  const g = new THREE.Group();
  let n = 0;
  const add = (geo0, y, sx = 1, sy = 1, sz = 1) => {
    const geo = G(kind + ':' + n++, () => geo0);
    const m = new THREE.Mesh(geo, SHARED_GOLD);
    m.userData.sharedMat = true;
    m.position.y = y; m.scale.set(sx, sy, sz);
    m.castShadow = true;
    g.add(m);
  };
  if (kind === 0) {
    add(new THREE.CylinderGeometry(0.5, 0.7, 0.3, 16), 0.15);
    add(new THREE.SphereGeometry(0.75, 18, 14), 0.95, 1, 1.1, 1);
    add(new THREE.CylinderGeometry(0.3, 0.45, 0.6, 16), 1.9);
  } else if (kind === 1) {
    add(new THREE.BoxGeometry(1.4, 0.4, 1.4), 0.2);
    add(new THREE.CylinderGeometry(0.45, 0.6, 0.9, 12), 0.85);
    add(new THREE.SphereGeometry(0.5, 16, 12), 1.65);
  } else {
    add(new THREE.BoxGeometry(1.5, 0.5, 0.9), 0.25);
    add(new THREE.BoxGeometry(0.7, 0.5, 0.6), 0.7);
    add(new THREE.BoxGeometry(1.9, 0.45, 1.0), 1.15);
  }
  return g;
}

export class Statues extends MiniGame {
  static meta = {
    id: 'statues', name: 'Pluie de Statues', family: 'survie', world: 'temple', duration: 75,
    rule: 'Des statues d\'or tombent du ciel : esquive leurs ombres ! Les pièces départagent les survivants.',
    controls: { action: 'Bousculer', jump: 'Sauter' },
    tips: ['Une ombre qui rougit va tomber', 'Plus le temps passe, plus il en tombe'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'temple');
    makeCourt(this.group, W, D, { a: '#e6dcff', b: '#d6c8f6', line: '#c9a23a' });
    this.drops = [];
    this.coins = [];
    this.dropT = 1.2;
    this.coinT = 1;
  }

  spawn() {
    const pts = [[-4, -2.5], [4, -2.5], [-4, 2.5], [4, 2.5]];
    this.fighters.forEach((f, i) => { f.reset(pts[i][0], pts[i][1], 0); f.score = 0; });
  }

  camera() { return { pos: new THREE.Vector3(0, 17, 15), look: new THREE.Vector3(0, -1, 0.8) }; }
  constrain(f) {
    clampRect(f, W, D);
    for (const d of this.drops) if (d.landed) {
      const dx = f.x - d.x, dz = f.z - d.z, l = Math.hypot(dx, dz), m = 0.9 + f.radius * 0.6;
      if (l < m && l > 1e-4) { f.x = d.x + (dx / l) * m; f.z = d.z + (dz / l) * m; }
    }
  }

  onAction(f) {
    if (f.actCd > 0 || f.stun > 0) return;
    f.actCd = 0.6;
    this.shove(f, 1.8, 1.0, 9.5);
  }

  addDrop(x, z, warn = WARN) {
    const sh = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ color: 0x2a1530, transparent: true, opacity: 0, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(x, 0.03, z);
    const st = makeStatue(Math.floor(rand(0, 3)));
    st.position.set(x, 16, z);
    st.rotation.y = rand(0, TAU);
    this.group.add(sh, st);
    this.drops.push({ x, z, t: 0, warn, sh, st, y: 16, landed: false, life: 0 });
  }

  updateGame(dt) {
    if (this.state === 'play') {
      const k = Math.min(1, this.time / 60);
      this.dropT -= dt;
      if (this.dropT <= 0) {
        this.dropT = (this.variant ? 0.75 : 1.0) - k * 0.55;
        const alive = this.fighters.filter((f) => f.alive);
        if (Math.random() < 0.45 && alive.length) {
          // Vise quelqu'un, avec un petit décalage
          const f = pick(alive);
          this.addDrop(Math.max(-W + 1, Math.min(W - 1, f.x + f.vx * 0.5 + rand(-0.8, 0.8))), Math.max(-D + 1, Math.min(D - 1, f.z + f.vz * 0.5 + rand(-0.8, 0.8))));
        } else if (this.time > 20 && Math.random() < 0.18) {
          // Ligne de statues
          const z = rand(-D + 1, D - 1);
          for (let x = -W + 1.2; x < W; x += 2.6) this.addDrop(x, z, WARN + 0.25);
        } else this.addDrop(rand(-W + 1, W - 1), rand(-D + 1, D - 1));
      }
      this.coinT -= dt;
      if (this.coinT <= 0 && this.coins.length < 6) {
        this.coinT = 1.6;
        const m = new THREE.Mesh(coinGeo, SHARED_COIN);
        m.userData.sharedMat = true;
        m.castShadow = true;
        const c = { x: rand(-W + 0.8, W - 0.8), z: rand(-D + 0.8, D - 0.8), mesh: m, age: 0 };
        this.group.add(m);
        this.coins.push(c);
      }
    }
    for (const d of this.drops) {
      d.t += dt;
      if (!d.landed) {
        const k = Math.min(1, d.t / d.warn);
        d.sh.scale.setScalar(0.3 + k * 0.85);
        d.sh.material.opacity = 0.15 + k * 0.4;
        if (k > 0.75) d.sh.material.color.set(0x8a1030);
        const fallStart = d.warn - 0.35;
        if (d.t > fallStart) d.y = 16 * (1 - Math.min(1, (d.t - fallStart) / 0.35) ** 2);
        if (d.t >= d.warn) {
          d.landed = true; d.y = 0;
          sfx.crash();
          this.stage.addShake(0.25);
          this.fx.dust(d.x, d.z, 12);
          this.fx.ring(d.x, 0.1, d.z, 0xffe08a, 1.8, 0.3);
          for (const f of this.fighters) {
            if (!f.alive || f.y > 1.2) continue;
            if (Math.hypot(f.x - d.x, f.z - d.z) < HIT) {
              this.eliminate(f, 'ko');
              f.statue = true;
              f.y = 0;
            }
          }
        }
      } else {
        d.life += dt;
        if (d.life > 1.6) { d.y -= dt * 3; d.sh.material.opacity *= 0.9; }
        if (d.life > 2.4) d.dead = true;
      }
      d.st.position.y = d.y;
    }
    this.drops = this.drops.filter((d) => { if (d.dead) { this.group.remove(d.sh, d.st); d.sh.material.dispose(); } return !d.dead; });
    for (const c of this.coins) {
      c.age += dt;
      c.mesh.position.set(c.x, 0.4 + Math.sin(c.age * 4) * 0.08, c.z);
      c.mesh.rotation.y = c.age * 3;
      if (this.state !== 'play') continue;
      for (const f of this.fighters) if (f.alive && Math.hypot(f.x - c.x, f.z - c.z) < 0.8) {
        f.score++; c.dead = true; sfx.coin(f.score);
        this.fx.sparkBurst(c.x, 0.6, c.z, 8, [1, 0.85, 0.35], 3, 0.35, 0.3);
        break;
      }
    }
    this.coins = this.coins.filter((c) => { if (c.dead) this.group.remove(c.mesh); return !c.dead; });
  }

  updateVisuals() { this.bd.update(this.vt); }
  hudInfo(f) { return { kind: 'coins', value: f.score + ' pièces' }; }

  botThink(f, b, lvl) {
    b.face = null;
    // Danger : ombres proches qui vont bientôt tomber
    let ax = 0, az = 0, danger = false;
    for (const d of this.drops) {
      if (d.landed) continue;
      const dx = f.x - d.x, dz = f.z - d.z, l = Math.hypot(dx, dz);
      if (l < HIT + 1.0 && Math.random() < 0.35 + lvl.dodge) {
        const w = (HIT + 1.0 - l) * (1 + d.t / d.warn);
        ax += (dx / (l || 1)) * w; az += (dz / (l || 1)) * w;
        if (l < 0.05) { ax += rand(-1, 1); az += rand(-1, 1); }
        danger = true;
      }
    }
    if (danger) {
      ax -= f.x * 0.08; az -= f.z * 0.08;
      const l = Math.hypot(ax, az) || 1;
      b.mx = ax / l; b.mz = az / l;
      return;
    }
    let best = null, bd = Infinity;
    for (const c of this.coins) { const d = Math.hypot(c.x - f.x, c.z - f.z); if (d < bd) { bd = d; best = c; } }
    if (best) this.steer(b, f.x, f.z, best.x + rand(-1, 1) * lvl.err * 0.5, best.z + rand(-1, 1) * lvl.err * 0.5, 0.1);
    else this.steer(b, f.x, f.z, 0, 0, 1);
  }
}
