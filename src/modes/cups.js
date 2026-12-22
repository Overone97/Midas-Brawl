// Coupes de Midas : 4 manches à thème jouées dans l'ordre, un trophée au bout.
import * as THREE from 'three';
import { GAMES } from '../minigames/index.js';
import { store } from '../engine/util.js';

export const CUPS = [
  { id: 'pousse', name: 'Coupe des Bousculades', color: '#ff6b4a', games: ['dalles', 'ring', 'banquise', 'trone'], desc: 'Quatre arènes où il faut pousser les autres dans le vide.' },
  { id: 'reflexes', name: 'Coupe des Réflexes', color: '#c77dff', games: ['reflexe', 'memoire', 'compte', 'traineau'], desc: 'Coup d\'œil, mémoire et sang-froid.' },
  { id: 'tresor', name: 'Coupe du Trésor', color: '#3ee07a', games: ['pluie', 'course', 'taupes', 'peinture'], desc: 'Ramasse plus vite que tout le monde.' },
  { id: 'survie', name: 'Coupe des Survivants', color: '#3ad1ff', games: ['statues', 'balai', 'bombes', 'pomme'], desc: 'Le dernier debout l\'emporte.' },
  { id: 'jardin', name: 'Coupe du Jardin Royal', color: '#7cd05a', games: ['poules', 'tondeuse', 'sculpture', 'encheres'], desc: 'Les nouveautés du roi : poules, tondeuse, statue et enchères.' },
  { id: 'royale', name: 'Coupe Royale', color: '#ffd23f', games: ['caisses', 'coffres', 'balles', 'grimpe'], desc: 'Tirs, buts et escalade : la coupe des touche-à-tout.' },
];

export const CUP_NAMES = ['Aucune (combat libre)', ...CUPS.map((c) => c.name)];

// Réglages d'un combat en coupe (cfg.cup : 0 = aucune).
export function cupOpts(idx) {
  const cup = CUPS[(idx | 0) - 1];
  if (!cup) return null;
  return { cup, games: cup.games.map((id) => GAMES.find((g) => g.meta.id === id)), rounds: cup.games.length, sequence: true };
}

export const cupWins = {
  get() { return store.get('cups', {}); },
  add(id) { const c = this.get(); c[id] = (c[id] || 0) + 1; store.set('cups', c); return c[id]; },
  total() { return Object.values(this.get()).reduce((a, b) => a + b, 0); },
};

// Trophée en or (coupe à deux anses) pour le podium.
export function trophy(color = '#ffd23f') {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.18, side: THREE.DoubleSide });
  const pts = [[0, 0], [0.55, 0], [0.55, 0.12], [0.2, 0.2], [0.12, 0.5], [0.14, 0.75], [0.55, 0.95], [0.7, 1.4], [0.72, 1.75], [0.66, 1.75], [0.6, 1.42], [0, 1.2]].map(([x, y]) => new THREE.Vector2(x, y));
  const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), gold);
  cup.castShadow = true;
  g.add(cup);
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.06, 10, 24, Math.PI * 1.2), gold);
    h.position.set(s * 0.7, 1.4, 0);
    h.rotation.z = s > 0 ? -Math.PI * 0.6 : Math.PI * 1.6;
    g.add(h);
  }
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.2 }));
  gem.position.set(0, 1.25, 0.6);
  g.add(gem);
  return g;
}
