// Mode classé : points de classement (PC), rangs Bronze → Challenger, niveau
// des bots adverses (1 à 20) et classement local des rivaux (tous des bots,
// toujours affichés comme tels).
import { store } from '../engine/util.js';

export const TIERS = [
  { id: 'bronze', name: 'Bronze', color: '#c98a4a', divs: true },
  { id: 'argent', name: 'Argent', color: '#cfd8e4', divs: true },
  { id: 'or', name: 'Or', color: '#ffcf3a', divs: true },
  { id: 'platine', name: 'Platine', color: '#5fe0c8', divs: true },
  { id: 'diamant', name: 'Diamant', color: '#8ab8ff', divs: true },
  { id: 'maitre', name: 'Maître', color: '#c77dff', at: 1500 },
  { id: 'grandmaitre', name: 'Grand Maître', color: '#ff5a6a', at: 1800 },
  { id: 'challenger', name: 'Challenger', color: '#ffe9a0', at: 2100 },
];
const DIV = ['III', 'II', 'I'];

// Rang à partir des points : 5 rangs × 3 divisions de 100 PC, puis Maître+.
export function rankOf(pts) {
  pts = Math.max(0, Math.round(pts));
  if (pts >= 1500) {
    const t = pts >= 2100 ? 7 : pts >= 1800 ? 6 : 5;
    const T = TIERS[t];
    const next = TIERS[t + 1];
    return { tier: T, label: T.name, lp: pts - T.at, floor: T.at, next: next ? next.at : null, pts };
  }
  const t = Math.floor(pts / 300), d = Math.floor((pts % 300) / 100);
  const T = TIERS[t];
  return { tier: T, label: T.name + ' ' + DIV[d], lp: pts % 100, floor: t * 300 + d * 100, next: t * 300 + d * 100 + 100, pts };
}

// Niveau des bots adverses : 1 en Bronze III, 20 en Challenger.
export const botLevelFor = (pts) => Math.max(1, Math.min(20, 1 + Math.floor(Math.max(0, pts) / 110)));

export const ranked = {
  get pts() { return store.get('ranked', { pts: 0 }).pts; },
  get data() { return store.get('ranked', { pts: 0, played: 0, wins: 0, best: 0, history: [] }); },
  // Le serveur fait foi quand le jeu est en ligne.
  sync(pts) {
    const d = this.data;
    if (typeof pts !== 'number' || pts === d.pts) return;
    d.pts = pts;
    d.best = Math.max(d.best || 0, pts);
    store.set('ranked', d);
  },
  // Variation selon la place finale (1 à 4) et l'écart de niveau.
  apply(place) {
    const d = this.data;
    const before = rankOf(d.pts);
    const base = [32, 14, -8, -18][place - 1] ?? -18;
    // Plus on monte, plus les défaites coûtent et les victoires rapportent un peu moins.
    const k = d.pts < 300 ? 1.25 : d.pts < 1500 ? 1 : 0.85;
    let delta = Math.round(base > 0 ? base * k : base * (d.pts < 300 ? 0.6 : d.pts < 1500 ? 1 : 1.2));
    // Pas de rétrogradation juste après une promotion : plancher de division.
    let next = Math.max(0, d.pts + delta);
    if (delta < 0 && d.promoGuard) { next = Math.max(next, before.floor); }
    delta = next - d.pts;
    d.pts = next;
    d.played = (d.played || 0) + 1;
    if (place === 1) d.wins = (d.wins || 0) + 1;
    d.best = Math.max(d.best || 0, d.pts);
    const after = rankOf(d.pts);
    d.promoGuard = after.floor > before.floor;
    d.history = [{ place, delta, pts: d.pts }, ...(d.history || [])].slice(0, 10);
    store.set('ranked', d);
    return { delta, before, after, promoted: after.floor > before.floor, demoted: after.floor < before.floor };
  },
};

// ---------- Rivaux du classement (bots) ----------
const NAMES = ['Brindor', 'Lumi', 'Carat', 'Zéphine', 'Mordor', 'Pistache', 'Vermeil', 'Orpaille', 'Tintin-Or', 'Saphyr', 'Goldo', 'Bijou', 'Kiwi', 'Grenat', 'Pépite', 'Ambre', 'Cobalt', 'Fleur-de-Sel', 'Mirabelle', 'Aurum', 'Quartz', 'Paillette', 'Rubis', 'Topaze', 'Louis-d\'Or', 'Doublon', 'Écu', 'Florin', 'Ducat', 'Sequin', 'Obole', 'Denier', 'Sol', 'Liard', 'Besant', 'Guinée', 'Thaler', 'Réal', 'Piastre', 'Sesterce'];

// Les rivaux progressent un peu avec le temps (au plus une fois par heure).
export function rivals() {
  let r = store.get('rivals', null);
  const now = Date.now();
  if (!r) {
    let seed = 12345;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    r = { t: now, list: NAMES.map((name, i) => ({ name, pts: Math.round(2300 * Math.pow(rnd(), 1.6)), id: i })) };
  }
  const hours = Math.min(48, Math.floor((now - r.t) / 3600000));
  if (hours > 0) {
    for (const b of r.list) b.pts = Math.max(0, b.pts + Math.round((Math.random() - 0.42) * 18 * hours));
    r.t = now;
  }
  store.set('rivals', r);
  return r.list;
}

export function leaderboard(myName) {
  const list = rivals().map((b) => ({ name: b.name, pts: b.pts, bot: true }));
  list.push({ name: myName || 'Toi', pts: ranked.pts, me: true, bot: false });
  list.sort((a, b) => b.pts - a.pts);
  return list.map((e, i) => ({ ...e, pos: i + 1, rank: rankOf(e.pts) }));
}
