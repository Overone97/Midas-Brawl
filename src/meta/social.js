// Liens à partager entre amis, sans rien enregistrer sur un serveur.
// - Lien de défi : ?defi=… porte le mini-jeu, la règle du chaos, les rivaux,
//   le perso et le score à battre. L'ami joue la même épreuve.
// - Parrainage : ?ami=CODE. Le nouveau venu ajoute son parrain en ami ; après
//   3 parties, tous deux reçoivent la tenue Or rose (le parrain la reçoit
//   par le canal de présence, quand ils sont en ligne en même temps).
import { store } from '../engine/util.js';
import { cleanName } from './profile.js';
import { gameById } from '../minigames/index.js';
import { CHAOS_MODS } from '../modes/chaos.js';
import { ROSTER } from '../characters/roster.js';
import { wallet } from './shop.js';
import { PC } from '../engine/pc.js';

export const SITE = 'https://overone97.github.io/Midas-Brawl/';
const base = () => (PC ? PC.site : location.protocol.startsWith('http') && !/claude|artifact/.test(location.host) ? location.origin + location.pathname : SITE);

const b64 = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

export const defi = {
  // d : { g: id du jeu, m: id du chaos, r: [3 ids rivaux], c: id du perso, s: score, n: pseudo }
  encode(d) { return b64(JSON.stringify(d)); },
  decode(str) {
    try {
      const d = JSON.parse(unb64(String(str)));
      const G = gameById(d.g);
      if (!G) return null;
      const mod = CHAOS_MODS.find((m) => m.id === d.m) || null;
      const ok = (id) => ROSTER.some((r) => r.id === id);
      const rivals = (Array.isArray(d.r) ? d.r : []).filter(ok).slice(0, 3);
      while (rivals.length < 3) rivals.push(ROSTER[rivals.length * 3].id);
      return { G, mod, rivals, char: ok(d.c) ? d.c : ROSTER[0].id, score: Math.max(0, Math.min(1400, Math.round(Number(d.s) || 0))), name: cleanName(d.n) || 'Un ami' };
    } catch { return null; }
  },
  link({ G, ...d }) { void G; return base() + '?defi=' + this.encode(d); },
};

// Partage : feuille de partage du téléphone, sinon copie dans le presse-papiers.
export async function shareLink(url, text) {
  try { if (navigator.share && !PC) { await navigator.share({ title: 'Midas Brawl', text, url }); return 'shared'; } } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
  try { await navigator.clipboard.writeText(text + ' ' + url); return 'copied'; } catch { return 'shown'; }
}

export const REF_GAMES = 3;
export const referral = {
  get() { return store.get('parrain', null); },
  // Arrivée par un lien ?ami=CODE (une seule fois, et jamais son propre code).
  arrive(code, myCode) {
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (code.length !== 6 || code === myCode || this.get()) return false;
    store.set('parrain', { code, n: 0, done: false, acked: false });
    return true;
  },
  // Une partie terminée : renvoie true quand la récompense tombe.
  played() {
    const p = this.get();
    if (!p || p.done) return false;
    p.n++;
    if (p.n >= REF_GAMES) { p.done = true; wallet.grant('orrose'); }
    store.set('parrain', p);
    return p.done;
  },
  ack() { const p = this.get(); if (p) { p.acked = true; store.set('parrain', p); } },
  // Côté parrain : un filleul a fini ses 3 parties.
  rewardSponsor(from) {
    const got = store.get('filleuls', []);
    if (got.includes(from)) return false;
    store.set('filleuls', [...got, from].slice(-50));
    wallet.grant('orrose');
    return true;
  },
  count() { return store.get('filleuls', []).length; },
};
