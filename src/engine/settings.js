// Réglages du joueur, sauvegardés dans le navigateur.
import { store } from './util.js';

const DEFAULTS = { master: 1, music: 0.7, sfx: 0.9, ui: 0.8, shake: true, quality: 'auto', botLevel: 1, lefty: false };

export const settings = Object.assign({}, DEFAULTS, store.get('settings', {}));

export function saveSettings() {
  store.set('settings', settings);
}
