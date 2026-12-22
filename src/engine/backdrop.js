// Décor commun : la mer d'or liquide (tout ce que Midas a touché), le ciel,
// les nuages et des îlots flottants. Un thème par monde.
import * as THREE from 'three';
import { vrand as rand, TAU } from './util.js';
import { rippleNormal } from './materials.js';

export const THEMES = {
  plaine: { skyTop: '#4fa3ff', skyBot: '#ffd9a0', fog: '#ffd9a0', sea: '#ffbf2e', grass: '#7bd35a', rock: '#c98d5a', hemiSky: 0xfff0d0, hemiGround: 0x7a5a9e, sun: 0xfff0d8, sunI: 2.6 },
  cour: { skyTop: '#ff8fb1', skyBot: '#ffe0a8', fog: '#ffd2a8', sea: '#ffb22a', grass: '#62c9a0', rock: '#d7a27a', hemiSky: 0xffe6d6, hemiGround: 0x8a4a7e, sun: 0xffe2c4, sunI: 2.5 },
  temple: { skyTop: '#3b2a7a', skyBot: '#ff9f6b', fog: '#e9876b', sea: '#ffa726', grass: '#4fae8c', rock: '#a06a58', hemiSky: 0xffd2b8, hemiGround: 0x48307e, sun: 0xffc69a, sunI: 2.4 },
  volcan: { skyTop: '#2a1630', skyBot: '#ff6a3a', fog: '#c2473a', sea: '#ff9a1a', grass: '#7a6a5a', rock: '#5a3a3a', hemiSky: 0xffb08a, hemiGround: 0x3a1a3a, sun: 0xffb27a, sunI: 2.3 },
  ciel: { skyTop: '#7fb2ec', skyBot: '#ffe7b8', fog: '#ffe2bc', sea: '#f6e2c4', grass: '#7bd38a', rock: '#c9a07a', hemiSky: 0xfff4e0, hemiGround: 0x8a6a7e, sun: 0xfff0d0, sunI: 2.7 },
  menu: { skyTop: '#2b1b5e', skyBot: '#ff9e5e', fog: '#d9785e', sea: '#ffb02a', grass: '#62c98a', rock: '#a87a5a', hemiSky: 0xffe0c0, hemiGround: 0x4a2a7e, sun: 0xffd8a8, sunI: 2.4 },
};

// Ciel : dégradé, halo du soleil et voile de lumière à l'horizon.
const skyCache = new Map();
function gradientTexture(top, bot) {
  const key = top + bot;
  if (skyCache.has(key)) return skyCache.get(key);
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, top);
  grd.addColorStop(0.62, bot);
  grd.addColorStop(1, bot);
  g.fillStyle = grd;
  g.fillRect(0, 0, 512, 512);
  // Halo du soleil (en haut à gauche, comme la lumière principale).
  const sun = g.createRadialGradient(120, 90, 0, 120, 90, 330);
  sun.addColorStop(0, 'rgba(255,250,225,.75)');
  sun.addColorStop(0.08, 'rgba(255,240,200,.45)');
  sun.addColorStop(0.35, 'rgba(255,220,170,.15)');
  sun.addColorStop(1, 'rgba(255,220,170,0)');
  g.fillStyle = sun;
  g.fillRect(0, 0, 512, 512);
  // Rayons très doux.
  g.save();
  g.translate(120, 90);
  for (let i = 0; i < 9; i++) {
    g.rotate(0.25 + (i % 3) * 0.08);
    g.fillStyle = 'rgba(255,245,215,0.05)';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(600, -18); g.lineTo(600, 18); g.closePath(); g.fill();
  }
  g.restore();
  // Voile lumineux à l'horizon.
  const hz = g.createLinearGradient(0, 260, 0, 380);
  hz.addColorStop(0, 'rgba(255,240,210,0)');
  hz.addColorStop(0.6, 'rgba(255,240,210,.35)');
  hz.addColorStop(1, 'rgba(255,240,210,0)');
  g.fillStyle = hz;
  g.fillRect(0, 260, 512, 120);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.userData.shared = true;
  skyCache.set(key, t);
  return t;
}

// Mer d'or : plan déformé dans le shader (vagues), normales analytiques.
export function makeGoldSea(color, size = 160, y = -6) {
  const geo = new THREE.PlaneGeometry(size, size, 110, 110);
  geo.rotateX(-Math.PI / 2);
  // Or liquide : métal poli, fines ondulations qui défilent (reflets scintillants).
  const ripple = rippleNormal().clone();
  ripple.repeat.set(size / 7, size / 7);
  ripple.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.92), metalness: 1, roughness: 0.16, normalMap: ripple });
  mat.normalScale.set(0.35, 0.35);
  const uniforms = { uTime: { value: 0 } };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `
        float wx = position.x, wz = position.z;
        float dydx = 0.25*0.35*cos(wx*0.35+uTime*1.2) + 0.08*1.1*cos((wx+wz)*1.1+uTime*2.0);
        float dydz = 0.18*0.5*cos(wz*0.5-uTime*0.9) + 0.08*1.1*cos((wx+wz)*1.1+uTime*2.0);
        vec3 objectNormal = normalize(vec3(-dydx, 1.0, -dydz));
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(1.0,0.0,0.0);
        #endif`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = vec3(position);
        transformed.y += 0.25*sin(wx*0.35+uTime*1.2) + 0.18*sin(wz*0.5-uTime*0.9) + 0.08*sin((wx+wz)*1.1+uTime*2.0);`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = y;
  mesh.receiveShadow = true;
  mesh.userData.uniforms = uniforms;
  return mesh;
}

const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0, emissive: 0xffe8d0, emissiveIntensity: 0.25 });
cloudMat.userData.shared = true;
const puffGeo = new THREE.IcosahedronGeometry(1, 2);
puffGeo.userData.shared = true;

function makeCloud(scale) {
  const g = new THREE.Group();
  const n = 4 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(puffGeo, cloudMat);
    m.userData.sharedMat = true;
    const s = rand(0.9, 1.6) * scale;
    m.scale.set(s, s * 0.7, s);
    m.position.set((i - n / 2) * scale * 1.1 + rand(-0.3, 0.3), rand(-0.2, 0.4) * scale, rand(-0.6, 0.6) * scale);
    g.add(m);
  }
  return g;
}

const trunkGeo = new THREE.CylinderGeometry(0.09, 0.14, 0.9, 6);
trunkGeo.userData.shared = true;
const leafGeo = new THREE.IcosahedronGeometry(0.55, 0);
leafGeo.userData.shared = true;
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: 0.9 });
trunkMat.userData.shared = true;
const leafMats = {};
function leafMat(color) {
  if (!leafMats[color]) { leafMats[color] = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.9), roughness: 0.8, flatShading: true }); leafMats[color].userData.shared = true; }
  return leafMats[color];
}
// Petit arbre (feuillage parfois doré : Midas est passé par là).
function makeTree(theme, s) {
  const t = new THREE.Group();
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 0.45;
  const gold = rand() < 0.35;
  const lm = gold ? leafMat('#ffcf3a') : leafMat(theme.grass);
  for (let i = 0; i < 3; i++) {
    const l = new THREE.Mesh(leafGeo, lm);
    l.position.set(rand(-0.25, 0.25), 1.0 + i * 0.28, rand(-0.25, 0.25));
    l.scale.setScalar(1 - i * 0.25);
    l.castShadow = true;
    t.add(l);
  }
  trunk.castShadow = true;
  t.add(trunk);
  t.scale.setScalar(s);
  return t;
}

// Îlot flottant : roche en cône + chapeau d'herbe + quelques pièces dorées.
export function makeIsland(theme, r = 2, withTreasure = true) {
  const g = new THREE.Group();
  const rock = new THREE.Mesh(new THREE.ConeGeometry(r, r * 1.8, 7, 2), new THREE.MeshStandardMaterial({ color: theme.rock, roughness: 0.9, flatShading: true }));
  rock.rotation.x = Math.PI;
  rock.position.y = -r * 0.9;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r * 0.98, 0.35, 7), new THREE.MeshStandardMaterial({ color: theme.grass, roughness: 0.8, flatShading: true }));
  top.position.y = 0.1;
  g.add(rock, top);
  rock.castShadow = true;
  top.receiveShadow = true;
  const nt = 1 + Math.floor(rand(0, 2.5));
  for (let i = 0; i < nt; i++) {
    const tr = makeTree(theme, rand(0.7, 1.15) * Math.min(1.3, r / 2));
    const a = rand(0, TAU), d = rand(0.35, 0.7) * r;
    tr.position.set(Math.cos(a) * d, 0.25, Math.sin(a) * d);
    g.add(tr);
  }
  if (withTreasure) {
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.25 });
    const pile = new THREE.Mesh(new THREE.ConeGeometry(r * 0.45, r * 0.4, 9), gold);
    pile.position.set(rand(-0.3, 0.3) * r, 0.45, rand(-0.3, 0.3) * r);
    pile.castShadow = true;
    g.add(pile);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * r, 0.26 * r, r * 1.2, 10), gold);
    pillar.position.set(-0.45 * r, r * 0.6 + 0.2, 0.2 * r);
    pillar.rotation.z = rand(-0.2, 0.2);
    pillar.castShadow = true;
    g.add(pillar);
  }
  return g;
}

export function buildBackdrop(stage, themeName, opts = {}) {
  const theme = THEMES[themeName] || THEMES.plaine;
  const group = new THREE.Group();
  stage.scene.background = gradientTexture(theme.skyTop, theme.skyBot);
  stage.scene.fog = new THREE.Fog(theme.fog, 45, 120);
  stage.hemi.color.set(theme.hemiSky);
  stage.hemi.groundColor.set(theme.hemiGround);
  stage.sun.color.set(theme.sun);
  stage.sun.intensity = theme.sunI;

  const sea = makeGoldSea(theme.sea, 220, opts.seaY ?? -6);
  group.add(sea);

  const clouds = [];
  for (let i = 0; i < (opts.clouds ?? 9); i++) {
    const c = makeCloud(rand(1.2, 2.4));
    const a = rand(0, TAU);
    const d = rand(19, 40);
    c.position.set(Math.cos(a) * d, rand(-4.5, -2.5), Math.sin(a) * d - 6);
    c.userData.speed = rand(0.2, 0.6);
    clouds.push(c);
    group.add(c);
  }
  const islands = [];
  const spots = opts.islands ?? [[-17, -3, -14], [18, -4, -12], [-21, -5, 6], [22, -4.5, 8], [0, -6, -24]];
  for (const [x, y, z] of spots) {
    const isl = makeIsland(theme, rand(1.6, 2.8));
    isl.position.set(x, y, z);
    isl.userData.base = y;
    isl.userData.phase = rand(0, TAU);
    islands.push(isl);
    group.add(isl);
  }
  stage.root.add(group);

  return {
    theme,
    sea,
    update(t) {
      sea.material.userData.t = t;
      sea.userData.uniforms.uTime.value = t;
      sea.material.normalMap.offset.set(t * 0.012, t * 0.02);
      for (const c of clouds) {
        c.position.x += c.userData.speed * 0.016;
        if (c.position.x > 45) c.position.x = -45;
      }
      for (const isl of islands) {
        isl.position.y = isl.userData.base + Math.sin(t * 0.6 + isl.userData.phase) * 0.35;
        isl.rotation.y = Math.sin(t * 0.2 + isl.userData.phase) * 0.15;
      }
    },
  };
}

// Hauteur de la mer d'or en (x, z) au temps t — même formule que le shader.
export function seaHeight(x, z, t, base = -6) {
  return base + 0.25 * Math.sin(x * 0.35 + t * 1.2) + 0.18 * Math.sin(z * 0.5 - t * 0.9) + 0.08 * Math.sin((x + z) * 1.1 + t * 2.0);
}
