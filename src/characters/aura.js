// Aura des tenues légendaires : petits objets qui vivent autour du perso.
// Purement visuel et sans hasard ; trois appels de dessin au plus par perso.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const { sin, cos, PI } = Math, TAU = PI * 2;
const O = new THREE.Object3D(), C = new THREE.Color();
const geos = {};
const shared = (k, make) => geos[k] || ((geos[k] = make()).userData.shared = true, geos[k]);
function paint(g, f) {
  const p = g.attributes.position, a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { C.set(f(p.getX(i), p.getY(i), p.getZ(i))); C.toArray(a, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv');
  return g;
}
// Trois planètes, chacune à sa place sur l'orbite ; la plus grosse a un anneau.
const planets = () => {
  const ball = (r, f) => paint(new THREE.SphereGeometry(r, 20, 14), f);
  const at = (g, a, R, y) => g.translate(cos(a) * R, y, sin(a) * R);
  const saturn = ball(0.1, (x, y) => (Math.floor((y + 0.1) * 45) % 2 ? '#ffb55a' : '#ffd98a'));
  const ring = paint(new THREE.TorusGeometry(0.165, 0.022, 6, 36).scale(1, 1, 0.3).rotateX(PI / 2), () => '#ff8ad0');
  return mergeGeometries([
    at(mergeGeometries([saturn, ring]).rotateZ(0.45), 0, 0.78, 0.1),
    at(ball(0.07, (x, y, z) => (sin(x * 60) + sin(y * 70 + z * 50) > 0.2 ? '#4ae08a' : '#2f8aff')), 2.2, 0.72, -0.12),
    at(ball(0.052, (x, y, z) => (sin(x * 90 + y * 70) > 0.5 ? '#c0305a' : '#ff6a7a')), 4.1, 0.8, 0.02),
  ]);
};

// Disque vivant sous les pieds : galaxie en spirale ou flaque de mercure.
const DISC = {
  planetes: `float arm = sin(a * 2.0 - r * 11.0 + uT * 1.6) * 0.5 + 0.5;
    float core = exp(-r * r * 14.0), st = step(0.985, fract(sin(dot(floor(vec2(a * 9.0 + uT * 0.4 / (r + 0.2), r * 22.0)), vec2(12.99, 78.23))) * 43758.5));
    vec3 c = mix(vec3(0.25, 0.1, 0.95), vec3(1.0, 0.3, 0.75), arm) + vec3(0.3, 0.75, 1.0) * core + st;
    float al = (pow(arm, 2.0) * 0.75 + core + st) * smoothstep(1.0, 0.55, r);`,
  bulles: `float wv = sin(r * 26.0 - uT * 5.0) * 0.5 + 0.5, ed = 0.8 + 0.07 * sin(a * 3.0 + uT) + 0.05 * sin(a * 5.0 - uT * 1.4);
    vec3 c = 0.55 + 0.45 * cos(6.2832 * (r * 0.9 + sin(a + uT * 0.3) * 0.25 - uT * 0.15 + vec3(0.0, 0.36, 0.68))) + wv * 0.25;
    float al = smoothstep(ed, ed - 0.08, r) * (0.55 + 0.3 * smoothstep(ed - 0.22, ed, r));`,
};

export class Aura {
  constructor(kind) {
    this.kind = kind; this.t = 0; this.mats = [];
    const g = (this.group = new THREE.Group());
    const mat = (m) => { this.mats.push(m); return m; };
    if (kind === 'planetes') {
      this.orbit = new THREE.Mesh(shared('planetes', planets), mat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.05 })));
      this.tilt = new THREE.Group(); this.tilt.rotation.set(0.16, 0, -0.14); this.tilt.position.y = 0.85; this.tilt.add(this.orbit); g.add(this.tilt);
      this.n = 14;
      this.bits = new THREE.InstancedMesh(shared('etoile', () => new THREE.OctahedronGeometry(0.03).scale(0.7, 1.6, 0.7)), mat(new THREE.MeshBasicMaterial({ toneMapped: false })), this.n);
      for (let i = 0; i < this.n; i++) this.bits.setColorAt(i, C.set(['#ffffff', '#9ae8ff', '#ff9ae8', '#ffe08a'][i % 4]));
    } else {
      this.n = 11;
      // Bulle de savon : seul le bord se voit, teinté selon l'angle.
      const m = mat(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
      m.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 bN; varying vec3 bV;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nbN = normalize(normalMatrix * mat3(instanceMatrix) * normal); bV = normalize(-mvPosition.xyz);');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 bN; varying vec3 bV;')
          .replace('#include <color_fragment>', `#include <color_fragment>
  float bf = 1.0 - abs(dot(normalize(bN), normalize(bV)));
  float bs = smoothstep(0.93, 0.98, dot(normalize(bN), normalize(vec3(-0.45, 0.6, 0.66))));
  diffuseColor.rgb = mix(0.62 + 0.4 * cos(6.2832 * (bf * 0.9 + bN.y * 0.3 + vec3(0.0, 0.36, 0.68))), vec3(1.0), bs);
  diffuseColor.a = max(0.1 + 0.8 * bf * bf, bs);`);
      };
      m.customProgramCacheKey = () => 'bulle';
      this.bits = new THREE.InstancedMesh(shared('bulle', () => new THREE.SphereGeometry(1, 18, 12)), m, this.n);
    }
    this.disc = new THREE.Mesh(shared('disque', () => new THREE.CircleGeometry(0.85, 40).rotateX(-PI / 2)), mat(new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'varying vec2 q; void main() { q = position.xz / 0.85; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 q; uniform float uT; void main() { float r = length(q), a = atan(q.y, q.x); ${DISC[kind]} gl_FragColor = vec4(c, clamp(al, 0.0, 1.0) * 0.85); }`,
    })));
    this.disc.position.y = 0.025; g.add(this.disc);
    this.bits.frustumCulled = false;
    g.add(this.bits);
    this.update(0);
  }

  // air : 0 au sol, 1 en l'air (le disque reste au sol, donc il s'efface).
  update(dt, hidden = false, air = 0) {
    this.group.visible = !hidden;
    if (hidden) return;
    const t = (this.t += dt);
    this.disc.visible = air < 0.9; this.disc.scale.setScalar(Math.max(0.01, 1 - air)); this.disc.material.uniforms.uT.value = t;
    if (this.orbit) this.orbit.rotation.y = -t * 0.9;
    for (let i = 0; i < this.n; i++) {
      const u = (i * 0.618) % 1;
      if (this.kind === 'planetes') {
        const a = i * 2.4 + t * (0.25 + u * 0.35), R = 0.52 + u * 0.3;
        O.position.set(cos(a) * R, 0.2 + ((i * 0.37) % 1) * 1.35 + sin(t * 1.3 + i) * 0.05, sin(a) * R);
        O.rotation.set(0, t * 2 + i, 0); O.scale.setScalar(0.35 + 0.75 * Math.abs(sin(t * (1.4 + u) + i * 1.7)));
      } else {
        // Une bulle naît au sol, grossit, monte en se dandinant, puis éclate.
        const c = (t * (0.2 + u * 0.12) + u * 7.3) % 1, a = i * 2.4 + sin(t * 0.8 + i) * 0.3, R = 0.5 + u * 0.24;
        O.position.set(cos(a) * R + sin(t * 2.1 + i * 2) * 0.05, 0.1 + c * 1.75, sin(a) * R);
        O.rotation.set(0, 0, 0); O.scale.setScalar((0.045 + u * 0.075) * Math.min(1, c * 5) * (c > 0.96 ? 1 + (c - 0.96) * 12 : 1) * (c > 0.99 ? 0.001 : 1));
      }
      O.updateMatrix(); this.bits.setMatrixAt(i, O.matrix);
    }
    this.bits.instanceMatrix.needsUpdate = true;
  }

  dispose() { this.group.removeFromParent(); this.bits.dispose(); for (const m of this.mats) m.dispose(); }
}
