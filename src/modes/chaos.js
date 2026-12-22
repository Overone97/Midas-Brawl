// Roue du chaos : toutes les N manches, une règle loufoque s'ajoute au
// mini-jeu (gravité lunaire, sol savonné, géants...). Le tirage passe par
// Math.random, donc il est identique chez tous les joueurs en ligne.
import { h } from '../ui/dom.js';
import { sfx } from '../audio/audio.js';

export const CHAOS_MODS = [
  { id: 'lune', name: 'Gravité lunaire', desc: 'On saute plus haut et on retombe tout doucement', icon: '☾', color: '#7f8cff', move: true, mods: { gravity: 0.5, jump: 0.8 } },
  { id: 'savon', name: 'Sol savonné', desc: 'Ça glisse de partout, freinez tôt !', icon: '≋', color: '#3ad1ff', move: true, mods: { grip: 0.2 } },
  { id: 'geants', name: 'Tous géants', desc: 'Plus gros, plus lourds à manier', icon: '▲', color: '#ff8a3d', move: true, mods: { size: 1.4 } },
  { id: 'minis', name: 'Mini-format', desc: 'Tout petits et un peu plus rapides', icon: '▼', color: '#5fd38a', move: true, mods: { size: 0.7, speed: 1.15 } },
  { id: 'turbo', name: 'Turbo', desc: 'Tout le monde court 30 % plus vite', icon: '»', color: '#ff4a6a', move: true, mods: { speed: 1.3 } },
  { id: 'doubles', name: 'Pièces doubles', desc: 'Les pièces d\'or gagnées comptent double', icon: '●', color: '#ffc83d', move: false, mods: { coins: 2 } },
];

// Les jeux où l'on ne se déplace pas librement n'ont droit qu'aux pièces doubles.
export function movesFreely(G) {
  try { return G.prototype.speedMul.call(Object.create(G.prototype), {}) !== 0; } catch { return true; }
}

export function pickChaos(G) {
  const free = movesFreely(G);
  const list = CHAOS_MODS.filter((m) => free || !m.move);
  return list[Math.floor(Math.random() * list.length)];
}

// Roue affichée avant la carte du mini-jeu : un bandeau de cartes qui défile
// et s'arrête sur la règle tirée. Durée : WHEEL_TIME secondes.
export const WHEEL_TIME = 3.6;

export function chaosWheel(app, mod) {
  const W = 190; // largeur d'une carte + marge
  const laps = 4;
  const cards = [];
  for (let l = 0; l < laps + 1; l++) for (const m of CHAOS_MODS) cards.push(m);
  const target = laps * CHAOS_MODS.length + CHAOS_MODS.indexOf(mod);
  const strip = h('div', { class: 'cw-strip' }, cards.map((m) => h('div', { class: 'cw-card', style: { '--mc': m.color } }, h('i', {}, m.icon), h('b', {}, m.name))));
  const desc = h('div', { class: 'cw-desc' }, '');
  const el = h('div', { class: 'chaos-wheel' },
    h('div', { class: 'cw-title' }, h('small', {}, 'Manche spéciale'), 'Roue du chaos !'),
    h('div', { class: 'cw-window' }, strip, h('div', { class: 'cw-pin' })),
    desc);
  app.ui.appendChild(el);
  strip.style.transform = 'translateX(0px)';
  // Défilement avec ralentissement, et un « tic » à chaque carte qui passe.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    strip.style.transition = 'transform 2.6s cubic-bezier(.12,.75,.2,1)';
    strip.style.transform = `translateX(${-target * W}px)`;
  }));
  const ticks = [];
  for (let i = 0; i < 26; i++) ticks.push(setTimeout(() => sfx.wheel(), 2600 * (1 - Math.pow(1 - i / 26, 0.45))));
  ticks.push(setTimeout(() => {
    sfx.crown();
    el.classList.add('done');
    strip.children[target].classList.add('win');
    desc.textContent = mod.desc;
  }, 2700));
  return { el, remove() { ticks.forEach(clearTimeout); el.remove(); } };
}
