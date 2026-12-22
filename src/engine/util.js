// Petites fonctions mathématiques partagées par tout le jeu.
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
// Hasard « visuel » (particules, sons, décor) : jamais remplacé par le hasard
// déterministe du jeu en ligne, pour que tous les joueurs restent synchrones.
export const nativeRandom = Math.random;
export const vrand = (a = 0, b = 1) => a + nativeRandom() * (b - a);

// Générateur pseudo-aléatoire reproductible (mulberry32).
export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, get state() { return a; } };
}

// Exécute fn avec Math.random remplacé par un générateur reproductible.
export function withRng(rng, fn) {
  if (!rng) return fn();
  const prev = Math.random;
  Math.random = rng.next;
  try { return fn(); } finally { Math.random = prev; }
}
export const randi = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const len = (x, z) => Math.hypot(x, z);
export const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export const easeOutBack = (t) => {
  const c = 1.70158;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Différence d'angle ramenée dans [-PI, PI].
export function angleDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
export const angleDamp = (a, b, k, dt) => a + angleDiff(a, b) * (1 - Math.exp(-k * dt));

export function norm(x, z) {
  const l = Math.hypot(x, z);
  return l > 1e-6 ? [x / l, z / l] : [0, 0];
}

// Stockage local tolérant (navigation privée, quota plein…).
export const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem('midas.' + key);
      return v == null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem('midas.' + key, JSON.stringify(value));
    } catch {
      /* ignore */
    }
    if (this.onSet) this.onSet(key);
  },
  onSet: null, // appelé après chaque écriture (sauvegarde en ligne)
};
