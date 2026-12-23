// Objets de décor et accessoires partagés : couronne géante, caisses dorées,
// bombes de pièces, coffres, textures procédurales.
import * as THREE from 'three';
import { TAU, nativeRandom } from '../engine/util.js';
import { floorMaterial, stoneMaterial, rockMaterial, radialMaterial } from '../engine/materials.js';

const goldMat = () => new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.22 });

export function decorCrown(scale = 3.2) {
  const g = new THREE.Group();
  const gold = goldMat();
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.55, 32, 1, true), gold);
  band.material.side = THREE.DoubleSide;
  g.add(band);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.7, 6), gold);
    spike.position.set(Math.cos(a) * 0.95, 0.6, Math.sin(a) * 0.95);
    g.add(spike);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), new THREE.MeshStandardMaterial({ color: ['#ff3a6a', '#3ad1ff', '#5aff7a', '#b46bff'][i % 4], metalness: 0.2, roughness: 0.1, emissive: ['#5a0018', '#003a5a', '#004a10', '#2a0a5a'][i % 4] }));
    gem.position.set(Math.cos(a) * 1.02, 0, Math.sin(a) * 1.02);
    g.add(gem);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), gold);
    ball.position.set(Math.cos(a) * 0.95, 0.98, Math.sin(a) * 0.95);
    g.add(ball);
  }
  g.scale.setScalar(scale);
  g.rotation.x = 0.25;
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

function canvasTex(w, h, draw, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat !== 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}

let crateTex = null;
export function getCrateTexture() {
  if (crateTex) return crateTex;
  crateTex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#b8742c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i % 2 ? '#c98638' : '#ae6a26';
      g.fillRect(0, i * 32, w, 30);
    }
    g.strokeStyle = '#6a3a14'; g.lineWidth = 3;
    for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(0, i * 32); g.lineTo(w, i * 32); g.stroke(); }
    g.fillStyle = '#ffd24a';
    g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14); g.fillRect(0, 0, 14, h); g.fillRect(w - 14, 0, 14, h);
    g.save(); g.translate(w / 2, h / 2); g.rotate(Math.PI / 4); g.fillRect(-90, -7, 180, 14); g.restore();
    g.fillStyle = '#fff2a8';
    for (const [x, y] of [[7, 7], [w - 7, 7], [7, h - 7], [w - 7, h - 7]]) { g.beginPath(); g.arc(x, y, 4, 0, TAU); g.fill(); }
  });
  crateTex.userData.shared = true;
  return crateTex;
}

const crateGeo = new THREE.BoxGeometry(0.9, 0.9, 0.9);
crateGeo.userData.shared = true;
export function makeCrate() {
  const mat = new THREE.MeshStandardMaterial({ map: getCrateTexture(), roughness: 0.45, metalness: 0.35 });
  const m = new THREE.Mesh(crateGeo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function makeBomb() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14), new THREE.MeshStandardMaterial({ color: 0x2a2038, metalness: 0.4, roughness: 0.35 }));
  body.castShadow = true;
  g.add(body);
  // Pièce d'or frappée sur la bombe
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 16), goldMat());
  coin.rotation.x = Math.PI / 2;
  coin.position.z = 0.4;
  g.add(coin);
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.25, 6), new THREE.MeshStandardMaterial({ color: 0xc9a27a }));
  fuse.position.y = 0.5;
  g.add(fuse);
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe066 }));
  spark.position.y = 0.66;
  g.add(spark);
  g.userData.body = body;
  g.userData.spark = spark;
  return g;
}

export function marbleTexture(a = '#fff3dc', b = '#f2dcc0', gold = '#e8b84a', tiles = 8) {
  return canvasTex(512, 512, (g, w, h) => {
    const s = w / tiles;
    for (let i = 0; i < tiles; i++) for (let j = 0; j < tiles; j++) {
      g.fillStyle = (i + j) % 2 ? a : b;
      g.fillRect(i * s, j * s, s, s);
      g.globalAlpha = 0.12;
      g.strokeStyle = '#9a7a6a';
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        g.moveTo(i * s + nativeRandom() * s, j * s);
        g.bezierCurveTo(i * s + nativeRandom() * s, j * s + s * 0.3, i * s + nativeRandom() * s, j * s + s * 0.7, i * s + nativeRandom() * s, j * s + s);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    g.strokeStyle = gold; g.lineWidth = 3;
    for (let i = 0; i <= tiles; i++) {
      g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.stroke();
      g.beginPath(); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke();
    }
  });
}

// Coffre au trésor (décor des buts).
export function makeChest(color = '#c0392b') {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  const gold = goldMat();
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 1.3), wood);
  base.position.y = 0.55;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 2.2, 16, 1, false, 0, Math.PI), wood);
  lid.rotation.z = Math.PI / 2;
  lid.position.y = 1.1;
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0, -0.65);
  lid.position.z = 0.65;
  lidPivot.add(lid);
  lidPivot.position.y = 0;
  const bands = [-0.8, 0.8].map((x) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.14, 1.34), gold);
    b.position.set(x, 0.55, 0);
    return b;
  });
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.36, 0.12), gold);
  lock.position.set(0, 0.95, 0.68);
  const pile = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 10, 0, TAU, 0, Math.PI / 2), gold);
  pile.scale.set(1.05, 0.45, 0.6);
  pile.position.y = 1.1;
  g.add(base, lidPivot, ...bands, lock, pile);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.userData.lid = lidPivot;
  return g;
}

export function makePillar(h = 2.4, r = 0.35) {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0xf3e6d0, roughness: 0.6 });
  const gold = goldMat();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, h, 12), stone);
  shaft.position.y = h / 2;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(r * 2.8, 0.25, r * 2.8), gold);
  cap.position.y = h + 0.12;
  const foot = new THREE.Mesh(new THREE.BoxGeometry(r * 2.8, 0.25, r * 2.8), gold);
  foot.position.y = 0.12;
  const orb = new THREE.Mesh(new THREE.SphereGeometry(r * 0.9, 16, 12), gold);
  orb.position.y = h + 0.25 + r * 0.9;
  g.add(shaft, cap, foot, orb);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// Cour rectangulaire flottante : sol texturé, socle rocheux, murets dorés.
export function makeCourt(group, W, D, { a = '#ffd2a6', b = '#f4b98e', line = '#c9862a', tiles = 9, walls = true, wallH = 0.6, side = 0xc99a7a, rock = 0xb07a5a } = {}) {
  const top = tiles > 1 ? floorMaterial({ a, b, line, tiles, rx: 2, ry: (2 * D) / W }) : new THREE.MeshStandardMaterial({ color: a, roughness: 0.5 });
  const sideMat = stoneMaterial('#' + new THREE.Color(side).getHexString(), Math.max(2, Math.round(W / 2)), 1);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(2 * W + 1.4, 1.2, 2 * D + 1.4), [sideMat, sideMat, top, sideMat, sideMat, sideMat]);
  floor.position.y = -0.6;
  floor.receiveShadow = true;
  group.add(floor);
  const under = new THREE.Mesh(new THREE.ConeGeometry(W * 1.05, 7, 8, 2), rockMaterial('#' + new THREE.Color(rock).getHexString()));
  under.rotation.x = Math.PI;
  under.scale.z = D / W;
  under.position.y = -4.7;
  group.add(under);
  if (walls) {
    const railMat = new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.25 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xf6e2cc, roughness: 0.55 });
    const wall = (x, z, w, d) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), stoneMat);
      m.position.set(x, wallH / 2, z);
      m.castShadow = m.receiveShadow = true;
      const r = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.12, d + 0.04), railMat);
      r.position.set(x, wallH + 0.02, z);
      group.add(m, r);
    };
    wall(0, -D - 0.55, 2 * W + 1.4, 0.3);
    wall(0, D + 0.55, 2 * W + 1.4, 0.3);
    wall(-W - 0.55, 0, 0.3, 2 * D + 0.8);
    wall(W + 0.55, 0, 0.3, 2 * D + 0.8);
    for (const [x, z] of [[-W - 0.55, -D - 0.55], [W + 0.55, -D - 0.55], [-W - 0.55, D + 0.55], [W + 0.55, D + 0.55]]) {
      const p = makePillar(1.6, 0.32);
      p.position.set(x, 0, z);
      group.add(p);
    }
  }
  return floor;
}

// Contrainte rectangulaire simple pour les combattants.
export function clampRect(f, W, D) {
  const r = f.radius * 0.8;
  if (f.x < -W + r) { f.x = -W + r; f.kx = Math.abs(f.kx) * 0.3; }
  if (f.x > W - r) { f.x = W - r; f.kx = -Math.abs(f.kx) * 0.3; }
  if (f.z < -D + r) { f.z = -D + r; f.kz = Math.abs(f.kz) * 0.3; }
  if (f.z > D - r) { f.z = D - r; f.kz = -Math.abs(f.kz) * 0.3; }
}

export const SHARED_GOLD = new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.22 });
SHARED_GOLD.userData.shared = true;
// Pièces à ramasser : l'or pur reflète le décor et vire au brun sur une face
// plate. Celui-ci garde sa couleur vive sous tous les angles.
export const SHARED_COIN = new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: 0.35, roughness: 0.3, emissive: 0xffa200, emissiveIntensity: 0.6 });
SHARED_COIN.userData.shared = true;
