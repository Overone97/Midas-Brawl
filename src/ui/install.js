// Installer le jeu sur l'écran d'accueil. Android propose sa propre fenêtre ;
// l'iPhone n'offre pas de bouton aux sites, on montre donc les étapes.
import { h } from './dom.js';
import { MenuList } from './menu.js';
import { PC } from '../engine/pc.js';
import { buildLobby } from './lobby3d.js';
import { isTouch, isIOS, isStandalone } from '../engine/device.js';

let ask = null;
window.addEventListener('beforeinstallprompt', (e) => { if (!isTouch) return; e.preventDefault(); ask = e; });
window.addEventListener('appinstalled', () => { ask = null; });

export const canInstall = () => isTouch && !PC && location.protocol.startsWith('http') && window.top === window && !isStandalone();

export function registerWorker() {
  if (!('serviceWorker' in navigator) || window.top !== window) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

export class InstallScreen {
  enter(app) {
    this.app = app;
    if (!app.lobby) app.lobby = buildLobby(app);
    const home = () => app.go(app.screens.mainMenu());
    const steps = isIOS
      ? ['Ouvre cette page dans Safari.', 'Touche le bouton Partager (un carré avec une flèche vers le haut). S\'il est caché, touche d\'abord •••.', 'Choisis « Sur l\'écran d\'accueil », puis « Ajouter ».', 'Lance Midas Brawl depuis son icône : le jeu s\'ouvre sans les barres de Safari.']
      : ['Ouvre le menu ⋮ de ton navigateur.', 'Choisis « Installer l\'application » ou « Ajouter à l\'écran d\'accueil ».', 'Lance Midas Brawl depuis son icône.'];
    this.menu = new MenuList([
      ask && { label: 'Installer maintenant', big: true, onSelect: () => { const a = ask; ask = null; a.prompt(); a.userChoice?.then(home, home); } },
      { label: 'Retour', onSelect: home },
    ], { onBack: home });
    this.el = h('div', { class: 'screen main-menu install' },
      h('div', { class: 'mm-left' }, h('div', { class: 'panel ct-panel' }, h('h2', {}, 'Installer le jeu'),
        ask ? null : h('ol', { class: 'in-steps' }, steps.map((s) => h('li', {}, s))),
        h('p', { class: 'pf-legal' }, (isIOS ? 'Sur iPhone, l\'icône démarre avec sa propre progression. ' : '') + 'Pour retrouver ton niveau et tes pièces partout, relie ta sauvegarde à Google dans Progression, Profil et badges.'),
        this.menu.el)));
    app.ui.appendChild(this.el);
  }
  update(dt) { this.app.lobby.update(dt); }
  onEvent(ev) { this.menu.handle(ev); }
  exit() { this.el.remove(); }
}
