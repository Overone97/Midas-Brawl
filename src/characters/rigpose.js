// Animations des modèles à vrai squelette (épaules, coudes, poignets, buste,
// genoux). Chaque image fixe des angles à atteindre ; les os les rejoignent
// en douceur, donc on passe d'un geste à l'autre sans à-coup.
// Au repos tous les angles valent 0 (la pose sculptée). Pour un bras droit :
// z > 0 lève le bras sur le côté, x < 0 l'avance. Le gauche est en miroir.
import { damp, clamp, lerp } from '../engine/util.js';

const JOINTS = ['chest', 'head', 'armL', 'elbowL', 'handL', 'armR', 'elbowR', 'handR', 'legL', 'kneeL', 'legR', 'kneeR'];
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function poseRig(m, dt, s, { run, airK, carryK, lean, phase }) {
  const B = m.rigBones, body = m.body, t = m.t;
  const T = m.rigTarget || (m.rigTarget = Object.fromEntries(JOINTS.map((j) => [j, [0, 0, 0]])));
  for (const j of JOINTS) T[j].fill(0);
  const set = (j, x = 0, y = 0, z = 0) => { T[j][0] = x; T[j][1] = y; T[j][2] = z; };
  // Les deux bras en miroir : levée sur le côté, avancée, pli du coude, poignet.
  const arm = (sd, up, fwd = 0, bend = 0, wrist = 0, twist = 0) => {
    const k = sd === 'R' ? 1 : -1;
    set('arm' + sd, -fwd, k * twist, k * up); set('elbow' + sd, -bend * 0.35, 0, k * bend); set('hand' + sd, 0, 0, k * wrist);
  };
  let rate = 16;

  // Attente : respiration, poids qui passe d'un pied à l'autre, pinces qui balancent.
  const br = Math.sin(t * 2.2), wt = Math.sin(t * 1.1), idle = 1 - run;
  const sw = Math.sin(phase), cw = Math.cos(phase);
  set('chest', br * 0.02 * idle + run * 0.06, wt * 0.05 * idle - sw * 0.2 * run, wt * 0.035 * idle);
  set('head', -lean * 0.45 - br * 0.02, Math.sin(t * 0.6) * 0.12 * idle + sw * 0.12 * run, -wt * 0.04 * idle);
  arm('L', 0.08 + br * 0.05 + run * 0.25, sw * 0.75 * run, 0.12 * idle + run * (0.35 + cw * 0.12), br * 0.08);
  arm('R', 0.08 + br * 0.05 + run * 0.25, -sw * 0.75 * run, 0.12 * idle + run * (0.35 - cw * 0.12), br * 0.08);
  set('legL', sw * 0.75 * run); set('legR', -sw * 0.75 * run);
  set('kneeL', Math.max(0, -cw) * 0.6 * run); set('kneeR', Math.max(0, cw) * 0.6 * run);
  if (run > 0.02) { body.rotation.z = cw * 0.05 * run; rate = 24; }

  if (airK > 0.05) { // Saut : bras qui s'ouvrent, jambes repliées
    const f = Math.sin(t * 16) * 0.12;
    arm('L', airK * (1.05 + f), 0.15 * airK, 0.3 * airK, 0.25 * airK); arm('R', airK * (1.05 - f), 0.15 * airK, 0.3 * airK, 0.25 * airK);
    set('legL', -0.6 * airK); set('legR', 0.2 * airK); set('kneeL', 0.7 * airK); set('kneeR', 0.5 * airK);
    set('chest', -0.06 * airK);
  }
  if (s.dash || s.dive) { arm('L', 0.45, -0.7, 0.2); arm('R', 0.45, -0.7, 0.2); rate = 30; }
  if (carryK > 0.05) { arm('L', 1.55 * carryK, 0.25 * carryK, 0.55 * carryK, 0.2); arm('R', 1.55 * carryK, 0.25 * carryK, 0.55 * carryK, 0.2); }
  if (m.swingT > 0) { // Coup : armé derrière l'épaule, puis direct vers l'avant
    const k = 1 - m.swingT / 0.28, hit = ease(0.1, 0.45, k);
    arm('R', lerp(0.8, 0.35, hit), lerp(-0.6, 1.5, hit), lerp(0.7, 0, hit)); arm('L', 0.3, -0.3, 0.4);
    set('chest', 0.05, lerp(-0.35, 0.45, hit)); rate = 45;
  }
  if (s.stun) {
    const w = Math.sin(t * 9);
    arm('L', 0.25 + w * 0.12, 0.1, 0.1, w * 0.3); arm('R', 0.25 - w * 0.12, 0.1, 0.1, -w * 0.3);
    set('chest', 0.08, 0, w * 0.1); set('head', 0.15, w * 0.2, Math.cos(t * 9) * 0.18);
  }

  if (s.defeat != null) {
    const d = s.defeat, sigh = Math.max(0, Math.sin(d * 1.4)) ** 4, w = Math.sin(d * 7);
    body.rotation.x = 0.08 + sigh * 0.08; body.position.y = -sigh * 0.03; body.rotation.z = 0;
    set('chest', 0.12 + sigh * 0.08, 0, 0); set('head', 0.22 + sigh * 0.1, Math.sin(d * 1.3) * 0.35, 0);
    arm('L', -0.05, 0.1, 0, w * 0.06); arm('R', -0.05, 0.1, 0, -w * 0.06);
    // Tape du pied entre deux soupirs.
    const tap = Math.max(0, Math.sin(d * 8)) * (1 - sigh) * ease(-0.2, 0.3, Math.sin(d * 0.9));
    set('legR', -tap * 0.35);
  } else if (s.victory != null) victory(m, s.victory, arm, set);

  for (const j of JOINTS) {
    const r = B[j].rotation, a = T[j];
    r.set(damp(r.x, a[0], rate, dt), damp(r.y, a[1], rate, dt), damp(r.z, a[2], rate, dt));
  }
}

// Victoire : prise d'élan, bond, pinces au-dessus de la tête, puis petite danse.
function victory(m, t, arm, set) {
  const body = m.body;
  const c = t % 3.2;
  body.rotation.x = 0; body.rotation.z = 0;
  if (c < 1.3) {
    const crouch = ease(0, 0.22, c) * (1 - ease(0.22, 0.34, c)), up = ease(0.22, 0.42, c);
    const j = clamp((c - 0.28) / 0.62, 0, 1);
    body.position.y = Math.sin(j * Math.PI) * 0.5 - crouch * 0.03;
    const snap = Math.sin(t * 18) * 0.12 * up;
    arm('L', up * 1.75 - crouch * 0.15, 0.1 * up - crouch * 0.3, up * 0.3, up * 0.35 + snap);
    arm('R', up * 1.75 - crouch * 0.15, 0.1 * up - crouch * 0.3, up * 0.3, up * 0.35 + snap);
    set('chest', crouch * 0.18 - up * 0.08); set('head', crouch * 0.12 - up * 0.12);
    const air = Math.sin(j * Math.PI);
    set('legL', -air * 0.5); set('legR', -air * 0.5); set('kneeL', air * 0.7); set('kneeR', air * 0.7);
  } else {
    // Pas chassés : une pince en l'air, l'autre sur le côté, on alterne.
    const w = Math.sin((c - 1.3) * 6.6), a = Math.abs(w);
    body.position.y = a * 0.07; body.rotation.z = -w * 0.09; body.rotation.y = w * 0.22;
    arm('R', 0.75 + w * 0.8, 0.25, 0.35, w * 0.3); arm('L', 0.75 - w * 0.8, 0.25, 0.35, -w * 0.3);
    set('chest', 0, w * 0.12, w * 0.1); set('head', -0.04, 0, w * 0.1);
    set('legL', -Math.max(0, w) * 0.35, 0, 0); set('legR', -Math.max(0, -w) * 0.35, 0, 0);
  }
}
