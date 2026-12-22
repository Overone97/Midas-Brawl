// Écrans simples : titre, menu principal, options.
import { h, clear } from './dom.js';
import { MenuList } from './menu.js';
import { buildLobby } from './lobby3d.js';
import { settings, saveSettings } from '../engine/settings.js';
import { music, sfx, applyVolumes, unlockAudio, cry } from '../audio/audio.js';
import { input } from '../input/input.js';
import { ROSTER } from '../characters/roster.js';
import { wallet } from '../meta/shop.js';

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
  enter(app) {
    this.app = app;
    app.lobby = app.lobby || buildLobby(app);
    this.el = h('div', { class: 'screen title-screen' },
      logo(),
      h('div', { class: 'press' }, 'Appuie sur une touche'),
      h('div', { class: 'title-foot' }, '1 à 4 joueurs · clavier et manettes'));
    app.ui.appendChild(this.el);
    this.t = 0;
    music.play('menu');
    this.go = () => {
      if (this.done) return;
      this.done = true;
      unlockAudio();
      music.play('menu');
      sfx.confirm();
      app.go(new MainMenu());
    };
    this.el.addEventListener('pointerdown', this.go);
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

export class MainMenu {
  enter(app) {
    this.app = app;
    if (!app.lobby) app.lobby = buildLobby(app);
    music.play('menu');
    this.menu = new MenuList([
      daily.ready() && { label: 'Coffre du jour', sub: 'Jour ' + daily.nextStreak() + ' de ta série : un cadeau gratuit', onSelect: () => app.go(app.screens.daily()), badge: 'Prêt !' },
      { label: 'Combat libre', sub: 'Choisis le mini-jeu, les manches et les équipes', onSelect: () => app.go(app.screens.select({ next: 'versus' })), big: true },
      { label: 'Défi du jour', sub: todayChallenge().G.meta.name + ' · 3 essais, classement mondial', onSelect: () => app.go(app.screens.challenge()), badge: challenge.triesLeft() ? challenge.triesLeft() + ' essai' + (challenge.triesLeft() > 1 ? 's' : '') : 'Fait ✓' },
      { label: 'Jouer en ligne', sub: 'Crée un salon et invite tes amis avec un code', onSelect: () => app.go(app.screens.onlineMenu()) },
      { label: 'Classé', sub: 'De Bronze à Challenger, contre des bots de niveau 1 à 20', onSelect: () => app.go(app.screens.ranked()) },
      { label: 'Amis', sub: 'Ton code ami, tes contacts en ligne et les invitations', onSelect: () => app.go(app.screens.contacts()) },
      { label: 'Profil', sub: 'Ton niveau et la sauvegarde avec Google', onSelect: () => app.go(app.screens.profile()) },
      { label: 'Boutique', sub: 'Des tenues à acheter avec tes pièces d\'or', onSelect: () => app.go(app.screens.shop()), badge: '● ' + wallet.or },
      { label: 'Options', sub: 'Son, image et commandes', onSelect: () => app.go(new OptionsScreen()) },
    ], { onBack: () => app.go(new TitleScreen()) });
    // Panneau vertical à gauche (logo, menu, aides) ; la cour du temple à droite.
    this.el = h('div', { class: 'screen main-menu' },
      h('div', { class: 'mm-panel' },
        logo(true),
        levelChip(),
        h('div', { class: 'mm-orn' }),
        this.menu.el,
        h('div', { class: 'mm-orn' }),
        hints([[input.label(input.lastDevice, 'action'), 'Sélectionner'], [input.label(input.lastDevice, 'back'), 'Retour']])));
    app.ui.appendChild(this.el);
    app.menuPanel = true;
    this.cryT = 2;
  }
  update(dt) {
    this.app.lobby.update(dt);
    // De temps en temps, un aventurier pousse son cri.
    this.cryT -= dt;
    if (this.cryT < 0) {
      this.cryT = 6 + Math.random() * 6;
      const m = this.app.lobby.models[Math.floor(Math.random() * ROSTER.length)];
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
    const vols = Array.from({ length: 11 }, (_, i) => i * 10 + ' %');
    const q = ['auto', 'haute', 'moyenne', 'basse'];
    this.menu = new MenuList([
      { label: 'Musique', options: vols, value: Math.round(settings.music * 10), onChange: (v) => { settings.music = v / 10; applyVolumes(); saveSettings(); } },
      { label: 'Effets sonores', options: vols, value: Math.round(settings.sfx * 10), onChange: (v) => { settings.sfx = v / 10; applyVolumes(); saveSettings(); sfx.coin(); } },
      { label: 'Tremblement d\'écran', options: ['Oui', 'Non'], value: settings.shake ? 0 : 1, onChange: (v) => { settings.shake = v === 0; saveSettings(); } },
      { label: 'Qualité d\'image', options: ['Automatique', 'Haute', 'Moyenne', 'Basse'], value: Math.max(0, q.indexOf(settings.quality)), onChange: (v) => { settings.quality = q[v]; saveSettings(); app.stage.applyQuality(); } },
      { label: 'Plein écran', onSelect: () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); } },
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
