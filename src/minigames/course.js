// Mini-jeu « Course du Trésor » (famille Course et collecte) : trois tours de
// piste autour de l'île. Turbo, tonneaux dorés qui roulent, plaques d'accélération.
import { floorMaterial, stoneMaterial, rockMaterial, radialMaterial } from '../engine/materials.js';
import * as THREE from 'three';
import { MiniGame } from './base.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { SHARED_GOLD } from './decor.js';
import { sfx } from '../audio/audio.js';
import { rand, TAU, clamp, angleDiff } from '../engine/util.js';

const A = 5.2; // demi-longueur des lignes droites
const R = 5.4; // rayon des virages
const HW = 1.9; // demi-largeur de piste
const L = 4 * A + 2 * Math.PI * R;
let LAPS = 3;

// Point de la ligne médiane à l'abscisse s (avec décalage latéral lat, positif vers l'extérieur).
function pointAt(s, lat = 0) {
  s = ((s % L) + L) % L;
  const arc = Math.PI * R;
  if (s < 2 * A) return { x: -A + s, z: R + lat, tx: 1, tz: 0 };
  s -= 2 * A;
  if (s < arc) { const a = Math.PI / 2 - s / R; return { x: A + Math.cos(a) * (R + lat), z: Math.sin(a) * (R + lat), tx: Math.sin(a), tz: -Math.cos(a) }; }
  s -= arc;
  if (s < 2 * A) return { x: A - s, z: -R - lat, tx: -1, tz: 0 };
  s -= 2 * A;
  const a = -Math.PI / 2 - s / R;
  return { x: -A + Math.cos(a) * (R + lat), z: Math.sin(a) * (R + lat), tx: Math.sin(a), tz: -Math.cos(a) };
}

// Projection d'un point sur la piste : abscisse s et écart latéral.
function project(x, z) {
  const arc = Math.PI * R;
  if (x >= -A && x <= A) {
    if (z >= 0) return { s: x + A, lat: z - R };
    return { s: 2 * A + arc + (A - x), lat: -z - R };
  }
  if (x > A) {
    const a = Math.atan2(z, x - A);
    return { s: 2 * A + (Math.PI / 2 - a) * R, lat: Math.hypot(x - A, z) - R };
  }
  let a = Math.atan2(z, x + A);
  let t = -Math.PI / 2 - a;
  if (t < 0) t += TAU;
  return { s: 4 * A + arc + t * R, lat: Math.hypot(x + A, z) - R };
}

function stadiumShape(r, w) {
  const sh = new THREE.Shape();
  sh.moveTo(-A, -(r));
  sh.lineTo(A, -r);
  sh.absarc(A, 0, r, -Math.PI / 2, Math.PI / 2, false);
  sh.lineTo(-A, r);
  sh.absarc(-A, 0, r, Math.PI / 2, Math.PI * 1.5, false);
  void w;
  return sh;
}

export class Course extends MiniGame {
  static meta = {
    id: 'course', name: 'Course du Trésor', family: 'collecte', world: 'plaine', duration: 95,
    rule: 'Trois tours de piste : sers-toi du turbo et saute par-dessus les tonneaux d\'or !',
    controls: { action: 'Turbo', jump: 'Sauter' },
    tips: ['Le sable ralentit', 'Les flèches dorées accélèrent'],
  };

  build() {
    this.bd = buildBackdrop(this.stage, 'plaine', { islands: [[-24, -4, -12], [24, -4, -12], [0, -6, -26]] });
    // Île de sable
    const sand = new THREE.Mesh(new THREE.ExtrudeGeometry(stadiumShape(R + HW + 2.4), { depth: 1.2, bevelEnabled: true, bevelSize: 0.4, bevelThickness: 0.3, bevelSegments: 2 }), new THREE.MeshStandardMaterial({ color: 0xf2cf86, roughness: 0.95 }));
    sand.rotation.x = Math.PI / 2;
    sand.position.y = -0.33; // le biseau dépasse : le dessus reste sous la piste
    sand.receiveShadow = true;
    this.group.add(sand);
    // Piste
    const outer = stadiumShape(R + HW);
    const hole = stadiumShape(R - HW);
    outer.holes.push(new THREE.Path(hole.getPoints(48)));
    const track = new THREE.Mesh(new THREE.ShapeGeometry(outer, 48), floorMaterial({ a: '#d8664a', b: '#cc5a42', line: '#f2d08a', tiles: 4, rx: 0.3, ry: 0.3 }));
    track.rotation.x = -Math.PI / 2;
    track.position.y = 0.03;
    track.receiveShadow = true;
    this.group.add(track);
    // Bordures dorées
    for (const r of [R + HW, R - HW]) {
      const pts = stadiumShape(r).getPoints(64).map((p) => new THREE.Vector3(p.x, 0.09, p.y));
      const line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, 0.1, 6, true), SHARED_GOLD);
      line.userData.sharedMat = true;
      this.group.add(line);
    }
    // Ligne d'arrivée en damier
    const c = document.createElement('canvas'); c.width = 64; c.height = 16;
    const g = c.getContext('2d');
    for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#222' : '#fff'; g.fillRect(i * 4, j * 4, 4, 4); }
    const tex = new THREE.CanvasTexture(c); tex.magFilter = THREE.NearestFilter;
    const finish = new THREE.Mesh(new THREE.PlaneGeometry(0.8, HW * 2), new THREE.MeshStandardMaterial({ map: tex }));
    finish.rotation.x = -Math.PI / 2;
    finish.rotation.z = Math.PI / 2;
    finish.position.set(-A, 0.05, R);
    this.group.add(finish);
    // Arche d'arrivée
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 3, 10), SHARED_GOLD);
      p.position.set(-A, 1.5, R + s * (HW + 0.3));
      p.userData.sharedMat = true;
      this.group.add(p);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, HW * 2 + 0.9), new THREE.MeshStandardMaterial({ color: 0xff4d6d }));
    bar.position.set(-A, 3, R);
    this.group.add(bar);
    // Plaques d'accélération
    this.pads = [];
    for (const s of [A * 0.9, 2 * A + Math.PI * R + A * 1.1]) {
      const p = pointAt(s, 0);
      const g = new THREE.Group();
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.4, 3), new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xff9a00, emissiveIntensity: 0.8 }));
      m.rotation.x = -Math.PI / 2;
      m.scale.z = 0.08;
      g.add(m);
      g.position.set(p.x, 0.08, p.z);
      g.rotation.y = Math.atan2(p.tx, p.tz) + Math.PI;
      this.group.add(g);
      this.pads.push({ x: p.x, z: p.z, mesh: m });
    }
    // Tonneaux dorés qui roulent en travers de la piste
    this.barrels = [];
    const bGeo = new THREE.CylinderGeometry(0.55, 0.55, 1.0, 16);
    for (const [s, ph] of [[A * 1.5, 0], [2 * A + Math.PI * R * 0.5, 1.5], [2 * A + Math.PI * R + A * 0.5, 3], [4 * A + Math.PI * R * 1.5, 4.5]]) {
      const m = new THREE.Mesh(bGeo, SHARED_GOLD);
      m.userData.sharedMat = true;
      m.castShadow = true;
      this.group.add(m);
      this.barrels.push({ s, ph, mesh: m, x: 0, z: 0 });
    }
    this.finished = 0;
    LAPS = this.variant ? 4 : 3;
  }

  spawn() {
    this.fighters.forEach((f, i) => {
      const p = pointAt(L - 1.2 - (i % 2) * 1.3, -1.2 + i * 0.8);
      f.reset(p.x, p.z, Math.PI / 2);
      f.prog = -1.2 - (i % 2) * 1.3;
      f.lastS = project(f.x, f.z).s;
      f.finishT = 0;
      f.boost = 0;
      f.lap = 0;
    });
  }

  camera() { return { pos: new THREE.Vector3(0, 22, 18), look: new THREE.Vector3(0, -1.2, 0.6) }; }

  constrain(f) {
    f.x = clamp(f.x, -A - R - HW - 2, A + R + HW + 2);
    f.z = clamp(f.z, -R - HW - 2, R + HW + 2);
  }

  speedMul(f) {
    const off = Math.abs(project(f.x, f.z).lat) > HW;
    return (off ? 0.5 : 1.08) * (f.boost > 0 ? 1.6 : 1) * (f.finishT ? 0.5 : 1);
  }

  onAction(f) {
    if (f.actCd > 0) return;
    f.actCd = 3;
    f.boost = 0.9;
    sfx.dash();
    this.fx.ring(f.x, 0.1, f.z, 0xffe08a, 1.5, 0.3);
  }

  aliveSides() { return new Set(this.fighters.map((f) => f.team)); }

  updateGame(dt) {
    // Tonneaux
    for (const b of this.barrels) {
      const lat = Math.sin(this.vtime() * 1.3 + b.ph) * (HW - 0.4);
      const p = pointAt(b.s, lat);
      b.x = p.x; b.z = p.z;
      b.mesh.position.set(p.x, 0.55, p.z);
      b.mesh.rotation.order = 'YXZ';
      b.mesh.rotation.y = Math.atan2(p.tx, p.tz);
      b.mesh.rotation.x = Math.PI / 2;
      b.mesh.rotation.z = lat * 2;
      if (this.state !== 'play') continue;
      for (const f of this.fighters) {
        if (f.y > 0.7 || f.stun > 0) continue;
        const d = Math.hypot(f.x - b.x, f.z - b.z);
        if (d < 1.05) this.knock(f, (f.x - b.x) / (d || 1), (f.z - b.z) / (d || 1), 9, 0.55);
      }
    }
    for (const f of this.fighters) {
      f.boost = Math.max(0, f.boost - dt);
      for (const p of this.pads) if (Math.hypot(f.x - p.x, f.z - p.z) < 1 && f.boost < 0.3) { f.boost = 0.8; sfx.dash(); }
      if (f.boost > 0 && Math.random() < 0.5) this.fx.dust(f.x, f.z, 1);
      const pr = project(f.x, f.z);
      let ds = pr.s - f.lastS;
      if (ds < -L / 2) ds += L;
      if (ds > L / 2) ds -= L;
      f.lastS = pr.s;
      if (this.state !== 'play' || f.finishT) continue;
      f.prog += ds;
      const lap = Math.floor(f.prog / L);
      if (lap > f.lap && lap < LAPS) { f.lap = lap; if (!f.isBot) this.events.push({ type: 'msg', text: f.def.name + ' : tour ' + (lap + 1) + ' / ' + LAPS, color: f.color }); sfx.point(); }
      if (f.prog >= LAPS * L) {
        f.finishT = this.time;
        this.finished++;
        f.score = 1;
        sfx.fanfare();
        this.fx.coinBurst(f.x, 1, f.z, 30, 8, 0);
        this.events.push({ type: 'msg', text: f.def.name + ' franchit l\'arrivée ' + ['en premier', 'en deuxième', 'en troisième', 'en dernier'][this.finished - 1] + ' !', color: f.color });
        if (this.finished === 1) this.duration = Math.min(this.duration, this.time + 9);
        if (this.finished === this.fighters.length) this.duration = this.time;
      }
    }
  }

  vtime() { return this.time; }
  updateVisuals() { this.bd.update(this.vt); for (const p of this.pads) p.mesh.material.emissiveIntensity = 0.5 + Math.sin(this.vt * 8) * 0.4; }

  rankScore(f) {
    return f.finishT ? 100 + (200 - f.finishT) : Math.max(0, f.prog) / L;
  }

  hudInfo(f) {
    if (f.finishT) return { kind: 'coins', value: 'Arrivé !' };
    return { kind: 'coins', value: 'Tour ' + Math.min(LAPS, Math.max(1, f.lap + 1)) + ' / ' + LAPS };
  }

  botThink(f, b, lvl) {
    const pr = project(f.x, f.z);
    const look = 2.6 + (f.boost > 0 ? 1.5 : 0);
    let lane = (f.slot - 1.5) * 0.5;
    // Éviter les tonneaux devant
    for (const br of this.barrels) {
      const bp = project(br.x, br.z);
      let ahead = bp.s - pr.s;
      if (ahead < 0) ahead += L;
      if (ahead > 0 && ahead < 4) {
        lane = bp.lat > 0 ? -1.2 : 1.2;
        if (ahead < 1.3 && Math.abs(bp.lat - pr.lat) < 0.9 && Math.random() < lvl.dodge) b.jump = true;
      }
    }
    const t = pointAt(pr.s + look, lane + rand(-1, 1) * lvl.err * 0.6);
    this.steer(b, f.x, f.z, t.x, t.z, 0);
    const straight = Math.abs(t.tx) > 0.95;
    if (f.actCd <= 0 && (straight || lvl.err < 0.2) && Math.random() < lvl.aggr) b.act = true;
    void angleDiff;
  }
}
