// Peinture des vrais modèles : le masque de zones du perso + une tenue de
// looks.js, dans le shader. Une seule texture de base par perso reste en
// mémoire ; le masque (20 à 40 Ko) n'est chargé que si la tenue en a besoin.
import * as THREE from 'three';
import { MASK_REFS } from './mask-refs.js';
import { getTex } from './skins.js';

const masks = {}; // id -> { tex, wait }
const waiting = new Set();
function loadMask(id, cb) {
  const m = masks[id] || (masks[id] = { tex: null, wait: [] });
  if (m.tex) return cb(m.tex);
  m.wait.push(cb);
  if (m.wait.length > 1) return;
  waiting.add(id);
  const done = (tex) => { const w = m.wait; m.wait = []; m.tex = tex; waiting.delete(id); if (tex) w.forEach((f) => f(tex)); };
  fetch('masks/' + id + '.png').then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })
    .then((b) => createImageBitmap(b, { imageOrientation: 'none', colorSpaceConversion: 'none' }))
    .then((bmp) => {
      const t = new THREE.Texture(bmp);
      t.flipY = false; t.needsUpdate = true; t.colorSpace = THREE.NoColorSpace;
      t.userData.shared = true;
      done(t);
    }).catch(() => done(null)); // sans masque, le perso garde ses couleurs d'origine
}
export const masksReady = () => waiting.size === 0;

const COL = new THREE.Color();
const v3 = (c) => { COL.set(c); return new THREE.Vector3(COL.r, COL.g, COL.b); };
const Z = ['A', 'B', 'C', 'D'];

function uniformsFor(mat) {
  if (mat.userData.paint) return mat.userData.paint;
  const arr = () => Z.map(() => new THREE.Vector3(1, 1, 1));
  return (mat.userData.paint = {
    uMask: { value: null }, uPat: { value: null },
    uZC: { value: arr() }, uZD: { value: arr() }, uZM: { value: Z.map(() => new THREE.Vector4()) },
    uOn: { value: new THREE.Vector4() }, uRef: { value: new THREE.Vector4(1, 1, 1, 1) },
    uPC: { value: new THREE.Vector4() }, uPS: { value: 1 }, uPG: { value: 0 }, uRim: { value: new THREE.Vector4() }, uPulse: { value: 1 }, uFade: { value: 1 }, uTime: { value: 0 },
  });
}

// Pose la tenue look sur la matière mat du perso id (look = null : d'origine).
export function paintAsset(mat, id, look, vivid) {
  const U = uniformsFor(mat);
  mat.userData.look = look;
  const plain = () => { mat.onBeforeCompile = vivid; mat.customProgramCacheKey = () => 'vivid'; mat.needsUpdate = true; };
  if (!look) { plain(); return; }
  if (!masks[id] || !masks[id].tex) plain();
  loadMask(id, (tex) => {
    if (mat.userData.look !== look) return; // la tenue a changé entre-temps
    U.uMask.value = tex;
    U.uPat.value = getTex(look.pat || 'uni');
    Z.forEach((k, i) => {
      const z = typeof look[k] === 'string' ? { c: look[k] } : look[k];
      U.uOn.value.setComponent(i, z ? 1 : 0);
      if (!z) return;
      U.uZC.value[i].copy(v3(z.c)); U.uZD.value[i].copy(v3(z.d || z.c));
      U.uZM.value[i].set(z.p || 0, z.m || 0, z.r ?? 0.62, z.g || 0);
    });
    U.uRef.value.fromArray(MASK_REFS[id] || [0.3, 0.3, 0.3, 0.3]);
    if (look.pc) { const c = v3(look.pc); U.uPC.value.set(c.x, c.y, c.z, 1); } else U.uPC.value.set(1, 1, 1, 0);
    U.uPS.value = look.ps || 1; U.uPG.value = look.pg || 0;
    if (look.rim) { const c = v3(look.rim[0]); U.uRim.value.set(c.x, c.y, c.z, look.rim[1]); } else U.uRim.value.set(0, 0, 0, 0);
    mat.onBeforeCompile = (sh) => { vivid(sh); inject(sh, U, look.fx); };
    mat.customProgramCacheKey = () => 'paint' + (look.fx || '');
    mat.needsUpdate = true;
  });
}

// Matières vivantes : fxPaint donne la couleur, et la lueur dans fxGlow.
// q : point du corps (pose sculptée) ; elles avancent avec uTime.
const FX = {
  galaxie: `
vec3 fxPaint(vec3 q, vec3 n, vec3 v, float k, out vec3 glow) {
  // Le décor est « derrière » la peau : il glisse quand le perso bouge.
  vec3 p = q * 1.5 - v * 0.55 + vec3(0.0, -uTime * 0.05, uTime * 0.03);
  float warp = fxNoise(p * 1.3 + uTime * 0.06);
  float a = fxNoise(p * 2.0 + warp * 1.7), b = fxNoise(p * 3.7 - warp * 1.3 + 7.0);
  float cloud = smoothstep(0.36, 0.72, a * 0.65 + b * 0.35);
  vec3 c = mix(vec3(0.035, 0.015, 0.16), vec3(0.30, 0.05, 0.62), cloud);
  c = mix(c, vec3(1.0, 0.16, 0.58), smoothstep(0.52, 0.78, a) * 0.85);
  c = mix(c, vec3(0.08, 0.72, 1.0), smoothstep(0.56, 0.8, b) * 0.8);
  c = mix(c, vec3(1.0, 0.78, 0.35), smoothstep(0.72, 0.88, a * 0.6 + b * 0.45));
  float st = fxStars(p * 6.0) * 1.5 + fxStars(p * 11.0 + 3.1);
  glow = c * c * 0.5 + vec3(0.85, 0.92, 1.0) * st * 2.2;
  return c * mix(0.45, 0.72, k);
}`,
  prisme: `
vec3 fxPaint(vec3 q, vec3 n, vec3 v, float k, out vec3 glow) {
  float f = 1.0 - clamp(dot(n, v), 0.0, 1.0);
  float w = fxNoise(q * 1.7 + vec3(0.0, -uTime * 0.28, uTime * 0.12));
  float w2 = fxNoise(q * 3.4 + w * 2.2 - vec3(0.0, uTime * 0.2, 0.0));
  float h = q.y * 0.42 + w * 1.1 + w2 * 0.3 + f * 0.75 + n.x * 0.22 - uTime * 0.09;
  vec3 c = 0.5 + 0.5 * cos(6.2832 * (h + vec3(0.0, 0.36, 0.68)));
  c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, 1.25);
  c = max(c, 0.0) * mix(1.0, 0.45, smoothstep(0.35, 0.75, w2)); // creux sombres du mercure
  // Veines de mercure et reflet qui remonte le corps toutes les trois secondes.
  float vein = smoothstep(0.035, 0.0, abs(w2 - 0.5)) * 0.55;
  float band = exp(-pow((q.y * 0.75 - q.x * 0.2 - fract(uTime * 0.33) * 2.6 + 0.5) * 7.0, 2.0));
  c = mix(c, vec3(1.0), vein * 0.7);
  glow = c * (0.05 + 0.3 * f) + vec3(1.0) * band * 0.75;
  return c * mix(0.42, 0.85, k);
}`,
};
const FX_TOOLS = `
uniform float uTime;
float fxHash(vec3 p) { p = fract(p * 0.3183 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fxN(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fxHash(i), fxHash(i + vec3(1, 0, 0)), f.x), mix(fxHash(i + vec3(0, 1, 0)), fxHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(fxHash(i + vec3(0, 0, 1)), fxHash(i + vec3(1, 0, 1)), f.x), mix(fxHash(i + vec3(0, 1, 1)), fxHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fxNoise(vec3 p) { return fxN(p + 20.0) * 0.65 + fxN(p * 2.1 + 31.0) * 0.35; }
float fxStars(vec3 p) {
  vec3 i = floor(p + 40.0), f = fract(p + 40.0) - 0.5;
  float h = fxHash(i), r = length(f - (vec3(fxHash(i + 3.0), fxHash(i + 5.0), fxHash(i + 9.0)) - 0.5) * 0.5);
  return step(0.6, h) * smoothstep(0.2, 0.03, r) * (0.55 + 0.45 * sin(uTime * (2.0 + h * 5.0) + h * 60.0));
}`;

// Crâne ajouté sous un chapeau : même matière vivante que le corps.
export function paintCap(mat, look, body) {
  const fx = look && look.fx && body && body.userData.paint ? look.fx : '';
  if ((mat.userData.fx || '') === fx) return;
  mat.userData.fx = fx;
  mat.onBeforeCompile = !fx ? () => {} : (sh) => {
    sh.uniforms.uTime = body.userData.paint.uTime; sh.uniforms.uFade = body.userData.paint.uFade;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position * 0.24 + vec3(0.0, 1.2, 0.0);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform float uFade; vec3 pGlow = vec3(0.0);' + FX_TOOLS + FX[fx])
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, fxPaint(vRest, normalize(vNormal), normalize(vViewPosition), 1.0, pGlow), uFade); pGlow *= uFade;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += pGlow;');
  };
  mat.customProgramCacheKey = () => 'cap' + fx;
  mat.roughness = fx ? 0.2 : 0.8;
  mat.needsUpdate = true;
}

function inject(sh, U, fx) {
  Object.assign(sh.uniforms, U);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nvarying vec3 vRestN;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;\nvRestN = normal;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRest;
varying vec3 vRestN;
uniform sampler2D uMask, uPat;
uniform vec3 uZC[4], uZD[4];
uniform vec4 uZM[4], uOn, uRef, uPC, uRim;
uniform float uPS, uPG, uPulse, uFade;
vec4 pSurf = vec4(0.0); // métal, rugosité, part peinte, -
vec3 pGlow = vec3(0.0);${fx ? FX_TOOLS + FX[fx] : ''}`)
    // Juste après la mise en valeur des couleurs (vivid), qui remplace map_fragment.
    .replace('#include <color_fragment>', `#include <color_fragment>
  #ifdef USE_MAP
  {
    vec3 mk = texture2D(uMask, vMapUv).rgb;
    float dz = min(mk.r, min(mk.g, mk.b));
    vec4 w = vec4(mk - dz, dz) * uOn;
    float tot = w.x + w.y + w.z + w.w;
    if (tot > 0.01) {
      // Motif projeté sur les trois axes de la pose sculptée : il suit le corps.
      vec3 an = pow(abs(normalize(vRestN)), vec3(4.0)); an /= an.x + an.y + an.z;
      vec3 pp = vRest * uPS;
      vec3 pt = texture2D(uPat, pp.zy).rgb * an.x + texture2D(uPat, pp.xz).rgb * an.y + texture2D(uPat, pp.xy).rgb * an.z;
      float L = dot(diffuseColor.rgb / max(diffuse, vec3(0.001)), vec3(0.299, 0.587, 0.114));
      float hy = smoothstep(0.15, 1.45, vRest.y);
      vec3 sum = vec3(0.0);
      float w4[4]; w4[0] = w.x; w4[1] = w.y; w4[2] = w.z; w4[3] = w.w;
      float rf[4]; rf[0] = uRef.x; rf[1] = uRef.y; rf[2] = uRef.z; rf[3] = uRef.w;
      for (int i = 0; i < 4; i++) {
        float k = L / rf[i];
        // Les ombres et reliefs sculptés restent, sans noircir ni brûler.
        k = k < 1.0 ? mix(0.06, 1.0, pow(k, 0.95)) : 1.0 + min(0.35, (k - 1.0) * 0.3);
        k *= 0.88;
        vec3 c = mix(uZD[i], uZC[i], hy);
        float a = uZM[i].x;
        float pm = pt.r;
        vec3 full = uPC.w > 0.5 ? mix(c, uPC.rgb, pm) : c * pt;
        vec3 col = mix(c, full, a);
        float pl = uPC.w > 0.5 ? pm : smoothstep(0.42, 0.95, max(pt.r, pt.b));
        sum += w4[i] * col * k;
        pGlow += w4[i] * col * (uZM[i].w + a * uPG * pl) * uPulse;
        pSurf += w4[i] * vec4(uZM[i].y, uZM[i].z, 1.0, 0.0);
      }
      sum = max(vec3(0.0), mix(vec3(dot(sum, vec3(0.299, 0.587, 0.114))), sum, 1.18));
      ${fx ? `float fw = w.x * uZM[0].x + w.y * uZM[1].x + w.z * uZM[2].x + w.w * uZM[3].x;
      float fr = dot(w, uRef) / tot, fk = clamp(L / max(fr, 0.02), 0.0, 1.0);
      vec3 fg, fc = fxPaint(vRest, normalize(vNormal), normalize(vViewPosition), fk, fg);
      sum = mix(sum, fc * tot, fw / tot);
      pGlow = mix(pGlow, fg * tot * mix(0.35, 1.0, fk), fw / tot);` : ''}
      diffuseColor.rgb = mix(diffuseColor.rgb, sum / tot * diffuse, tot * uFade);
      pGlow *= uFade;
    }
  }
  #endif`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, pSurf.y / max(0.001, pSurf.z), pSurf.z * uFade);')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = mix(metalnessFactor, pSurf.x / max(0.001, pSurf.z), pSurf.z * uFade);')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  float pFr = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.6);
  totalEmissiveRadiance += pGlow + uRim.rgb * uRim.w * pFr * uFade;`);
}
