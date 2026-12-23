// Profil local : pseudo et code ami (sert au classement et aux contacts).
import { store } from '../engine/util.js';
import { isRude } from './rude.js';

const CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const profile = {
  get() {
    let p = store.get('profile', null);
    if (!p || !p.code) {
      p = { name: p && p.name ? p.name : '', code: Array.from({ length: 6 }, () => CH[Math.floor(Math.random() * CH.length)]).join('') };
      store.set('profile', p);
    }
    return p;
  },
  // Pseudo choisi par le joueur, vide s'il n'en a pas (ou s'il est grossier).
  get chosen() { return cleanName(this.get().name); },
  get name() { return this.chosen || 'Aventurier'; },
  get code() { return this.get().code; },
  newCode() { const p = this.get(); p.code = Array.from({ length: 6 }, () => CH[Math.floor(Math.random() * CH.length)]).join(''); store.set('profile', p); return p.code; },
  setName(n) { const p = this.get(); p.name = cleanName(n); store.set('profile', p); return p.name; },
};
const tidy = (n) => String(n || '').replace(/[^\p{L}\p{N} _\-'.]/gu, '').trim().slice(0, 16);
export const nameRefused = (n) => isRude(tidy(n));
// Vide si le pseudo est grossier : vaut aussi pour les noms reçus des autres.
export const cleanName = (n) => { const t = tidy(n); return isRude(t) ? '' : t; };
