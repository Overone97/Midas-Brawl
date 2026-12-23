// Animations des modèles à vrai squelette. Une pose décrit le buste, la tête,
// les jambes et la direction de chaque bras ; tous les personnages partagent ce
// langage, quelle que soit la pose dans laquelle ils ont été sculptés.
// Sources : les animations CC0 de Quaternius (clips-data.js) pour la base
// commune, et des gestes faits main propres à chacun (moves.js).
import * as THREE from 'three';
import { clamp, lerp } from '../engine/util.js';
import { CLIPS, DATA, STRIDE } from './clips-data.js';
import { STYLES } from './moves.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
export const ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const QK = ['chest', 'head', 'legL', 'kneeL', 'legR', 'kneeR', 'spin'], VK = ['uL', 'fL', 'uR', 'fR', 'wL', 'wR', 'pos', 'rot', 'ex'];

let raw = null;
const bytes = () => raw || (raw = Int8Array.from(atob(DATA), (c) => c.charCodeAt(0)));
const e0 = new THREE.Euler(), q0 = Q(), q1 = Q(), q2 = Q(), v0 = V(), v1 = V(), v2 = V();

class Pose {
  constructor(rest) {
    this.rest = rest;
    for (const k of QK) this[k] = Q();
    for (const k of VK) this[k] = V();
  }
  // Pose sculptée d'origine.
  reset() {
    for (const k of QK) this[k].identity();
    for (const k of VK) this[k].set(0, 0, 0);
    for (const k of ['uL', 'fL', 'uR', 'fR']) this[k].copy(this.rest[k]);
    return this;
  }
  mix(o, w) {
    if (w <= 0) return this;
    for (const k of QK) this[k].slerp(o[k], w);
    for (const k of VK) this[k].lerp(o[k], w);
    return this;
  }
  // Langage des gestes faits main.
  chestTo(x = 0, y = 0, z = 0) { this.chest.setFromEuler(e0.set(x, y, z)); }
  headTo(x = 0, y = 0, z = 0) { this.head.setFromEuler(e0.set(x, y, z)); }
  // Bras : e = élévation (0 pend, PI/2 horizontal, PI en l'air), a = 0 sur le côté,
  // PI/2 devant, b = pli du coude, k = poids par rapport à la pose sculptée.
  // fold = 'up' : l'avant-bras remonte (main vers l'oreille) ; 'brow' : main au front.
  arm(sd, e, a = 0, b = 0, k = 1, fold = null) {
    const s = sd === 'R' ? 1 : -1, hi = ease(1.2, 2.2, e);
    v0.set(s * Math.sin(e) * Math.cos(a), -Math.cos(e), Math.sin(e) * Math.sin(a));
    v1.set(-s * lerp(0.25, 1, hi), lerp(0.35, 0.3, hi), lerp(1, 0.35, hi));
    if (fold === 'up') v1.set(-s * 0.05, 1, 0.2); else if (fold === 'brow') v1.set(-s * 0.6, 1, 0.5);
    v1.addScaledVector(v0, -v1.dot(v0)).normalize();
    v1.multiplyScalar(Math.sin(b)).addScaledVector(v0, Math.cos(b));
    this['u' + sd].lerp(v0, k).normalize(); this['f' + sd].lerp(v1, k).normalize();
  }
  arms(e, a, b, k) { this.arm('L', e, a, b, k); this.arm('R', e, a, b, k); }
  wrist(sd, x = 0, y = 0, z = 0) { this['w' + sd].set(x, y, z); }
  // Jambe : x < 0 la lève devant, z l'écarte, knee plie le genou.
  leg(sd, x = 0, knee = 0, z = 0) {
    this['leg' + sd].setFromEuler(e0.set(x, 0, sd === 'R' ? z : -z)); this['knee' + sd].setFromEuler(e0.set(knee, 0, 0));
  }
  move(y = 0, x = 0, z = 0) { this.pos.set(x, y, z); }
  turn(x = 0, y = 0, z = 0) { this.rot.set(x, y, z); }
  // Morceaux souples : ailes, cape, queue (de 0 au repos à 1).
  soft(wing = 0, cape = 0, tail = 0) { this.ex.set(wing, cape, tail); }

  // Animation de la bibliothèque, à l'instant t. arms/legs/body : amplitude.
  clip(name, t, { loop = true, arms = 1, legs = 1, body = 1, L = 1, R = 1 } = {}) {
    const [dur, n, off, src] = CLIPS[name], B = bytes();
    const f = loop ? (((t / dur) % 1) + 1) % 1 * (n - 1) : clamp(t / dur, 0, 1) * (n - 1);
    const i = Math.floor(f), j = Math.min(n - 1, i + 1), k = f - i, a = off + i * STRIDE, b = off + j * STRIDE;
    const at = (o) => lerp(B[a + o], B[b + o], k) / 127;
    const quat = (o, q) => q.set(at(o), at(o + 1), at(o + 2), at(o + 3)).normalize();
    const vec = (o, v) => v.set(at(o), at(o + 1), at(o + 2)).normalize();
    this.pos.set(at(0), at(1), at(2)).multiplyScalar(1.3 * body);
    this.spin.identity().slerp(quat(3, q0), body);
    this.chest.identity().slerp(quat(7, q0), Math.min(1, body)); this.head.identity().slerp(quat(11, q0), Math.min(1, body));
    ['L', 'R'].forEach((sd, s) => {
      const w = arms * (s ? R : L);
      this['u' + sd].lerp(vec(15 + s * 6, v0), w).normalize(); this['f' + sd].lerp(vec(18 + s * 6, v0), w).normalize();
    });
    // Jambes : l'écart avec la pose debout du modèle source, reporté sur la nôtre.
    const r = CLIPS[src ? 'idleBig' : 'idle'][2], ref = (o, v) => v.set(B[r + o], B[r + o + 1], B[r + o + 2]).normalize();
    ['L', 'R'].forEach((sd, s) => {
      q1.setFromUnitVectors(ref(27 + s * 6, v1), vec(27 + s * 6, v0));
      q2.setFromUnitVectors(ref(30 + s * 6, v1), vec(30 + s * 6, v0));
      q2.premultiply(q0.copy(q1).invert());
      this['leg' + sd].identity().slerp(q1, legs); this['knee' + sd].identity().slerp(q2, legs);
    });
    return this;
  }
}

function setup(m) {
  const B = m.rigBones, rest = {};
  for (const sd of 'LR') {
    rest['u' + sd] = B['elbow' + sd].position.clone().normalize();
    rest['f' + sd] = B['hand' + sd].position.clone().normalize();
  }
  const st = STYLES[m.def.id] || STYLES.base;
  let h = 0; for (const c of m.def.id) h = (h * 31 + c.charCodeAt(0)) % 997;
  return { st, cur: new Pose(rest).reset(), out: new Pose(rest).reset(), tmp: new Pose(rest).reset(), seed: h / 997, hip: B.legR.position.y };
}

export function poseRig(m, dt, s, { run, airK, carryK, lean, phase }) {
  const R = m.rigPose || (m.rigPose = setup(m)), { st, cur, tmp } = R, P = R.out, t = m.t, body = m.body;
  const base = STYLES.base, call = (k) => st[k] || base[k];
  const layer = (w, f) => { if (w > 0.01) { tmp.reset(); f(tmp); P.mix(tmp, Math.min(1, w)); } };
  let rate = 14;
  P.reset();
  call('idle')(P, t);
  // De temps en temps, un petit geste à lui pendant l'attente.
  if (st.fidget && run < 0.05 && airK < 0.05 && carryK < 0.05) {
    const [len, gap] = st.fidgetTime || [2.2, 5.5], c = (t + R.seed * gap) % (len + gap) - gap;
    if (c > 0) layer(ease(0, 0.25, c) * (1 - ease(len - 0.35, len, c)), (p) => st.fidget(p, c));
  }
  layer(run, (p) => call('run')(p, phase * (st.cadence || 1), t));
  if (run > 0.3) rate = 26;
  // Un objet tenu (marteau, pioche, trident...) ne balaie pas le visage.
  const grip = (p) => { if (st.grip) for (const sd in st.grip) for (const n of ['u' + sd, 'f' + sd]) p[n].lerp(p.rest[n], st.grip[sd]).normalize(); };
  layer(airK, (p) => { call('air')(p, t, s.vy || 0); grip(p); });
  if (s.dash || s.dive) { layer(1, (p) => { call('dash')(p, t); grip(p); }); rate = 30; }
  layer(carryK, (p) => { p.mix(P, 1); call('carry')(p, t); });
  if (m.swingT > 0) { const k = clamp(1 - m.swingT / 0.28, 0, 1); layer(1, (p) => { p.mix(P, 0.6); call('hit')(p, k); }); rate = 45; }
  if (s.emote != null && run < 0.3) layer(ease(0, 0.2, s.emote) * (1 - ease(1.5, 1.9, s.emote)), (p) => { call('cheer')(p, s.emote); grip(p); });
  if (s.stun) layer(1, (p) => { call('stun')(p, t); grip(p); });
  const show = s.defeat != null || s.victory != null;
  if (show) { P.reset(); if (s.defeat != null) call('lose')(P, s.defeat); else if (s.play) s.play(P, call); else call('win')(P, s.victory); rate = s.play ? 24 : 18; }

  // Chaque os rejoint sa pose en douceur : pas d'à-coup d'un geste à l'autre.
  const k = 1 - Math.exp(-rate * dt);
  // Après un tour complet, on repart de l'angle équivalent au lieu de se dévisser.
  cur.rot.y += Math.round((P.rot.y - cur.rot.y) / (Math.PI * 2)) * Math.PI * 2;
  for (const n of QK) cur[n].slerp(P[n], k);
  for (const n of VK) cur[n].lerp(P[n], k);
  const B = m.rigBones;
  B.chest.quaternion.copy(cur.chest); B.head.quaternion.copy(cur.head);
  B.legL.quaternion.copy(cur.legL); B.kneeL.quaternion.copy(cur.kneeL); B.legR.quaternion.copy(cur.legR); B.kneeR.quaternion.copy(cur.kneeR);
  for (const sd of 'LR') {
    const u = v0.copy(cur['u' + sd]).normalize(), f = v1.copy(cur['f' + sd]).normalize();
    // Un bras sculpté plié ne se tend pas tout à fait, sinon le coude s'étire.
    const c = u.dot(f), lim = st.minBend ? Math.cos(st.minBend) : 1;
    if (c > lim) {
      v2.copy(f).addScaledVector(u, -c); if (v2.lengthSq() < 1e-4) v2.set(0, 0, 1).addScaledVector(u, -u.z);
      f.copy(u).multiplyScalar(lim).addScaledVector(v2.normalize(), Math.sin(st.minBend));
    }
    const qu = q0.setFromUnitVectors(cur.rest['u' + sd], u);
    B['arm' + sd].quaternion.copy(qu);
    q1.setFromUnitVectors(v2.copy(cur.rest['f' + sd]).applyQuaternion(qu), f).multiply(qu);
    B['elbow' + sd].quaternion.copy(q2.copy(qu).invert().multiply(q1));
    const w = cur['w' + sd]; B['hand' + sd].rotation.set(w.x, w.y, w.z);
    // L'objet tenu garde à peu près son aplomb quand le bras se lève.
    const up = st.upright && st.upright[sd];
    if (up) B['hand' + sd].quaternion.multiply(q2.identity().slerp(q1.invert(), up));
  }
  body.position.set(cur.pos.x, cur.pos.y, cur.pos.z);
  body.rotation.set(cur.rot.x + (show ? 0 : lean), cur.rot.y + (m.swingT > 0 ? Math.sin((1 - m.swingT / 0.28) * Math.PI) * (st.hitTurn ?? 0) : 0), cur.rot.z + (s.stun ? Math.sin(t * 14) * 0.1 : 0));
  if (Math.abs(cur.spin.w) < 0.99999) { // rotation autour du bassin, pas des pieds
    body.quaternion.multiply(cur.spin);
    v0.set(0, R.hip, 0); body.position.add(v0).sub(v1.copy(v0).applyQuaternion(cur.spin));
  }
  // Morceaux souples.
  const [wing, cape, tail] = [cur.ex.x, cur.ex.y, cur.ex.z];
  if (B.wingL) { const w = Math.sin(t * (4 + wing * 18)) * (0.12 + wing * 0.4) - 0.05; B.wingL.rotation.set(0, w, w * 0.5); B.wingR.rotation.set(0, -w, -w * 0.5); }
  const wind = Math.sin(t * 2.1) * 0.03 + Math.sin(t * 13) * 0.05 * Math.min(1, cape + run);
  if (B.cape) B.cape.rotation.set(0.02 + wind + run * 0.3 + airK * 0.35 + cape * 0.5, 0, Math.sin(t * 1.4) * 0.03);
  if (B.coat) B.coat.rotation.set(wind + run * 0.25 + airK * 0.3 + cape * 0.4, 0, 0);
  if (B.tail) B.tail.rotation.set(airK * 0.3, Math.sin(t * (2 + run * 6 + tail * 6)) * (0.12 + run * 0.12 + tail * 0.25), 0);
}
