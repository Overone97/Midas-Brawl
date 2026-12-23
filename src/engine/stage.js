// Moteur de rendu : scène Three.js, caméra 2.5D, lumières, carte d'environnement
// dorée (pour les reflets), tremblement d'écran et qualité adaptative.
import * as THREE from 'three';
import { damp, vrand as rand } from './util.js';
import { settings } from './settings.js';
import { isTouch } from './device.js';

// Finesse du rendu (basse, moyenne, haute) : un écran de téléphone est très
// dense, en dessous de 1 l'image y deviendrait floue.
const RATIOS = isTouch ? [1.1, 1.5, 2] : [0.85, 1.25, 1.75];

function buildEnvScene() {
  // Une sphère dégradée chaude + quelques panneaux lumineux : les métaux dorés
  // y prennent des reflets chauds et contrastés.
  const scene = new THREE.Scene();
  const geo = new THREE.SphereGeometry(50, 32, 16);
  const cols = [];
  const pos = geo.attributes.position;
  const top = new THREE.Color('#4f86e8');
  const mid = new THREE.Color('#fff1cf');
  const bot = new THREE.Color('#5a2d12');
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 50;
    if (y > 0) c.lerpColors(mid, top, Math.pow(y, 0.7));
    else c.lerpColors(mid, bot, Math.pow(-y, 0.5));
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const panel = (x, y, z, w, h, col, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  panel(18, 30, 12, 16, 10, '#fff6e0', 6);
  panel(-30, 16, -8, 12, 14, '#ffd59a', 3);
  panel(0, 10, -34, 30, 6, '#ffe8b0', 2.2);
  panel(20, 4, -26, 10, 4, '#a8d8ff', 2);
  return scene;
}

export class Stage {
  constructor(canvas) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.98;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r);
    const envScene = buildEnvScene();
    this.env = pm.fromScene(envScene, 0.02).texture;
    pm.dispose();
    this.scene.environment = this.env;
    this.scene.environmentIntensity = 0.8;

    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 500);
    this.camPos = new THREE.Vector3(0, 20, 18);
    this.camLook = new THREE.Vector3(0, 0, 0);
    this.tPos = this.camPos.clone();
    this.tLook = this.camLook.clone();
    this.camSpeed = 3;

    this.hemi = new THREE.HemisphereLight(0xfff0d0, 0x6b4a8e, 1.1);
    this.scene.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(0xfff0d8, 2.6));
    sun.position.set(-9, 22, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -17; sc.right = 17; sc.top = 17; sc.bottom = -17; sc.near = 1; sc.far = 70;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun, sun.target);

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.shake = 0;
    this.shakeT = 0;
    this.zoomPunch = 0;
    this.quality = isTouch ? 1 : 2; // 2 haute, 1 moyenne, 0 basse
    this.frameTimes = [];
    this.qualityTimer = 0;
    this.applyQuality();
    this.resize();
    // On suit la taille réelle du canvas, pas « resize » ni innerWidth : une appli
    // iPhone installée démarre avec une largeur sans les encoches, puis s'élargit
    // sans prévenir (la scène s'arrêtait alors avant le bord).
    new ResizeObserver(() => { if (canvas.clientWidth !== this.w || canvas.clientHeight !== this.h) this.resize(); }).observe(canvas);
  }

  applyQuality() {
    const dpr = window.devicePixelRatio || 1;
    const q = settings.quality === 'auto' ? this.quality : { haute: 2, moyenne: 1, basse: 0 }[settings.quality];
    this.renderer.setPixelRatio(Math.min(dpr, RATIOS[q]));
    this.sun.castShadow = q > 0;
    this.sun.shadow.mapSize.set(q === 2 ? 2048 : 1024, q === 2 ? 2048 : 1024);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.resize();
  }

  // Qualité adaptative : si la moyenne dépasse ~19 ms par image, on baisse d'un cran.
  trackFrame(ms) {
    if (settings.quality !== 'auto') return;
    if (ms > 250) return; // retour d'arrière-plan, chargement
    this.frameTimes.push(ms);
    if (this.frameTimes.length < 90) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes.length = 0;
    if (this.qualityLocked) return;
    // Téléphone en économie d'énergie : bloqué à 30 images/s quoi qu'on fasse.
    // Si la qualité basse n'apporte rien, autant garder une belle image.
    if (isTouch && this.quality === 0 && this.firstAvg && avg > 28 && avg > this.firstAvg * 0.92) { this.qualityLocked = true; this.quality = 1; this.applyQuality(); return; }
    if (avg > 19.5 && this.quality > 0) { this.firstAvg ||= avg; this.quality--; this.applyQuality(); }
  }

  resize() {
    const el = this.renderer.domElement;
    const w = (this.w = el.clientWidth || window.innerWidth);
    const h = (this.h = el.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h, false); // la taille affichée reste celle de la feuille de style
    this.camera.aspect = w / h;
    // Sur un écran étroit on recule un peu pour garder l'arène entière.
    this.aspectFit = Math.max(1, 1.55 / this.camera.aspect);
    // Bandeau du haut sur téléphone : l'image descend et la caméra recule d'autant.
    if (this.band && h <= 560) { this.aspectFit *= 1 + (this.band * 1.4) / h; this.camera.setViewOffset(w, h, 0, -this.band, w, h); }
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  setBand(px) { this.band = px; this.resize(); }

  setView(pos, look, instant = false, speed = 3) {
    this.tPos.copy(pos);
    this.tLook.copy(look);
    this.camSpeed = speed;
    if (instant) { this.camPos.copy(pos); this.camLook.copy(look); }
  }

  addShake(a) {
    if (!settings.shake) return;
    this.shake = Math.min(1.4, this.shake + a);
  }

  punch(a) { this.zoomPunch = Math.min(0.12, this.zoomPunch + a); }

  clearWorld() {
    const disposeObj = (o) => {
      o.traverse((c) => {
        if (c.geometry && !c.geometry.userData.shared) c.geometry.dispose();
        if (c.material && !c.userData.sharedMat) {
          const mats = Array.isArray(c.material) ? c.material : [c.material];
          mats.forEach((m) => { if (!m.userData.shared) { for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (m[k] && !m[k].userData.shared) m[k].dispose(); m.dispose(); } });
        }
      });
    };
    for (const ch of [...this.root.children]) { disposeObj(ch); this.root.remove(ch); }
    this.scene.background = null;
    this.scene.fog = null;
  }

  update(dt) {
    this.camPos.x = damp(this.camPos.x, this.tPos.x, this.camSpeed, dt);
    this.camPos.y = damp(this.camPos.y, this.tPos.y, this.camSpeed, dt);
    this.camPos.z = damp(this.camPos.z, this.tPos.z, this.camSpeed, dt);
    this.camLook.x = damp(this.camLook.x, this.tLook.x, this.camSpeed, dt);
    this.camLook.y = damp(this.camLook.y, this.tLook.y, this.camSpeed, dt);
    this.camLook.z = damp(this.camLook.z, this.tLook.z, this.camSpeed, dt);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    this.zoomPunch = damp(this.zoomPunch, 0, 6, dt);
    this.shakeT += dt;

    const cam = this.camera;
    const fit = this.aspectFit || 1;
    cam.position.copy(this.camLook).addScaledVector(this.camPos.clone().sub(this.camLook), fit * (1 - this.zoomPunch));
    const s = this.shake * this.shake * 0.55;
    if (s > 0.0005) {
      const t = this.shakeT * 38;
      cam.position.x += (Math.sin(t * 1.1) + rand(-0.4, 0.4)) * s;
      cam.position.y += Math.sin(t * 1.7 + 1) * s * 0.6;
      cam.position.z += Math.cos(t * 1.3) * s * 0.7;
    }
    cam.lookAt(this.camLook);
  }

  render() { this.renderer.render(this.scene, this.camera); }

  // Projette un point du monde en pixels écran (étiquettes de joueurs).
  project(v, out) {
    const p = v.clone().project(this.camera);
    out.x = (p.x * 0.5 + 0.5) * this.w;
    out.y = (-p.y * 0.5 + 0.5) * this.h;
    out.vis = p.z < 1;
    return out;
  }
}
