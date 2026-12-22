// Gestes des personnages. `base` = ce que tout le monde sait faire ; chacun
// remplace ce qu'il veut et ajoute sa touche (fidget = petit geste d'attente,
// win = victoire, lose = défaite). Langage des poses : voir rigpose.js.
// Bras L = à gauche quand le personnage nous fait face.
import { ease } from './rigpose.js';

const { sin, cos, abs, max, min, floor, PI } = Math;
const bump = (a, b, x) => { const t = (x - a) / (b - a); return t <= 0 || t >= 1 ? 0 : sin(t * PI); };
const pulse = (x) => max(0, sin(x));

// Bond de joie : élan, saut, réception. Renvoie [élan, montée, hauteur 0-1].
function leap(p, c, h = 0.5) {
  const crouch = ease(0, 0.22, c) * (1 - ease(0.22, 0.34, c)), up = ease(0.2, 0.42, c), j = min(1, max(0, (c - 0.28) / 0.62)), a = sin(j * PI);
  p.move(a * h - crouch * 0.04); p.chestTo(crouch * 0.2 - up * 0.08); p.headTo(crouch * 0.12 - up * 0.12);
  p.leg('L', -a * 0.5 - crouch * 0.3, a * 0.8 + crouch * 0.5); p.leg('R', -a * 0.5 - crouch * 0.3, a * 0.8 + crouch * 0.5);
  return [crouch, up, a];
}
// Pas de danse d'un pied sur l'autre ; w de -1 à 1.
function sway(p, w, { bob = 0.06, tilt = 0.09, twist = 0.22, knee = 0.5 } = {}) {
  p.move(abs(w) * bob); p.turn(0, w * twist, -w * tilt);
  p.leg('L', -max(0, w) * 0.45, max(0, w) * knee); p.leg('R', -max(0, -w) * 0.45, max(0, -w) * knee);
  p.chestTo(0, w * 0.1, w * 0.1); p.headTo(-0.04, 0, w * 0.1);
}
const breathe = (p, t, k = 1) => {
  const b = sin(t * 2.2), w = sin(t * 1.1);
  p.move(b * 0.006); p.chestTo(b * 0.02 * k, w * 0.05 * k, w * 0.03 * k); p.headTo(-b * 0.02, sin(t * 0.6) * 0.14 * k, -w * 0.04 * k);
  p.wrist('L', 0, 0, b * 0.06); p.wrist('R', 0, 0, -b * 0.06);
};
// Course de la bibliothèque, dosée par personnage.
const runner = (o = {}) => (p, ph) => {
  const { clip = 'runBig', arms = 0.8, legs = 0.75, L = 1, R = 1, bob = 0.06, roll = 0.04, lean = 0.06 } = o, c = cos(ph);
  p.clip(clip, (ph / (PI * 2)) * CLIP_LEN[clip], { arms, legs, body: 0, L, R });
  p.move(abs(sin(ph)) * bob); p.turn(lean, 0, c * roll); p.chestTo(0.04, -sin(ph) * 0.16, 0); p.headTo(-lean * 0.6, sin(ph) * 0.1, 0);
};
const CLIP_LEN = { runBig: 0.542, run: 0.792, walk: 1.333, walkBig: 1 };

const base = {
  idle: (p, t) => breathe(p, t),
  run: runner(),
  air(p, t) {
    p.clip('fall', t, { arms: 0.35, legs: 0.6, body: 0 });
    const f = sin(t * 16) * 0.12;
    p.arm('L', 1.7 + f, 0.2, 0.3, 0.8); p.arm('R', 1.7 - f, 0.2, 0.3, 0.8); p.chestTo(-0.06);
    p.leg('L', -0.7, 0.8); p.leg('R', 0.15, 0.6);
  },
  dash(p) { p.arms(0.9, -1.1, 0.1, 0.9); p.chestTo(0.12); p.headTo(-0.3); p.leg('L', 0.5, 0.3); p.leg('R', -0.6, 0.5); },
  carry(p) { p.arms(2.75, 0.4, 0.25, 1); p.headTo(-0.05); },
  // Coup de poing : armé derrière l'épaule, puis direct vers l'avant.
  hit(p, k) {
    const h = ease(0.1, 0.45, k);
    p.arm('R', 1.1 + h * 0.45, -0.7 + h * 2.2, 1.6 * (1 - h)); p.arm('L', 0.7, 0.9, 1.4, 0.8); p.chestTo(0.05, -0.4 + h * 0.9);
    p.leg('R', 0.3 * h); p.leg('L', -0.4 * h, 0.2);
  },
  stun(p, t) {
    const w = sin(t * 9); p.clip('hitBig', t * 0.5, { arms: 0.3, legs: 0.5, body: 0.3 });
    p.arm('L', 0.7 + w * 0.15, 0.2, 0.2, 0.6); p.arm('R', 0.7 - w * 0.15, 0.2, 0.2, 0.6);
    p.wrist('L', 0, 0, w * 0.3); p.wrist('R', 0, 0, -w * 0.3); p.chestTo(0.08, 0, w * 0.1); p.headTo(0.15, w * 0.2, cos(t * 9) * 0.18);
  },
  // Réaction à une emote : grand signe de la main.
  cheer(p, t) { p.clip('waveBig', t, { arms: 0.9, legs: 0.5, body: 0.6 }); p.soft(0.4); },
  win(p, t) { const [cr, up] = leap(p, t % 1.4); p.arms(0.6 + up * 2.1 - cr * 0.3, 0.3, 0.2); },
  // Gros soupir, tête basse, tape du pied.
  lose(p, t) {
    breathe(p, t, 0.5); const s = pulse(t * 1.4) ** 4, w = sin(t * 7);
    p.move(-s * 0.02); p.turn(0.05 + s * 0.06); p.chestTo(0.14 + s * 0.1); p.headTo(0.28 + s * 0.12, sin(t * 1.3) * 0.35, 0);
    p.arms(0.25, 0.4, 0.15, 0.8); p.wrist('L', 0, 0, w * 0.06); p.wrist('R', 0, 0, -w * 0.06);
    p.leg('R', -pulse(t * 8) * (1 - s) * ease(-0.2, 0.3, sin(t * 0.9)) * 0.35);
  },
};

// Défaites partagées.
const sob = (p, t) => { // pleure dans ses mains
  const w = sin(t * 11) * 0.03, s = ease(0, 0.5, t);
  p.chestTo(0.2 * s, 0, w); p.headTo(0.35 * s + w, 0, w * 2); p.arms(1.15, 1.15, 2.1, s); p.move(-0.01 * s + w * 0.15); p.leg('L', -0.12, 0.2); p.leg('R', -0.12, 0.2);
};
const tantrum = (p, t) => { // trépigne de rage
  const c = t % 3.4, r = ease(0, 0.2, c) * (1 - ease(2.2, 2.5, c)), w = sin(t * 15);
  p.arms(0.75, 0.9, 1.3 + w * 0.3 * r, 0.7); p.chestTo(0.15 + 0.05 * w * r, 0.12 * w * r); p.headTo(0.12, w * 0.18 * r, 0);
  p.leg('L', -max(0, w) * 0.7 * r, max(0, w) * 0.7 * r); p.leg('R', -max(0, -w) * 0.7 * r, max(0, -w) * 0.7 * r); p.move(abs(w) * 0.03 * r); p.soft(0, 0.3, r);
};
const faint = (p, t) => { // main au front, vacille, tombe assis en arrière, se relève
  const c = t % 6, f = ease(1.1, 1.6, c) * (1 - ease(4.4, 5, c)), d = ease(0, 0.4, c), w = sin(c * 5) * (1 - f);
  p.turn(-1.35 * f, 0, w * 0.1 * d); p.move(0.12 * f, 0, -0.1 * f); p.chestTo(-0.12 * d); p.headTo(-0.25 * d + 0.2 * f, 0, w * 0.12);
  p.arm('R', 1.7 - f * 0.1, 0.5 - 0.3 * f, 1.95 * (1 - f), d, 'brow'); p.arm('L', 0.9 + f * 0.6, 0.1, 0.2, d);
  p.leg('L', -0.35 * f, 0.2 * f, 0.1 * f); p.leg('R', -0.55 * f - pulse(c * 9) * 0.2 * f, 0.2 * f, 0.1 * f);
};
const refuse = (p, t) => { p.clip('no', t, { arms: 0.5, legs: 0.4, body: 0.9 }); p.headTo(0.12, sin(t * 4.5) * 0.45, 0); };

export const STYLES = {
  base,

  // Orso : forgeron solide. Frappe l'enclume, gagne à coups de marteau.
  orso: {
    grip: { L: 0.5 }, upright: { L: 0.3 },
    run: runner({ clip: 'walkBig', arms: 0.7, L: 0.35, legs: 0.85, bob: 0.05, roll: 0.07 }),
    carry(p) { p.arm('R', 2.8, 0.4, 0.2); p.arm('L', 1.2, 0.9, 1.2, 0.5); },
    hit(p, k) { const h = ease(0.15, 0.5, k); p.arm('L', 2.6 - h * 1.5, 0.9 + h * 0.5, 0.9 * (1 - h)); p.arm('R', 0.7, 0.5, 0.8, 0.6); p.chestTo(-0.2 + h * 0.5, 0.3 - h * 0.5); },
    fidget(p, t) { const h = sin(t * 5.5); breathe(p, t); p.arm('L', 1.35 + h * 0.35, 1.2, 0.9 + h * 0.3, 0.9); p.arm('R', 0.7, 1, 1.5, 0.8); p.headTo(0.1, -0.2, 0); p.chestTo(0.06 - h * 0.05); },
    win(p, t) {
      const c = t % 3;
      if (c < 1.8) { // trois coups de marteau, le sol tremble
        const h = (c % 0.6) / 0.6, up = ease(0, 0.45, h) * (1 - ease(0.5, 0.66, h)), hit = bump(0.62, 0.95, h);
        p.arm('L', 1.0 + up * 1.8, 1.2, 0.3 + up * 0.8); p.arm('R', 1.0 + up * 1.7, 1.2, 0.4 + up * 0.8); p.chestTo(0.3 - up * 0.5); p.headTo(-0.1 + up * 0.1); p.move(hit * 0.1 + up * 0.03); p.leg('L', -0.2, 0.3, 0.1); p.leg('R', -0.2, 0.3, 0.1);
      } else { const w = sin((c - 1.8) * 10); p.arm('L', 2.75, 0.2, 0.1); p.arm('R', 2.3, 0.2, 0.9); p.chestTo(-0.14); p.headTo(-0.2, 0, w * 0.08); p.move(abs(w) * 0.04); }
    },
  },

  // Nanou : la banane qui se tortille de partout.
  nanou: {
    idle(p, t) { breathe(p, t, 1.4); const w = sin(t * 2); p.chestTo(0, 0, w * 0.07); p.headTo(0, 0, w * 0.1); p.arm('L', 0.75 + w * 0.1, 0.2, 0.2, 0.5); p.arm('R', 0.75 - w * 0.1, 0.2, 0.2, 0.5); },
    run: runner({ arms: 0.7, legs: 0.9, bob: 0.1, roll: 0.16, lean: 0 }),
    fidget(p, t) { const w = sin(t * 7); sway(p, w, { bob: 0.05, tilt: 0.12 }); p.arm('L', 1.5 + w * 0.5, 0.3, 0.8); p.arm('R', 1.5 - w * 0.5, 0.3, 0.8); },
    win(p, t) {
      const c = t % 4, w = sin(t * 7);
      if (c < 2.6) { sway(p, w, { bob: 0.1, tilt: 0.16, twist: 0.35 }); p.chestTo(0, 0, w * 0.22); p.headTo(0, 0, w * 0.3); p.arm('L', 2.3 + w * 0.5, 0.2, 0.4); p.arm('R', 2.3 - w * 0.5, 0.2, 0.4); }
      else { const k = ease(2.6, 3.7, c), a = bump(2.6, 3.7, c); p.turn(0, k * PI * 2, 0); p.move(a * 0.55); p.arms(2.7, 0.2, 0.1); p.leg('L', -0.4 * a, 0.6 * a, 0.3 * a); p.leg('R', -0.4 * a, 0.6 * a, 0.3 * a); }
    },
    lose: sob,
  },

  // Moutardo : bateleur de fête foraine.
  moutardo: {
    run: runner({ arms: 0.8, legs: 0.9, bob: 0.08, roll: 0.13, lean: 0 }),
    fidget(p, t) { const w = sin(t * 9); breathe(p, t); p.arm('L', 2.5, 0.3, 0.3 + w * 0.3); p.arm('R', 1.5, 1.2, 0.3, 0.8); p.chestTo(0, -0.12, 0.06); p.headTo(0, 0, 0.08); },
    win(p, t) {
      const c = t % 3.6, w = sin(t * 8);
      if (c < 1.6) { sway(p, w, { bob: 0.05, tilt: 0.12, twist: 0.1 }); p.arm('L', 0.95, 0.9, 1.7); p.arm('R', 0.95, 0.9, 1.7); p.chestTo(-0.1, 0, w * 0.08); } // se tient le ventre et rit
      else { const [cr, up] = leap(p, c - 1.6, 0.4); p.arm('L', 0.6 + up * 2.1 - cr * 0.3, 0.2, 0.1); p.arm('R', 0.6 + up * 1.1, 0.2, 0.1); }
    },
    lose: faint,
  },

  // Tutti Bandelette : DJ, un écouteur à la main.
  bandelette: {
    idle(p, t) { breathe(p, t); const b = pulse(t * 6.3); p.headTo(b * 0.12, sin(t * 0.6) * 0.12, 0); p.move(-b * 0.012); p.leg('L', -0.05 * b, 0.12 * b); p.leg('R', -0.05 * b, 0.12 * b); }, // suit le rythme
    fidget(p, t) { const s = sin(t * 12) * 0.25; p.arm('R', 1.0, 0.9, 1.0 + s); p.arm('L', 1.5, 0.1, 1.95, 1, 'up'); p.headTo(0.12 + pulse(t * 6.3) * 0.12, -0.2, -0.18); p.chestTo(0.1); }, // scratche
    win(p, t) {
      const b = t * 7, w = sin(b / 2), up = pulse(b) ** 0.6;
      if (t % 5 < 3.2) { sway(p, w, { bob: 0.07, tilt: 0.06, twist: 0.3 }); p.arm('L', 1.5, 0.1, 1.95, 1, 'up'); p.arm('R', 1.6 + up * 0.8, 0.1, 1.4 - up * 1.3, 1, 'up'); p.headTo(up * 0.2, 0, -0.12); }
      else { p.arms(2.5 - up * 0.4, 0, 0.2 + up * 0.6, 1);  p.chestTo(up * 0.12); p.headTo(up * 0.25); p.move(up * 0.18); p.leg('L', -up * 0.2, up * 0.4); p.leg('R', -up * 0.2, up * 0.4); }
    },
    lose(p, t) { base.lose(p, t); p.arm('L', 1.3, 0.1, 1.9, 0.7, 'up'); },
  },

  // Rouage : automate, tout est saccadé.
  rouage: {
    idle(p, t) { const q = floor(t * 1.2), a = ease(0, 0.18, (t * 1.2) % 1), h = (n) => sin(n * 2.4) * 0.35, y = h(q - 1) + (h(q) - h(q - 1)) * a; p.headTo(0, y, 0); p.chestTo(0, y * 0.2, 0); p.arms(0.25, 0.5, 0.5, 0.35); },
    run: runner({ clip: 'walkBig', arms: 0.9, legs: 1, bob: 0.05, roll: 0.09, lean: 0 }),
    fidget(p, t) { p.headTo(0, ease(0.2, 1.7, t) * PI * 2, 0); p.arms(1.55, 0.2, 1.5); }, // la tête fait un tour complet
    win(p, t) { // danse du robot
      const n = t * 3.2, q = floor(n), a = ease(0, 0.3, n - q), S = [[1.57, 1.57, 1.57, 1.57], [2.6, 0.1, 1.2, 1.57], [1.57, 0.1, 1.57, 0.1], [1.2, 1.57, 2.6, 0.1]], x = S[((q % 4) + 4) % 4], y = S[(((q - 1) % 4) + 4) % 4], m = (i) => y[i] + (x[i] - y[i]) * a;
      p.arm('L', m(0), 0.15, m(1)); p.arm('R', m(2), 0.15, m(3)); const s = q % 2 ? 1 : -1, w = -s + 2 * s * a;
      p.turn(0, w * 0.3, 0); p.headTo(0, -w * 0.45, 0); p.chestTo(0, w * 0.15, 0); p.leg('L', -max(0, w) * 0.4, max(0, w) * 0.5); p.leg('R', -max(0, -w) * 0.4, max(0, -w) * 0.5); p.move(bump(0, 0.6, n - q) * 0.07);
    },
    lose(p, t) { // plus de batterie, puis redémarrage en sursaut
      const c = t % 5, d = ease(0, 1.6, c) * (1 - ease(3.9, 4.05, c)), j = c > 4 && c < 4.6 ? sin(t * 60) * 0.06 : 0;
      p.chestTo(0.5 * d + j); p.headTo(0.55 * d, j * 4, 0); p.arms(0.35 + j, 1.4, 0.1, 0.9 * d); p.leg('L', -0.25 * d, 0.5 * d); p.leg('R', -0.25 * d, 0.5 * d); p.move(-0.03 * d);
    },
  },

  // Bambou : kung-fu avec son bâton.
  bambou: {
    grip: { R: 0.75 }, upright: { R: 0.85 }, minBend: 0.95,
    run: runner({ arms: 0.8, R: 0.3, legs: 0.9, bob: 0.08, roll: 0.1 }),
    carry(p) { p.arm('L', 2.7, 0.5, 0.3); },
    hit(p, k) { const h = ease(0.1, 0.45, k); p.arm('L', 1 + h * 0.5, 0.9 + h * 0.6, 1.8 * (1 - h)); p.chestTo(0, 0.4 - h * 0.8); p.leg('L', -0.5 * h, 0.2); },
    fidget(p, t) { const h = ease(0.4, 0.6, t % 1.1) * (1 - ease(0.8, 1.05, t % 1.1)); p.arm('L', 1.1 + h * 0.4, 1.4, 1.9 * (1 - h)); p.arm('R', 0.9, 0.8, 1, 0.4); p.chestTo(0.05, 0.3 - h * 0.55); p.headTo(0, -0.1); p.leg('L', -0.3 * h, 0.3 * h, 0.15); p.leg('R', 0, 0.1, 0.15); p.move(-0.01); },
    win(p, t) {
      const c = t % 4.2;
      if (c < 1.2) { const h = pulse(c * 10.4); p.arm('L', 1.5, 1.4, 1.7 * (1 - h)); p.arm('R', 1.1, 1.0, 0.8, 0.6); p.chestTo(0, 0.35 - h * 0.6); p.leg('L', -0.4 * h, 0.4 * h, 0.12); p.leg('R', 0, 0.15, 0.12); }
      else if (c < 2.3) { const k = ease(1.25, 2.15, c), a = bump(1.25, 2.15, c); p.turn(0, -k * PI * 2, 0); p.move(a * 0.45); p.leg('L', -1.2 * a, 0.1, 0.5 * a); p.leg('R', 0.3 * a, 0.8 * a); p.arm('L', 1.9, 0, 0.2, 0.9); p.arm('R', 1.9, 0, 0.2, 0.8); } // coup de pied retourné
      else { const w = sin(c * 3) * 0.03; p.arm('R', 2.5 + w, 0.3, 0.1, 0.9); p.arm('L', 1.5, 1.3, 0.4 + w); p.leg('L', -0.8, 1.1); p.headTo(-0.08, 0, 0.1); p.turn(0, 0.2, w); } // la grue
    },
    lose: tantrum,
  },

  // Gorgo : tout en épaules.
  gorgo: {
    minBend: 0.7,
    idle(p, t) { breathe(p, t, 1.2); const b = sin(t * 2.2); p.arm('L', 0.9 + b * 0.05, 0.5, 0.9, 0.35); p.arm('R', 0.9 + b * 0.05, 0.5, 0.9, 0.35); },
    run: runner({ arms: 0.7, legs: 0.8, bob: 0.08, roll: 0.1, lean: 0.16 }),
    fidget(p, t) { const w = sin(t * 14); p.arm('L', 1.0, 1.0, 1.8 - max(0, w) * 0.6); p.arm('R', 1.0, 1.0, 1.8 - max(0, -w) * 0.6); p.chestTo(-0.12, w * 0.08); p.headTo(-0.15); },
    win(p, t) {
      const c = t % 3.2, w = sin(t * 17);
      if (c < 1.7) { p.arm('L', 1.0, 1.0, 1.9 - max(0, w) * 0.8); p.arm('R', 1.0, 1.0, 1.9 - max(0, -w) * 0.8); p.chestTo(-0.18, w * 0.12); p.headTo(-0.25, w * 0.06); p.move(abs(w) * 0.03); }
      else { const [cr, up] = leap(p, c - 1.7, 0.45); p.arms(0.7 + up * 1.8 - cr * 0.3, 0.2, 0.7); }
    },
    lose: tantrum,
  },

  // Pépita : toujours prête pour un filon.
  pepita: {
    grip: { L: 0.97 },
    run: runner({ clip: 'run', arms: 0.75, L: 0.15, legs: 0.85, bob: 0.07 }),
    carry(p) { p.arm('R', 2.85, 0.4, 0.15); },
    air(p, t) { base.air(p, t); },
    hit(p, k) { const h = ease(0.1, 0.45, k); p.arm('R', 1.1 + h * 0.45, -0.7 + h * 2.2, 1.6 * (1 - h)); p.chestTo(0.05, -0.4 + h * 0.9); p.leg('L', -0.4 * h, 0.2); },
    fidget(p, t) { breathe(p, t); p.arm('R', 1.6, 0.5, 2.1, ease(0, 0.4, t), 'brow'); p.headTo(-0.06, sin(t * 2.2) * 0.5, 0); p.chestTo(0.05, sin(t * 2.2) * 0.12); }, // cherche l'or au loin
    win(p, t) {
      const c = t % 3.4;
      if (c < 1.3) { const [cr, up] = leap(p, c, 0.5); p.arm('R', 0.5 + up * 2.3 - cr * 0.2, 0.2, 0.2); p.arm('L', 1.5, 0.9, 1.3, up * 0.6); }
      else { const w = sin((c - 1.3) * 9); sway(p, w, { bob: 0.08, tilt: 0.07 }); p.arm('R', 1.3, 0.9, 1.5 + w * 0.3); p.arm('L', 1.2, 0.8, 1.4, 0.35); } // petite gigue
    },
    lose(p, t) { p.clip('no', t, { arms: 0.4, legs: 0.4, body: 0.6, L: 0 }); p.headTo(0.2, sin(t * 3) * 0.3, 0); p.leg('R', -pulse(t * 4) * 0.5, 0); }, // shoote dans un caillou
  },

  // Baron Clinquant : manières et courbettes.
  clinquant: {
    grip: { L: 0.4, R: 0.55 }, upright: { L: 0.45 }, minBend: 0.3,
    run: runner({ clip: 'walk', arms: 0.6, L: 0.45, legs: 0.95, bob: 0.03, roll: 0.03, lean: -0.05 }), cadence: 0.9,
    carry(p) { p.arm('R', 2.85, 0.4, 0.15); },
    hit(p, k) { const h = ease(0.1, 0.5, k); p.arm('L', 1.2 + h * 0.3, -0.4 + h * 1.9, 1.2 * (1 - h)); p.chestTo(0.05, 0.4 - h * 0.8); p.leg('L', -0.4 * h); },
    fidget(p, t) { const d = ease(0.2, 0.7, t); p.arm('R', 1.75, 0.3, 1.75, d, 'up'); p.headTo(0.18 * bump(0.7, 1.8, t), -0.15, 0.05); p.chestTo(0.05); }, // soulève son chapeau
    win(p, t) {
      const c = t % 4.2;
      if (c < 2) { const d = ease(0.2, 0.8, c) * (1 - ease(1.5, 1.95, c)); p.chestTo(0.75 * d); p.headTo(0.25 * d); p.arm('R', 0.9, 1.0, 1.7, d); p.arm('L', 1.5 * d + 0.4, -0.2, 0.1, 0.9 * d); p.leg('L', 0.35 * d, 0.1 * d); p.leg('R', -0.15 * d, 0.1 * d); p.soft(0, d * 0.6); } // la révérence
      else { const w = sin((c - 2) * 8.5); sway(p, w, { bob: 0.07, tilt: 0.05, twist: 0.4 }); p.arm('L', 2.0 + w * 0.5, 0.3, 0.3, 0.9); p.arm('R', 1.0, 0.4, 1.6); } // claquettes, canne en l'air
    },
    lose: faint,
  },

  // Séraphin : léger, il vole dès qu'il peut.
  seraphin: {
    idle(p, t) { breathe(p, t); p.move(0.03 + sin(t * 2.2) * 0.02); p.soft(0.15); },
    run(p, ph, t) { p.arms(1.1, -0.6, 0.2, 0.8); p.move(0.16 + sin(t * 5) * 0.03); p.turn(0.32, 0, cos(ph) * 0.04); p.headTo(-0.3); p.leg('L', 0.55 + sin(ph) * 0.2, 0.5); p.leg('R', 0.55 - sin(ph) * 0.2, 0.5); p.soft(0.8); },
    air(p, t) { const f = sin(t * 14) * 0.25; p.arms(1.75 + f, 0.1, 0.1); p.leg('L', 0.2, 0.6); p.leg('R', 0.35, 0.4); p.headTo(-0.1); p.soft(1); },
    fidget(p, t) { p.clip('wave', t, { arms: 0.9, legs: 0, body: 0.3 }); p.move(0.14 * bump(0, 2.2, t)); p.soft(0.7); },
    win(p, t) { const c = t % 4, u = ease(0, 1, c) * (1 - ease(3.3, 3.9, c)); p.move(u * 0.55 + sin(t * 4) * 0.03); p.turn(0, ease(1, 3.2, c) * PI * 2, 0); p.arms(0.8 + u * 1.3, 0.3, 0.15); p.headTo(-0.2 * u); p.leg('L', 0.25 * u, 0.6 * u); p.leg('R', 0.05 * u, 0.2 * u); p.soft(0.3 + u * 0.7); },
    lose: sob,
  },

  // Ombrax : ricane, trident au poing.
  ombrax: {
    grip: { R: 0.5 }, upright: { R: 0.8 },
    run: runner({ arms: 0.8, R: 0.35, legs: 0.85, bob: 0.08, lean: 0.14 }),
    carry(p) { p.arm('L', 2.8, 0.4, 0.2); },
    hit(p, k) { const h = ease(0.1, 0.45, k); p.arm('R', 0.8 + h * 0.6, 0.2 + h * 1.2, 1.3 * (1 - h) + 0.1, 0.9); p.chestTo(0.05, -0.35 + h * 0.8); p.leg('R', -0.4 * h, 0.2); p.wrist('R', h * 1.1); },
    fidget(p, t) { const w = sin(t * 13); p.arm('L', 1.1, 1.1, 1.8 + w * 0.1); p.chestTo(0.12 + w * 0.03, 0, 0); p.headTo(0.1 + w * 0.06, 0.15, 0.12); p.move(abs(w) * 0.012); p.soft(0, 0, 1); }, // ricanement
    win(p, t) {
      const c = t % 3.4, w = sin(t * 14);
      if (c < 1.7) { p.chestTo(-0.25 + w * 0.05); p.headTo(-0.3 + w * 0.07, 0, 0); p.arms(1.0, 0.4, 1.1 + w * 0.1, 0.8); p.move(abs(w) * 0.03); } // rire diabolique
      else { const b = pulse((c - 1.7) * 9.2); sway(p, sin((c - 1.7) * 9.2 / 1), { bob: 0.12, tilt: 0.05 }); p.arm('R', 1.9 + b * 0.5, 0.4, 0.4, 0.9); p.arm('L', 1.8 + b * 0.6, 0.3, 0.9); }
      p.soft(0, 0, 1);
    },
    lose: tantrum,
  },

  // Nixie : magie de l'eau.
  nixie: {
    grip: { L: 0.5 }, upright: { L: 0.75 },
    run: runner({ clip: 'run', arms: 0.7, L: 0.35, legs: 0.8, bob: 0.07 }),
    carry(p) { p.arm('R', 2.8, 0.4, 0.15); p.arm('L', 1.9, 0.6, 0.8, 0.7); },
    hit(p, k) { const h = ease(0.1, 0.5, k); p.arm('L', 1.9 - h * 0.4, 0.5 + h * 0.8, 1.2 * (1 - h)); p.chestTo(0.05, 0.35 - h * 0.6); p.soft(0, h); },
    fidget(p, t) { const a = t * 4.5; p.arm('L', 1.6 + sin(a) * 0.35, 1.0 + cos(a) * 0.4, 0.5, 0.9); p.arm('R', 1.2, 0.6, 1.1, 0.6); p.headTo(-0.05, 0.2, 0.06); p.soft(0, 0.3); }, // trace un cercle magique
    win(p, t) {
      const c = t % 3.8, k = ease(0.5, 1.9, c), a = bump(0.4, 2, c), w = sin(t * 5);
      p.turn(0, k * PI * 2, 0); p.move(a * 0.35); p.arm('L', 1.6 + ease(0.2, 0.7, c) * 1.0, 0.4, 0.2, 0.95); p.arm('R', 1.5 + a * 0.4 + w * 0.12, 0.2, 0.3, 0.9); p.chestTo(-0.06, 0, w * 0.05); p.headTo(-0.1, 0, w * 0.08); p.leg('L', -0.3 * a, 0.6 * a); p.leg('R', 0.2 * a, 0.3 * a); p.soft(0, a);
    },
    lose: sob,
  },

  // Séléna : court comme une ninja, frappe comme l'éclair.
  selena: {
    grip: { L: 0.5 },
    run(p, ph) { runner({ clip: 'run', arms: 0, legs: 0.95, bob: 0.05, lean: 0.24, roll: 0.02 })(p, ph); p.arm('R', 1.0, -1.15, 0.1, 0.9); p.arm('L', 0.95, -0.9, 0.2, 0.75); p.headTo(-0.25); },
    carry(p) { p.arm('R', 2.8, 0.4, 0.15); },
    hit(p, k) { const h = ease(0.1, 0.45, k); p.arm('L', 1.7 - h * 0.3, -0.3 + h * 2.4, 0.9 * (1 - h)); p.arm('R', 0.9, -0.6, 0.4, 0.8); p.chestTo(0.1, 0.5 - h); p.leg('L', -0.5 * h, 0.3); p.soft(0, h); },
    fidget(p, t) { const k = ease(0, 0.4, t); p.arm('L', 1.45, 1.35, 0.7, k * 0.9); p.arm('R', 1.3, 1.3, 1.5, k * 0.8); p.headTo(0.12, sin(t * 2.6) * 0.3, 0); p.chestTo(0.12, 0.15); p.leg('L', -0.2 * k, 0.3 * k); p.leg('R', -0.1 * k, 0.3 * k); p.move(-0.025 * k); }, // examine sa lame
    win(p, t) {
      const c = t % 3.8;
      if (c < 0.95) { p.clip('roll', c * 1.4, { loop: false, arms: 0.35, legs: 0.7, body: 0.9 }); p.pos.y += 0.1 * bump(0, 0.95, c); }
      else if (c < 2) { const h = (c - 0.95) / 0.5, q = h % 1, k = ease(0.1, 0.55, q), s = h >= 1 ? -1 : 1; p.arm('L', 1.6, 0.6 + s * (k - 0.5) * 2.2, 0.3); p.arm('R', 1.2, -0.4, 0.3, 0.8); p.chestTo(0.08, s * (0.5 - k)); p.leg('L', -0.4, 0.3); p.leg('R', 0.3, 0.1); p.soft(0, 0.6); }
      else { const w = sin(c * 3) * 0.03; p.arm('L', 2.5 + w, 0.1, 0.1, 0.95); p.arm('R', 1.0, 0.6, 1.5); p.chestTo(-0.05, -0.2); p.headTo(0.05, 0.2); p.leg('L', -0.25, 0.35, 0.05); p.leg('R', 0.2, 0.05, 0.05); p.soft(0, 0.4); }
    },
    lose: refuse,
  },

  // Krokus : démarche de vieux loup de mer sur sa jambe de bois.
  krokus: {
    run(p, ph) { runner({ clip: 'walkBig', arms: 0.75, legs: 0.85, bob: 0.05, roll: 0.14, lean: 0.05 })(p, ph); p.kneeL.identity(); },
    fidget(p, t) { const w = sin(t * 3); p.arm('R', 1.6, 0.6, 2.0, ease(0, 0.4, t), 'brow'); p.headTo(-0.05, w * 0.5, 0); p.chestTo(0.08, w * 0.15); p.soft(0, 0, 0.5); }, // guette l'horizon
    win(p, t) { // gigue du pirate
      const c = t % 4, w = sin(t * 8);
      if (c < 2.6) { p.arm('L', 0.95, 0.35, 1.7, 0.6); p.arm('R', 2.3 + w * 0.2, 0.2, 0.7); p.move(abs(w) * 0.12); p.turn(0, w * 0.3, w * 0.06); p.leg('R', -max(0, w) * 1.0, max(0, w) * 0.2); p.leg('L', -max(0, -w) * 0.8, 0); p.headTo(0, 0, w * 0.14); p.chestTo(0, 0, -w * 0.06); }
      else { const d = ease(2.6, 2.9, c), l = sin(c * 13) * 0.05; p.chestTo(-0.2 * d + l); p.headTo(-0.25 * d + l); p.arms(1.0, 0.5, 1.5, 0.7); }
      p.soft(0, 0.3, 1);
    },
    lose(p, t) { refuse(p, t); p.arms(0.95, 0.4, 1.6, 0.3); },
  },

  // JL Crabs : pinces en l'air.
  jlcrabs: {
    fidget(p, t) { const s = sin(t * 16) * 0.2; p.arm('L', 1.7, 0.5, 0.9); p.arm('R', 1.7, 0.5, 0.9); p.wrist('L', 0, 0, -s); p.wrist('R', 0, 0, s); p.headTo(0, sin(t * 3) * 0.25, 0); }, // claque des pinces
    win(p, t) {
      const c = t % 3.2;
      if (c < 1.3) { const [cr, up] = leap(p, c, 0.5), s = sin(t * 18) * 0.12 * up; p.arms(0.7 + up * 1.75 - cr * 0.2, 0.15, 0.3 * up); p.wrist('L', 0, 0, -up * 0.35 - s); p.wrist('R', 0, 0, up * 0.35 + s); }
      else { const w = sin((c - 1.3) * 6.6); sway(p, w); p.arm('R', 1.5 + w * 0.8, 0.25, 0.4); p.arm('L', 1.5 - w * 0.8, 0.25, 0.4); } // pas de crabe
    },
  },
};
