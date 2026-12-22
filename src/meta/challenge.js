// Défi du jour : le même mini-jeu et la même règle du chaos pour tout le
// monde, tirés de la date (heure de Paris). 3 essais, le meilleur score compte.
import { store } from '../engine/util.js';
import { GAMES } from '../minigames/index.js';
import { CHAOS_MODS, movesFreely } from '../modes/chaos.js';
import { ROSTER } from '../characters/roster.js';

export const TRIES = 3;
export const parisDay = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });

function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

export function todayChallenge(day = parisDay()) {
  const h = hash('midas:' + day);
  const G = GAMES[h % GAMES.length];
  const mods = CHAOS_MODS.filter((m) => movesFreely(G) || !m.move);
  const mod = mods[(h >>> 8) % mods.length];
  const rivals = [0, 1, 2].map((i) => ROSTER[(h >>> (12 + i * 4)) % ROSTER.length].id);
  return { day, G, mod, rivals };
}

// Score : place (1000 / 600 / 300 / 100) + survie (300 si debout à la fin,
// sinon 3 par seconde tenue) + score du mini-jeu (100 au plus). Maximum 1400.
export function challengeScore(place, alive, elimTime, gameScore) {
  const base = [1000, 600, 300, 100][place - 1] || 100;
  const surv = alive ? 300 : Math.min(300, Math.round((elimTime || 0) * 3));
  return base + surv + Math.max(0, Math.min(100, Math.round(gameScore || 0)));
}

export const challenge = {
  get() { const d = store.get('challenge', null); return d && d.day === parisDay() ? d : { day: parisDay(), tries: 0, best: 0 }; },
  triesLeft() { return Math.max(0, TRIES - this.get().tries); },
  startTry() { const d = this.get(); d.tries++; store.set('challenge', d); return d.tries; },
  record(score) { const d = this.get(); d.best = Math.max(d.best, score); store.set('challenge', d); return d; },
};
