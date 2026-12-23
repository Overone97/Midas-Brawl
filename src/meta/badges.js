// Badges (succès) : débloqués une seule fois, chacun rapporte des pièces d'or.
// Les statistiques d'un combat viennent de MatchScreen (joueurs de cet appareil).
import { store } from '../engine/util.js';
import { wallet } from './shop.js';
import { account } from './account.js';

export const BADGES = [
  { id: 'premiers', name: 'Premiers pas', desc: 'Terminer l\'entraînement et la première épreuve', coins: 50, test: (m) => m.first },
  { id: 'pousseur', name: 'Le Pousseur', desc: '5 éjections dans un même combat', coins: 120, test: (m) => m.kos >= 5 },
  { id: 'survivant', name: 'Survivant', desc: 'Un combat de 3 manches ou plus sans finir en or', coins: 120, test: (m) => m.rounds >= 3 && m.elims === 0 },
  { id: 'voleur', name: 'Voleur de couronne', desc: 'Voler la couronne de Midas', coins: 80, test: (m) => m.steals >= 1 },
  { id: 'ramasseur', name: 'Ramasse-miettes', desc: '10 pièces ramassées sur l\'arène dans un combat', coins: 100, test: (m) => m.loot >= 10 },
  { id: 'chaos', name: 'Maître du chaos', desc: 'Gagner une manche de la roue du chaos', coins: 100, test: (m) => m.chaosWins >= 1 },
  { id: 'champion', name: 'Champion', desc: 'Gagner un combat', coins: 80, test: (m) => m.won },
  { id: 'grandchelem', name: 'Grand chelem', desc: 'Gagner toutes les manches d\'un combat de 3 manches ou plus', coins: 200, test: (m) => m.rounds >= 3 && m.roundWins === m.rounds },
  { id: 'niveau10', name: 'Aventurier confirmé', desc: 'Atteindre le niveau 10', coins: 150, test: () => account.level >= 10 },
  { id: 'fidele', name: 'Fidèle', desc: 'Ouvrir le coffre du jour 7 jours de suite', coins: 150, test: () => (store.get('daily', {}).best || 0) >= 7 },
  { id: 'coupe', name: 'Porteur de trophée', desc: 'Remporter une coupe de Midas', coins: 120, test: () => Object.keys(store.get('cups', {})).length >= 1 },
  { id: 'collection', name: 'Collectionneur', desc: 'Remporter les 6 coupes de Midas', coins: 300, test: () => Object.keys(store.get('cups', {})).length >= 6 },
  { id: 'globe', name: 'Globe-trotteur', desc: 'Jouer les 28 mini-jeux', coins: 200, test: () => (store.get('played', []).length >= 28) },
];

export const badges = {
  owned() { return store.get('badges', []); },
  has(id) { return this.owned().includes(id); },
  // Vérifie les badges après un combat ; renvoie ceux qui viennent d'être débloqués.
  check(m = {}) {
    const got = [];
    for (const b of BADGES) {
      if (this.has(b.id)) continue;
      try { if (!b.test(m)) continue; } catch { continue; }
      store.set('badges', [...this.owned(), b.id]);
      wallet.add('or', b.coins);
      got.push(b);
    }
    // 5 badges : tenue exclusive « Éclat du champion ».
    if (got.length && this.owned().length >= 5 && wallet.grant('eclat')) got.push({ id: 'eclat', name: 'Tenue « Éclat du champion »', desc: 'Pour 5 badges débloqués', coins: 0 });
    return got;
  },
  // Mini-jeux déjà joués (pour Globe-trotteur).
  played(id) { const l = store.get('played', []); if (!l.includes(id)) store.set('played', [...l, id]); },
};
