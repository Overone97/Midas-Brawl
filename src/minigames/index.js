// Registre des mini-jeux (un fichier par jeu).
import { Dalles } from './dalles.js';
import { Caisses } from './caisses.js';
import { Coffres } from './coffres.js';

export const GAMES = [Dalles, Caisses, Coffres];
export const FAMILIES = {
  pousse: { name: 'Pousse-pousse', color: '#ff6b4a' },
  lancer: { name: 'Lancer', color: '#ffb02e' },
  but: { name: 'But', color: '#7c8cff' },
  collecte: { name: 'Course et collecte', color: '#3ee07a' },
};
export const gameById = (id) => GAMES.find((g) => g.meta.id === id);
