// Classement en ligne des vrais joueurs (mode Classé). Le serveur calcule les
// points à partir de la place obtenue ; le jeu ne fait que les afficher.
// Pas de compte : un secret aléatoire reste sur l'appareil.
import { store } from '../engine/util.js';
import { profile } from '../meta/profile.js';

let cfgP = null;
export function apiConfig() {
  if (cfgP) return cfgP;
  const p = new URLSearchParams(location.search);
  if (p.get('api')) return (cfgP = Promise.resolve({ url: p.get('api'), key: 'test' }));
  if (location.protocol === 'file:') return (cfgP = Promise.resolve(null));
  cfgP = fetch('online-config.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((c) => (c && c.url && c.key ? c : null)).catch(() => null);
  return cfgP;
}

function secret() {
  let s = store.get('secret', null);
  if (!s) {
    const a = new Uint8Array(20);
    crypto.getRandomValues(a);
    s = Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
    store.set('secret', s);
  }
  return s;
}

async function rpc(fn, body) {
  const c = await apiConfig();
  if (!c) throw new Error('offline');
  const headers = { 'Content-Type': 'application/json', apikey: c.key };
  if (c.key.split('.').length === 3) headers.Authorization = 'Bearer ' + c.key;
  const res = await fetch(c.url.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, { method: 'POST', headers, body: JSON.stringify(body) });
  if (!res.ok) throw new Error('http ' + res.status);
  return res.json();
}

export const rankOnline = {
  me: null, // { pts, pos, total, ... } côté serveur
  async available() { return !!(await apiConfig()); },
  joining: null,
  // Une inscription à la fois : le dernier pseudo envoyé est toujours le bon.
  join(localPts) {
    const p = Promise.resolve(this.joining).catch(() => {}).then(() => this.joinNow(localPts));
    this.joining = p;
    return p;
  },
  // Nouveau pseudo : envoyé seulement si ce joueur est déjà connu du serveur.
  async rename(localPts) {
    if (!this.me && !store.get('secret', null)) return null;
    return this.join(localPts).catch(() => null);
  },
  async joinNow(localPts) {
    for (let k = 0; k < 3; k++) {
      const r = await rpc('midas_join', { p_secret: secret(), p_code: profile.code, p_name: profile.name, p_pts: Math.round(localPts || 0) });
      if (r && r.error === 'code_pris') { profile.newCode(); continue; }
      this.me = r;
      return r;
    }
    throw new Error('code');
  },
  async result(place) {
    if (!this.me) await this.join(0);
    const r = await rpc('midas_result', { p_secret: secret(), p_place: place });
    this.me = r;
    return r;
  },
  async top(limit = 50) { return rpc('midas_top', { p_limit: limit }); },
  // Défi du jour : envoi d'un essai et classement du jour.
  async dailySubmit(score, localPts = 0) {
    if (!this.me) await this.join(localPts);
    return rpc('midas_daily_submit', { p_secret: secret(), p_score: score });
  },
  async dailyTop() { return rpc('midas_daily_top', { p_secret: store.get('secret', null) }); },
};
