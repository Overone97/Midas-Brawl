// Coffre du jour : un coffre gratuit par jour. La série monte de 1 à 7 ; au
// 7e jour de suite, la tenue exclusive « Or royal » (ou 300 pièces si déjà
// possédée). Un jour manqué : la série repart à 1.
import { store } from '../engine/util.js';
import { wallet } from './shop.js';

export const CHEST_COINS = [40, 50, 60, 80, 100, 130, 200];

export function dayKey(d = new Date()) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); };

export const daily = {
  get() { return store.get('daily', { last: null, streak: 0, best: 0 }); },
  ready() { return this.get().last !== dayKey(); },
  // Série qu'aurait le coffre s'il était ouvert maintenant (1 à 7).
  nextStreak() {
    const d = this.get();
    if (d.last === dayKey()) return d.streak;
    return d.last === yesterday() ? (d.streak % 7) + 1 : 1;
  },
  open() {
    if (!this.ready()) return null;
    const d = this.get();
    const streak = this.nextStreak();
    let coins = CHEST_COINS[streak - 1];
    let skin = null;
    if (streak === 7) { if (wallet.grant('royal')) skin = 'royal'; else coins += 300; }
    wallet.add('or', coins);
    store.set('daily', { last: dayKey(), streak, best: Math.max(d.best || 0, streak) });
    return { streak, coins, skin };
  },
};
