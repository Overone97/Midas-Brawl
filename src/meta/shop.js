// Porte-monnaie et tenues (skins). Les pièces d'or se gagnent en jouant ; les
// gemmes sont la monnaie payante, dont l'achat n'est pas encore ouvert.
import { store } from '../engine/util.js';
import { CHAR_SKINS } from '../characters/looks.js';

export const SKINS = [
  { id: 'base', name: 'Tenue d\'origine', price: 0, cur: 'or' },
  { id: 'nuit', name: 'Nuit étoilée', price: 150, cur: 'or', hue: 0.66, sat: 0.55, light: 0.8, emissive: '#1a2a7a', ei: 0.25 },
  { id: 'corail', name: 'Corail', price: 150, cur: 'or', hue: 0.01, sat: 0.72, light: 1.08 },
  { id: 'jade', name: 'Jade', price: 250, cur: 'or', hue: 0.40, sat: 0.5, light: 0.92, metal: 0.15, rough: 0.28 },
  { id: 'bronze', name: 'Bronze antique', price: 300, cur: 'or', hue: 0.07, sat: 0.6, light: 0.8, metal: 0.8, rough: 0.35 },
  { id: 'argent', name: 'Argent lunaire', price: 350, cur: 'or', sat: 0.04, light: 1.08, metal: 0.85, rough: 0.26 },
  { id: 'fantome', name: 'Fantôme', price: 500, cur: 'or', hue: 0.5, sat: 0.35, light: 1.25, emissive: '#5fd8ff', ei: 0.3 },
  { id: 'royal', name: 'Or royal', price: 0, cur: 'or', exclusive: 'Coffre du jour : 7 jours de suite', hue: 0.8, sat: 0.6, light: 0.7 },
  { id: 'eclat', name: 'Éclat du champion', price: 0, cur: 'or', exclusive: 'Débloque 5 badges', hue: 0.12, sat: 0.5, light: 1.2 },
  { id: 'orrose', name: 'Or rose', price: 0, cur: 'or', exclusive: 'Parrainage : un ami venu par ton lien joue 3 parties', hue: 0.02, sat: 0.45, light: 1.05, metal: 0.75, rough: 0.25 },
  { id: 'diamant', name: 'Diamant', price: 300, cur: 'gemmes', premium: true, hue: 0.54, sat: 0.45, light: 1.3, metal: 0.55, rough: 0.05, emissive: '#bfefff', ei: 0.4 },
  { id: 'lave', name: 'Lave royale', price: 300, cur: 'gemmes', premium: true, hue: 0.03, sat: 0.9, light: 0.42, rough: 0.6, emissive: '#ff4a00', ei: 0.75 },
  // Couleurs propres à un seul aventurier (char) : src/characters/looks.js.
  ...CHAR_SKINS,
];
export const skinById = (id) => { const k = String(id || 'base').split('+')[0]; return SKINS.find((s) => s.id === k) || SKINS[0]; };
// Une tenue complète s'écrit « couleur+chapeau » ; sans chapeau, « couleur ».
export const splitOutfit = (o) => { const [skin = 'base', hat = ''] = String(o || 'base').split('+'); return { skin: skin || 'base', hat }; };
export const joinOutfit = (skin, hat) => (skin || 'base') + (hat ? '+' + hat : '');

// Pièces gagnées selon la place dans une manche (joueurs humains de cet appareil).
export const ROUND_COINS = [25, 15, 10, 5];
export const PODIUM_BONUS = 40;

export const wallet = {
  get or() { return store.get('wallet', { or: 0, gemmes: 0 }).or; },
  get gemmes() { return store.get('wallet', { or: 0, gemmes: 0 }).gemmes; },
  add(cur, n) {
    const w = store.get('wallet', { or: 0, gemmes: 0 });
    w[cur] = Math.max(0, (w[cur] || 0) + n);
    store.set('wallet', w);
    return w[cur];
  },
  // Tenue offerte (récompense) : renvoie false si déjà possédée.
  grant(id) {
    if (this.owns(id)) return false;
    store.set('skins', [...store.get('skins', []), id]);
    return true;
  },
  owned() { return ['base', ...store.get('skins', [])]; },
  owns(id) { return id === 'base' || store.get('skins', []).includes(id); },
  buy(skin) {
    if (this.owns(skin.id)) return 'owned';
    if (skin.exclusive) return 'exclusive';
    if (skin.premium) return 'premium';
    if (this.or < skin.price) return 'poor';
    this.add('or', -skin.price);
    store.set('skins', [...store.get('skins', []), skin.id]);
    return 'ok';
  },
};

// Tenue suivante (ou précédente) parmi une liste possédée.
export function cycleSkin(current, owned, d) {
  const list = SKINS.filter((s) => owned.includes(s.id)).map((s) => s.id);
  const i = Math.max(0, list.indexOf(current || 'base'));
  return list[(i + d + list.length) % list.length];
}
