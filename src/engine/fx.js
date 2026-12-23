// Effets : pièces d'or qui volent, étincelles dorées, poussière, ondes de choc,
// ralenti et arrêt sur image.
import * as THREE from 'three';
import { vrand as rand, TAU } from './util.js';

const MAX_COINS = 420;
const MAX_SPARKS = 900;
const MAX_RINGS = 10;

const sparkVert = `
attribute float aSize;
attribute vec4 aColor;
varying vec4 vColor;
void main(){
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position,1.0);
  gl_PointSize = aSize * (520.0 / -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const sparkFrag = `
varying vec4 vColor;
void main(){
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d);
  float a = smoothstep(0.5, 0.0, r);
  float core = smoothstep(0.18, 0.0, r);
  gl_FragColor = vec4(vColor.rgb + core*0.6, vColor.a * a);
}`;

export class FX {
  constructor(stage) {
    this.stage = stage;
    const scene = stage.scene;
    // Pièces
    const coinGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.05, 14);
    coinGeo.rotateX(Math.PI / 2);
    this.coinMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: 0.35, roughness: 0.3, emissive: 0xffa200, emissiveIntensity: 0.6 });
    this.coinMesh = new THREE.InstancedMesh(coinGeo, this.coinMat, MAX_COINS);
    this.coinMesh.frustumCulled = false;
    this.coinMesh.castShadow = true;
    this.coinMesh.count = 0;
    scene.add(this.coinMesh);
    this.coins = [];
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._s = new THREE.Vector3();
    this._p = new THREE.Vector3();

    // Étincelles (points additifs)
    const g = new THREE.BufferGeometry();
    this.sPos = new Float32Array(MAX_SPARKS * 3);
    this.sCol = new Float32Array(MAX_SPARKS * 4);
    this.sSize = new Float32Array(MAX_SPARKS);
    g.setAttribute('position', new THREE.BufferAttribute(this.sPos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.sCol, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.sSize, 1).setUsage(THREE.DynamicDrawUsage));
    this.sparkGeo = g;
    this.sparkPts = new THREE.Points(g, new THREE.ShaderMaterial({
      vertexShader: sparkVert, fragmentShader: sparkFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.sparkPts.frustumCulled = false;
    this.sparkPts.renderOrder = 5;
    scene.add(this.sparkPts);
    this.sparks = [];

    // Poussière (points normaux, pas additifs)
    const dg = new THREE.BufferGeometry();
    this.dPos = new Float32Array(300 * 3);
    this.dCol = new Float32Array(300 * 4);
    this.dSize = new Float32Array(300);
    dg.setAttribute('position', new THREE.BufferAttribute(this.dPos, 3).setUsage(THREE.DynamicDrawUsage));
    dg.setAttribute('aColor', new THREE.BufferAttribute(this.dCol, 4).setUsage(THREE.DynamicDrawUsage));
    dg.setAttribute('aSize', new THREE.BufferAttribute(this.dSize, 1).setUsage(THREE.DynamicDrawUsage));
    this.dustGeo = dg;
    this.dustPts = new THREE.Points(dg, new THREE.ShaderMaterial({ vertexShader: sparkVert, fragmentShader: sparkFrag, transparent: true, depthWrite: false }));
    this.dustPts.frustumCulled = false;
    scene.add(this.dustPts);
    this.dusts = [];

    // Ondes de choc
    this.rings = [];
    const rg = new THREE.RingGeometry(0.82, 1, 48);
    rg.rotateX(-Math.PI / 2);
    for (let i = 0; i < MAX_RINGS; i++) {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.visible = false;
      m.renderOrder = 4;
      scene.add(m);
      this.rings.push({ mesh: m, t: 1, dur: 1, r: 1 });
    }

    this.timeScale = 1;
    this.slowT = 0;
    this.hitStop = 0;
  }

  clear() {
    this.coins.length = 0;
    this.sparks.length = 0;
    this.dusts.length = 0;
    this.rings.forEach((r) => { r.t = r.dur; r.mesh.visible = false; });
    this.timeScale = 1;
    this.slowT = 0;
    this.hitStop = 0;
  }

  coinBurst(x, y, z, n = 12, power = 6, floor = 0) {
    for (let i = 0; i < n && this.coins.length < MAX_COINS; i++) {
      const a = rand(0, TAU);
      const s = rand(0.35, 1) * power;
      this.coins.push({
        x, y, z, vx: Math.cos(a) * s * 0.6, vy: rand(0.6, 1.2) * power, vz: Math.sin(a) * s * 0.6,
        rx: rand(0, TAU), ry: rand(0, TAU), sx: rand(-12, 12), sy: rand(-12, 12),
        life: rand(1.1, 1.8), max: 1.8, floor, sc: rand(0.8, 1.2),
      });
    }
  }

  sparkBurst(x, y, z, n = 20, color = [1, 0.82, 0.35], speed = 5, life = 0.7, size = 0.35, gravity = -4) {
    for (let i = 0; i < n && this.sparks.length < MAX_SPARKS; i++) {
      const a = rand(0, TAU);
      const b = rand(-0.2, 1);
      const s = rand(0.3, 1) * speed;
      this.sparks.push({
        x, y, z, vx: Math.cos(a) * s * Math.cos(b), vy: Math.sin(b) * s + speed * 0.2, vz: Math.sin(a) * s * Math.cos(b),
        life: rand(0.6, 1) * life, max: life, size: size * rand(0.6, 1.3), c: color, g: gravity,
      });
    }
  }

  // Petites paillettes qui montent : aura dorée.
  glitter(x, y, z, n = 3, spread = 0.6) {
    for (let i = 0; i < n && this.sparks.length < MAX_SPARKS; i++) {
      this.sparks.push({
        x: x + rand(-spread, spread), y: y + rand(0, spread * 2), z: z + rand(-spread, spread),
        vx: 0, vy: rand(0.4, 1.4), vz: 0, life: rand(0.4, 0.9), max: 0.9, size: rand(0.15, 0.3), c: [1, 0.85, 0.4], g: 0,
      });
    }
  }

  dust(x, z, n = 6, y = 0.1, color = [1, 0.95, 0.85]) {
    for (let i = 0; i < n && this.dusts.length < 300; i++) {
      const a = rand(0, TAU);
      const s = rand(1, 3);
      this.dusts.push({ x, y, z, vx: Math.cos(a) * s, vy: rand(0.3, 1.2), vz: Math.sin(a) * s, life: rand(0.35, 0.6), max: 0.6, size: rand(0.5, 0.9), c: color });
    }
  }

  ring(x, y, z, color = 0xffe08a, radius = 3, dur = 0.45) {
    const r = this.rings.find((q) => q.t >= q.dur) || this.rings[0];
    r.t = 0; r.dur = dur; r.r = radius;
    r.mesh.position.set(x, y, z);
    r.mesh.material.color.set(color);
    r.mesh.visible = true;
  }

  splash(x, y, z) {
    this.coinBurst(x, y, z, 26, 9, -99);
    this.sparkBurst(x, y + 0.3, z, 40, [1, 0.78, 0.25], 9, 1.0, 0.6, -10);
    this.ring(x, y + 0.2, z, 0xffd060, 4, 0.7);
  }

  slowmo(dur = 1.3, scale = 0.22) {
    this.slowT = dur;
    this.slowScale = scale;
  }

  freeze(t = 0.06) { this.hitStop = Math.max(this.hitStop, t); }

  // Renvoie le facteur de temps à appliquer à la simulation.
  timeFactor(realDt) {
    let k = 1;
    if (this.hitStop > 0) { this.hitStop -= realDt; k = 0; } else if (this.slowT > 0) {
      this.slowT -= realDt;
      k = this.slowT > 0.35 ? this.slowScale : this.slowScale + (1 - this.slowScale) * (1 - this.slowT / 0.35);
    }
    this.curK = Math.max(0.15, k);
    return k;
  }

  update(dt) {
    // Pièces
    let n = 0;
    const m = this._m;
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.life -= dt;
      if (c.life <= 0) { this.coins.splice(i, 1); continue; }
      c.vy -= 22 * dt;
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
      if (c.y < c.floor + 0.05 && c.vy < 0 && c.floor > -50) {
        c.y = c.floor + 0.05; c.vy *= -0.45; c.vx *= 0.7; c.vz *= 0.7; c.sx *= 0.6;
      }
      c.rx += c.sx * dt; c.ry += c.sy * dt;
    }
    for (const c of this.coins) {
      const k = Math.min(1, c.life * 3) * c.sc;
      this._e.set(c.rx, c.ry, 0);
      this._q.setFromEuler(this._e);
      this._s.set(k, k, k);
      this._p.set(c.x, c.y, c.z);
      m.compose(this._p, this._q, this._s);
      this.coinMesh.setMatrixAt(n++, m);
    }
    this.coinMesh.count = n;
    this.coinMesh.instanceMatrix.needsUpdate = true;

    // Étincelles
    this._points(this.sparks, this.sPos, this.sCol, this.sSize, this.sparkGeo, dt, 0.4);
    this._points(this.dusts, this.dPos, this.dCol, this.dSize, this.dustGeo, dt, 4);

    for (const r of this.rings) {
      if (r.t >= r.dur) continue;
      r.t += dt;
      const k = Math.min(1, r.t / r.dur);
      const s = 0.3 + (1 - Math.pow(1 - k, 3)) * r.r;
      r.mesh.scale.set(s, 1, s);
      r.mesh.material.opacity = (1 - k) * 0.9;
      if (k >= 1) r.mesh.visible = false;
    }
  }

  _points(list, pos, col, size, geo, dt, drag) {
    let n = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) { list[i] = list[list.length - 1]; list.pop(); continue; }
      p.vy += (p.g || 0) * dt;
      const d = Math.exp(-drag * dt);
      p.vx *= d; p.vz *= d; if (drag > 1) p.vy *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
    for (const p of list) {
      const k = p.life / p.max;
      pos[n * 3] = p.x; pos[n * 3 + 1] = p.y; pos[n * 3 + 2] = p.z;
      col[n * 4] = p.c[0]; col[n * 4 + 1] = p.c[1]; col[n * 4 + 2] = p.c[2]; col[n * 4 + 3] = Math.min(1, k * 2.2);
      size[n] = p.size * (0.4 + k * 0.8);
      n++;
    }
    geo.setDrawRange(0, n);
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aColor.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true;
  }
}
