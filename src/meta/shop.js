// Porte-monnaie, tenues et chapeaux. Les pièces d'or se gagnent en jouant, les
// couronnes en remportant des combats ; les gemmes sont la monnaie payante, dont l'achat n'est pas encore ouvert.
import { store } from '../engine/util.js';
import { CHAR_SKINS } from '../characters/looks.js';
import { HATS, hatById } from '../characters/hats.js';

// Victoires en Coupe de Midas à atteindre pour débloquer un objet légendaire.
export const LEGEND = 99;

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
  // Légendaires : 99 victoires en Coupe de Midas ; le prix en euros est seulement affiché (aucun paiement).
  { id: 'galaxie', name: 'Mangeur de galaxies', price: 99, cur: 'coupes', eur: '2,99 €', luxe: 'Des étoiles naissent sur lui et des planètes lui tournent autour.' },
  { id: 'prisme', name: 'Chrome arc-en-ciel', price: 99, cur: 'coupes', eur: '2,99 €', luxe: 'Du métal liquide qui change de couleur et souffle des bulles.' },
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

// Couronnes : gagnées en remportant un combat, jamais achetées. Un combat plus
// long, le classé ou une coupe en rapportent plus.
export const crownsFor = ({ rounds = 1, ranked = false, cup = false, tutorial = false } = {}) => (tutorial ? 0 : cup ? 4 : ranked ? 3 : rounds >= 3 ? 2 : 1);

// Chapeaux rangés avec les tenues sous « h:ID » (même sauvegarde en ligne).
export const hatKey = (id) => 'h:' + id;
const FREE = ['base', ...HATS.filter((x) => !x.price).map((x) => hatKey(x.id))];
const blank = { or: 0, gemmes: 0 };

export const wallet = {
  get or() { return store.get('wallet', blank).or; },
  get gemmes() { return store.get('wallet', blank).gemmes; },
  // Première fois : les victoires déjà remportées rapportent chacune une couronne (20 au plus).
  get cr() { const w = store.get('wallet', blank); return w.cr ?? Math.min(20, (store.get('account', {}) || {}).wins | 0); },
  // Victoires en Coupe de Midas : un palier à atteindre, jamais dépensé.
  get coupes() { return Object.values(store.get('cups', {})).reduce((a, b) => a + b, 0); },
  add(cur, n) {
    const w = { ...store.get('wallet', blank), cr: this.cr };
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
  owned() { return [...FREE, ...store.get('skins', [])]; },
  owns(id) { return FREE.includes(id) || store.get('skins', []).includes(id); },
  // it : tenue ou chapeau ; key : son nom dans la liste des objets possédés.
  buy(it, key = it.id) {
    if (this.owns(key)) return 'owned';
    if (it.exclusive) return 'exclusive';
    if (it.premium || it.cur === 'gemmes') return 'premium';
    if (this[it.cur] < it.price) return 'poor';
    if (it.cur !== 'coupes') this.add(it.cur, -it.price);
    store.set('skins', [...store.get('skins', []), key]);
    return 'ok';
  },
  // Tenue préférée de chaque aventurier : { orso: 'orso-tigre+viking', ... }.
  outfits() { return store.get('outfits', {}); },
  outfit(char) { return fitOutfit(this.outfits()[char], this.owned(), char); },
  wear(char, outfit) { store.set('outfits', { ...this.outfits(), [char]: outfit }); },
};

// Couleurs qu'un perso peut porter parmi une liste possédée.
export const skinsFor = (char) => SKINS.filter((s) => !s.char || s.char === char);
// Ne garde d'une tenue que ce qui est possédé et va à ce perso.
export function fitOutfit(outfit, owned, char) {
  const o = splitOutfit(outfit), sk = SKINS.find((s) => s.id === o.skin);
  const skin = sk && owned.includes(sk.id) && (!sk.char || sk.char === char) ? sk.id : 'base';
  return joinOutfit(skin, hatById(o.hat) && owned.includes(hatKey(o.hat)) ? o.hat : '');
}
// Couleur suivante ('skin') ou chapeau suivant ('hat') parmi les objets possédés.
export function cycleOutfit(outfit, owned, char, what, dir = 1) {
  const o = splitOutfit(fitOutfit(outfit, owned, char));
  const list = what === 'hat' ? ['', ...HATS.filter((x) => owned.includes(hatKey(x.id))).map((x) => x.id)] : skinsFor(char).filter((s) => owned.includes(s.id)).map((s) => s.id);
  const cur = what === 'hat' ? o.hat : o.skin, next = list[(list.indexOf(cur) + dir + list.length) % list.length];
  return what === 'hat' ? joinOutfit(o.skin, next) : joinOutfit(next, o.hat);
}
export const hatName = (outfit) => (hatById(splitOutfit(outfit).hat) || { name: 'Sans chapeau' }).name;
