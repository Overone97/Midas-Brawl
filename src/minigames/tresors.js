// Trésors de L'Objet Volé : douze formes très différentes, déclinées en
// couleurs vives. Une forme + une couleur = un trésor.
import * as THREE from 'three';
import { TAU } from '../engine/util.js';
import { SHARED_GOLD } from './decor.js';

const shared = (g) => { g.userData.shared = true; return g; };
const lathe = (pts, n = 28) => shared(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n));
const extrude = (draw, depth = 0.24) => {
  const s = new THREE.Shape();
  draw(s);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 3, curveSegments: 20 });
  g.center();
  return shared(g);
};
const G = {
  ball: shared(new THREE.SphereGeometry(1, 22, 16)),
  cyl: shared(new THREE.CylinderGeometry(1, 1, 1, 24)),
  cone: shared(new THREE.ConeGeometry(1, 1, 20)),
  box: shared(new THREE.BoxGeometry(1, 1, 1)),
  gem: shared(new THREE.OctahedronGeometry(1)),
  band: shared(new THREE.CylinderGeometry(0.5, 0.44, 0.42, 28, 1, true)),
  torus: shared(new THREE.TorusGeometry(0.36, 0.09, 12, 32)),
  loop: shared(new THREE.TorusGeometry(0.23, 0.08, 12, 28)),
  handle: shared(new THREE.TorusGeometry(0.2, 0.05, 10, 24)),
  cup: lathe([[0, 0], [0.34, 0], [0.34, 0.08], [0.1, 0.16], [0.08, 0.42], [0.36, 0.56], [0.46, 1], [0.4, 1], [0.3, 0.62], [0, 0.52]]),
  bell: lathe([[0, 0.92], [0.16, 0.9], [0.28, 0.72], [0.32, 0.4], [0.5, 0.12], [0.5, 0.04], [0, 0.04]]),
  heart: extrude((s) => { s.moveTo(0, -0.5); s.bezierCurveTo(-0.75, 0, -0.55, 0.55, -0.25, 0.5); s.bezierCurveTo(-0.1, 0.5, 0, 0.38, 0, 0.26); s.bezierCurveTo(0, 0.38, 0.1, 0.5, 0.25, 0.5); s.bezierCurveTo(0.55, 0.55, 0.75, 0, 0, -0.5); }),
  star: extrude((s) => { for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + Math.PI / 2, r = i % 2 ? 0.25 : 0.56; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); }),
  moon: extrude((s) => { s.absarc(0, 0, 0.55, 0.9, TAU - 0.9, false); s.quadraticCurveTo(-0.22, 0, Math.cos(0.9) * 0.55, Math.sin(0.9) * 0.55); }),
  shield: extrude((s) => { s.moveTo(-0.44, 0.42); s.quadraticCurveTo(0, 0.6, 0.44, 0.42); s.quadraticCurveTo(0.46, -0.25, 0, -0.56); s.quadraticCurveTo(-0.46, -0.25, -0.44, 0.42); }, 0.16),
};
const P = (geo, mat, x, y, z, sx = 1, sy = sx, sz = sx, rz = 0, rx = 0) => ({ geo, mat, x, y, z, sx, sy, sz, rz, rx });
const C = 'c', O = 'or'; // couleur du trésor, ou or

export const SHAPES = [
  { name: 'la couronne', parts: [P(G.band, C, 0, 0.35, 0), ...[0, 1, 2, 3, 4, 5].flatMap((i) => { const a = (i / 6) * TAU; return [P(G.cone, C, Math.cos(a) * 0.47, 0.72, Math.sin(a) * 0.47, 0.13, 0.4, 0.13), P(G.ball, O, Math.cos(a) * 0.47, 0.94, Math.sin(a) * 0.47, 0.08)]; })] },
  { name: 'le diamant', parts: [P(G.gem, C, 0, 0.55, 0, 0.5, 0.58, 0.5)] },
  { name: 'la bague', parts: [P(G.torus, O, 0, 0.42, 0), P(G.gem, C, 0, 0.92, 0, 0.27)] },
  { name: 'la clé', parts: [P(G.loop, C, 0, 0.85, 0), P(G.box, C, 0, 0.32, 0, 0.13, 0.72, 0.13), P(G.box, C, 0.15, 0.06, 0, 0.24, 0.12, 0.12), P(G.box, C, 0.13, 0.27, 0, 0.2, 0.11, 0.12)] },
  { name: 'la coupe', parts: [P(G.cup, C, 0, 0, 0), P(G.handle, O, -0.47, 0.75, 0), P(G.handle, O, 0.47, 0.75, 0)] },
  { name: 'le cœur', parts: [P(G.heart, C, 0, 0.55, 0)] },
  { name: 'l\'étoile', parts: [P(G.star, C, 0, 0.55, 0)] },
  { name: 'l\'épée', parts: [P(G.box, C, 0, 0.74, 0, 0.26, 0.72, 0.1), P(G.cone, C, 0, 1.2, 0, 0.15, 0.22, 0.06), P(G.box, O, 0, 0.36, 0, 0.72, 0.13, 0.16), P(G.cyl, O, 0, 0.17, 0, 0.06, 0.28, 0.06), P(G.ball, O, 0, 0.02, 0, 0.1)] },
  { name: 'le bouclier', parts: [P(G.shield, C, 0, 0.55, 0), P(G.ball, O, 0, 0.58, 0.12, 0.16, 0.16, 0.1)] },
  { name: 'la potion', parts: [P(G.ball, C, 0, 0.38, 0, 0.4), P(G.cyl, C, 0, 0.78, 0, 0.13, 0.3, 0.13), P(G.cyl, O, 0, 0.97, 0, 0.17, 0.12, 0.17)] },
  { name: 'la cloche', parts: [P(G.bell, C, 0, 0.1, 0), P(G.ball, O, 0, 0.08, 0, 0.14), P(G.handle, O, 0, 1.08, 0, 0.6)] },
  { name: 'la lune', parts: [P(G.moon, C, 0.08, 0.55, 0)] },
];
export const COLORS = ['#ff2e44', '#2f7bff', '#25c455', '#a044ff', '#ff8a14', '#ff6fc4', '#27dfe6'];
const mats = COLORS.map((c) => { const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.28, metalness: 0.15, roughness: 0.28, side: THREE.DoubleSide }); m.userData.shared = true; return m; });

// Un trésor posé sur y = 0, haut d'environ une unité.
export function makeTreasure({ shape, color }) {
  const g = new THREE.Group();
  for (const p of SHAPES[shape].parts) {
    const m = new THREE.Mesh(p.geo, p.mat === C ? mats[color] : SHARED_GOLD);
    m.userData.sharedMat = true;
    m.position.set(p.x, p.y, p.z);
    m.scale.set(p.sx, p.sy, p.sz);
    m.castShadow = true;
    g.add(m);
  }
  return g;
}
