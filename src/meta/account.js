// Niveau de compte : de l'expérience à chaque manche et chaque combat, des
// paliers qui rapportent des pièces d'or. Gardé sur l'appareil et, si le
// joueur l'active, sauvegardé en ligne avec le reste de la progression.
import { store } from '../engine/util.js';
import { wallet } from './shop.js';

// XP gagnée selon la place dans une manche (1er à 4e), et en fin de combat.
export const ROUND_XP = [30, 20, 15, 10];
export const MATCH_XP = 20;
export const MATCH_WIN_XP = 30;

// XP pour passer du niveau n au niveau n + 1.
export const xpNeed = (n) => 80 + 20 * n;
// Récompense en arrivant au niveau n : 50 pièces, 200 tous les 5 niveaux.
export const levelReward = (n) => (n % 5 === 0 ? 200 : 50);

export function levelOf(xp) {
  let lvl = 1, rest = Math.max(0, xp | 0);
  while (rest >= xpNeed(lvl)) { rest -= xpNeed(lvl); lvl++; }
  return { level: lvl, into: rest, need: xpNeed(lvl), k: rest / xpNeed(lvl) };
}

export const account = {
  get() { return store.get('account', { xp: 0, matches: 0, wins: 0, rounds: 0, roundWins: 0 }); },
  get xp() { return this.get().xp; },
  get level() { return levelOf(this.get().xp).level; },
  // Ajoute de l'XP ; renvoie les niveaux franchis et les pièces données.
  add(xp, stats = {}) {
    const a = this.get();
    const before = levelOf(a.xp).level;
    a.xp += Math.max(0, xp | 0);
    for (const [k, v] of Object.entries(stats)) a[k] = (a[k] || 0) + v;
    store.set('account', a);
    const after = levelOf(a.xp).level;
    let coins = 0;
    for (let n = before + 1; n <= after; n++) coins += levelReward(n);
    if (coins) wallet.add('or', coins);
    return { xp, before, after, coins };
  },
};
