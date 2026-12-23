// Écrans simples : titre, menu principal, options.
import { h, clear } from './dom.js';
import { MenuList } from './menu.js';
import { buildLobby } from './lobby3d.js';
import { settings, saveSettings } from '../engine/settings.js';
import { music, sfx, applyVolumes, unlockAudio, cry } from '../audio/audio.js';
import { input } from '../input/input.js';
import { isTouch, isIOS } from '../engine/device.js';
import { canInstall } from './install.js';
import { wallet } from '../meta/shop.js';
import { PC, toggleFullscreen } from '../engine/pc.js';
import { ICONS } from './icons.js';

export function logo(small = false) {
  return h('div', { class: 'logo' + (small ? ' small' : '') },
    h('div', { class: 'logo-crown', html: '<svg viewBox="0 0 120 60"><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6c0"/><stop offset=".45" stop-color="#ffcf3a"/><stop offset="1" stop-color="#c77a0a"/></linearGradient></defs><path d="M8 54 L4 14 L32 34 L60 4 L88 34 L116 14 L112 54 Z" fill="url(#cg)" stroke="#5a2a08" stroke-width="4" stroke-linejoin="round"/><circle cx="60" cy="40" r="7" fill="#ff3a6a" stroke="#5a2a08" stroke-width="3"/><circle cx="30" cy="44" r="5" fill="#3ad1ff" stroke="#5a2a08" stroke-width="3"/><circle cx="90" cy="44" r="5" fill="#5aff7a" stroke="#5a2a08" stroke-width="3"/></svg>' }),
    h('div', { class: 'logo-word' }, h('span', { class: 'w1' }, 'MIDAS'), h('span', { class: 'w2' }, 'BRAWL')),
    !small && h('div', { class: 'logo-sub' }, 'La bagarre pour la couronne d\'or'));
}

export function hints(list) {
  return h('div', { class: 'hints' }, list.map(([k, v]) => h('span', { class: 'hint' }, h('kbd', {}, k), v)));
}

export class TitleScreen {
  noBack = true;
  enter(app) {
    this.app = app;
    app.lobby = app.lobby || buildLobby(app);
    this.el = h('div', { class: 'screen title-screen' },
      logo(),
      h('div', { class: 'press' }, isTouch ? 'Touche l\'écran pour jouer' : 'Appuie sur une touche'),
      h('div', { class: 'title-foot' }, isTouch ? 'Seul contre les bots, ou en ligne avec tes amis' : '1 à 4 joueurs · clavier et manettes'));
    app.ui.appendChild(this.el);
    this.t = 0;
    music.play('menu');
    this.go = () => {
      if (this.done) return;
      this.done = true;
      unlockAudio();
      music.play('menu');
      sfx.confirm();
      // Tout premier lancement : vidéo, perso, entraînement, première épreuve.
      if (!app.onboarding.done()) app.startOnboarding();
      else app.go(new MainMenu());
    };
    this.el.addEventListener(isTouch ? 'click' : 'pointerdown', this.go);
  }
  update(dt) {
    this.t += dt;
    this.app.lobby.update(dt);
    if (this.wantGo) this.go();
  }
  onEvent(ev) { if (this.t > 0.4 && (ev.type === 'confirm' || ev.type === 'back' || ev.type === 'pause')) this.go(); }
  onAnyKey() { if (this.t > 0.4) this.wantGo = true; }
  exit() { this.el.remove(); }
}

import { levelChip } from './profile.js';
import { daily } from '../meta/daily.js';
import { challenge, todayChallenge } from '../meta/challenge.js';

const MENU_ICONS = { Jouer: 'play', 'Coffre du jour': 'chest', 'Entre amis': 'friends', Progression: 'trophy', Options: 'gear', 'Combat libre': 'pad', 'En ligne': 'globe', Amis: 'friends', 'Défi du jour': 'target', 'Coupes de Midas': 'crown', Classé: 'shield', 'Profil et badges': 'user', Boutique: 'hat', Retour: 'back' };

export class MainMenu {
  get noBack() { return this.level === 'root'; }
  enter(app) {
    this.app = app;
    if (!app.lobby) app.lobby = buildLobby(app);
    music.play('menu');
    // Trois intentions : jouer tout de suite, jouer avec des amis, progresser.
    this.menu = this.buildMenu(this.level || 'root');
    // Panneau vertical à gauche (logo, menu, aides) ; la cour du temple à droite.
    this.el = h('div', { class: 'screen main-menu' + (this.level === 'root' ? ' root' : '') },
      h('div', { class: 'mm-panel' },
        logo(true),
        levelChip(),
        h('div', { class: 'mm-orn' }),
        this.menuBox = h('div', { class: 'mm-menu' }, this.menu.el),
        h('div', { class: 'mm-orn' }),
        hints([[input.label(input.lastDevice, 'action'), 'Sélectionner'], [input.label(input.lastDevice, 'back'), 'Retour']])),
      canInstall() ? h('button', { class: 'mm-install', type: 'button', onclick: () => { sfx.confirm(); app.go(app.screens.install()); } }, 'Installer le jeu') : null);
    app.ui.appendChild(this.el);
    app.menuPanel = true;
    this.cryT = 2;
  }
  buildMenu(level) {
    const app = this.app;
    this.level = level;
    if (this.el) this.el.classList.toggle('root', level === 'root');
    const back = () => { sfx.back(); this.setLevel('root'); };
    const items = {
      root: [
        { label: 'Jouer', sub: isTouch ? 'Contre 3 bots, 3 manches au hasard' : 'Une partie tout de suite contre 3 bots (3 manches au hasard)', onSelect: () => app.quickPlay(), big: true },
        daily.ready() && { label: 'Coffre du jour', sub: 'Jour ' + daily.nextStreak() + ' de ta série : un cadeau gratuit', onSelect: () => app.go(app.screens.daily()), badge: 'Prêt !' },
        { label: isTouch ? 'Entre amis' : 'Jouer avec des amis', sub: (isTouch ? 'En' : 'Sur ce PC, en') + ' ligne avec un code, ou tes contacts', onSelect: () => this.setLevel('friends'), badge: isTouch ? null : '▶' },
        { label: 'Progression', sub: 'Coupes, classé, défi du jour, profil, boutique', onSelect: () => this.setLevel('progress'), badge: isTouch ? null : '▶' },
        { label: 'Options', sub: 'Son, image et commandes', onSelect: () => app.go(new OptionsScreen()) },
        PC && { label: 'Quitter', sub: 'Fermer Midas Brawl', onSelect: () => PC.quitter() },
      ],
      friends: [
        { label: isTouch ? 'Combat libre' : 'Sur ce PC', sub: isTouch ? 'Contre des bots, ou à plusieurs avec des manettes. Choisis mini-jeu, manches et équipes' : '2 à 4 joueurs : clavier, manettes ou téléphones. Choisis mini-jeu, manches et équipes', onSelect: () => app.go(app.screens.select({ next: 'versus' })), big: true },
        { label: 'En ligne', sub: 'Crée un salon et invite tes amis avec un code', onSelect: () => app.go(app.screens.onlineMenu()) },
        { label: 'Amis', sub: 'Ton code ami, tes contacts en ligne et les invitations', onSelect: () => app.go(app.screens.contacts()) },
        { label: 'Retour', onSelect: back },
      ],
      progress: [
        { label: 'Défi du jour', sub: todayChallenge().G.meta.name + ' · 3 essais, classement mondial', onSelect: () => app.go(app.screens.challenge()), badge: challenge.triesLeft() ? challenge.triesLeft() + ' essai' + (challenge.triesLeft() > 1 ? 's' : '') : 'Fait ✓' },
        { label: 'Coupes de Midas', sub: '6 coupes de 4 manches, un trophée à gagner', onSelect: () => { app.session.versus = Object.assign(app.session.versus || {}, { cup: app.session.versus?.cup || 1 }); app.go(app.screens.select({ next: 'versus' })); } },
        { label: 'Classé', sub: 'De Bronze à Challenger, contre des bots de niveau 1 à 20', onSelect: () => app.go(app.screens.ranked()) },
        { label: 'Profil et badges', sub: 'Ton niveau, tes badges et la sauvegarde avec Google', onSelect: () => app.go(app.screens.profile()) },
        { label: 'Boutique', sub: 'Couleurs et chapeaux pour chaque aventurier', onSelect: () => app.go(app.screens.shop()), badge: '● ' + wallet.or },
        { label: 'Retour', onSelect: back },
      ],
    }[level].filter(Boolean);
    if (isTouch) for (const it of items) it.icon = ICONS[MENU_ICONS[it.label]];
    return new MenuList(items, { onBack: level === 'root' ? () => app.go(new TitleScreen()) : back });
  }

  setLevel(level) {
    sfx.confirm();
    this.menu = this.buildMenu(level);
    this.menuBox.innerHTML = '';
    this.menuBox.appendChild(this.menu.el);
  }

  update(dt) {
    this.app.lobby.update(dt);
    // De temps en temps, un aventurier pousse son cri.
    this.cryT -= dt;
    if (this.cryT < 0) {
      this.cryT = 6 + Math.random() * 6;
      const m = this.app.lobby.models[Math.floor(Math.random() * this.app.lobby.models.length)];
      m.vt = 6.5;
      cry(m.def.cry, 1);
    }
  }
  onEvent(ev) { this.menu.handle(ev); }
  exit() { this.el.remove(); this.app.menuPanel = false; }
}

export class OptionsScreen {
  enter(app) {
    this.app = app;
    const vols = Array.from({ length: 11 }, (_, i) => (i ? i * 10 + ' %' : 'Coupé'));
    const q = ['auto', 'haute', 'moyenne', 'basse'];
    this.menu = new MenuList([
      { label: 'Volume général', options: vols, value: Math.round((settings.master ?? 1) * 10), onChange: (v) => { settings.master = v / 10; applyVolumes(); saveSettings(); sfx.confirm(); } },
      { label: 'Musique', options: vols, value: Math.round(settings.music * 10), onChange: (v) => { settings.music = v / 10; applyVolumes(); saveSettings(); } },
      { label: 'Effets sonores', options: vols, value: Math.round(settings.sfx * 10), onChange: (v) => { settings.sfx = v / 10; applyVolumes(); saveSettings(); sfx.coin(); } },
      { label: 'Sons des menus', options: vols, value: Math.round((settings.ui ?? 0.8) * 10), onChange: (v) => { settings.ui = v / 10; applyVolumes(); saveSettings(); sfx.confirm(); } },
      { label: 'Tremblement d\'écran', options: ['Oui', 'Non'], value: settings.shake ? 0 : 1, onChange: (v) => { settings.shake = v === 0; saveSettings(); } },
      { label: 'Qualité d\'image', options: ['Automatique', 'Haute', 'Moyenne', 'Basse'], value: Math.max(0, q.indexOf(settings.quality)), onChange: (v) => { settings.quality = q[v]; saveSettings(); app.stage.applyQuality(); } },
      isTouch && { label: 'Joystick', options: ['À gauche', 'À droite'], value: settings.lefty ? 1 : 0, onChange: (v) => { settings.lefty = v === 1; saveSettings(); app.touch.applySide(); } },
      canInstall() && { label: 'Installer le jeu', onSelect: () => app.go(app.screens.install()) },
      !(isTouch && isIOS) && { label: 'Plein écran', sub: PC ? 'Ou la touche F11, à tout moment' : null, onSelect: toggleFullscreen },
      { label: 'Retour', onSelect: () => app.go(new MainMenu()) },
    ], { onBack: () => app.go(new MainMenu()) });
    const controls = h('div', { class: 'controls-card' },
      h('h3', {}, 'Commandes'),
      h('table', {},
        h('tr', {}, h('th', {}, ''), h('th', {}, 'Déplacer'), h('th', {}, 'Action'), h('th', {}, 'Saut / esquive')),
        h('tr', {}, h('td', {}, 'Clavier gauche'), h('td', {}, input.label('kb1', 'move')), h('td', {}, 'Espace ou F'), h('td', {}, 'Maj gauche ou G')),
        h('tr', {}, h('td', {}, 'Clavier droit'), h('td', {}, 'Flèches'), h('td', {}, 'Entrée'), h('td', {}, 'Maj droite')),
        h('tr', {}, h('td', {}, 'Manette'), h('td', {}, 'Stick ou croix'), h('td', {}, 'A'), h('td', {}, 'B'))),
      h('p', {}, 'Pause : Échap ou Start. Jusqu\'à 4 manettes.'));
    this.el = h('div', { class: 'screen options' }, h('div', { class: 'panel' }, h('h2', {}, 'Options'), this.menu.el), controls);
    app.ui.appendChild(this.el);
  }
  update(dt) { this.app.lobby && this.app.lobby.update(dt); }
  onEvent(ev) { this.menu.handle(ev); }
  exit() { this.el.remove(); void clear; }
}
