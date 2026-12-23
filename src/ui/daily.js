// Écran du coffre du jour : la série de 7 jours et l'ouverture du coffre.
import { h } from './dom.js';
import { isTouch } from '../engine/device.js';
import { buildLobby } from './lobby3d.js';
import { hints } from './screens.js';
import { daily, CHEST_COINS } from '../meta/daily.js';
import { sfx, music } from '../audio/audio.js';

export class DailyScreen {
  enter(app) {
    this.app = app;
    if (!app.lobby) app.lobby = buildLobby(app);
    music.play('menu');
    this.streak = daily.nextStreak();
    this.opened = !daily.ready();
    this.days = CHEST_COINS.map((c, i) => h('div', { class: 'dc-day' + (i + 1 < this.streak ? ' done' : '') + (i + 1 === this.streak ? ' today' : '') },
      h('small', {}, 'Jour ' + (i + 1)), i === 6 ? h('b', { class: 'royal' }, 'Tenue Or royal') : h('b', {}, '● ' + c)));
    this.chest = h('div', { class: 'dc-chest' + (this.opened ? ' open' : '') }, h('i', { class: 'lid' }), h('i', { class: 'box' }), h('i', { class: 'lock' }));
    this.msg = h('div', { class: 'dc-msg' }, this.opened ? 'Déjà ouvert aujourd\'hui. Reviens demain pour le jour ' + ((this.streak % 7) + 1) + ' !' : 'Jour ' + this.streak + ' de ta série. ' + (isTouch ? 'Touche le coffre !' : 'Valide pour ouvrir !'));
    this.el = h('div', { class: 'screen daily' },
      h('div', { class: 'panel dc-panel' }, h('h2', {}, 'Coffre du jour'),
        h('p', { class: 'dc-sub' }, 'Un coffre gratuit chaque jour. 7 jours de suite : la tenue exclusive Or royal. Un jour manqué, la série repart à 1.'),
        h('div', { class: 'dc-days' }, this.days), this.chest, this.msg),
      hints([['Valider', this.opened ? 'Retour' : 'Ouvrir'], ['Retour', 'Menu']]));
    this.chest.addEventListener('click', () => this.onEvent({ type: 'confirm' }));
    app.ui.appendChild(this.el);
  }

  open() {
    const r = daily.open();
    if (!r) return;
    this.opened = true;
    this.chest.classList.add('shake');
    sfx.crumble();
    setTimeout(() => {
      this.chest.classList.remove('shake');
      this.chest.classList.add('open');
      sfx.fanfare();
      for (let i = 0; i < 3; i++) setTimeout(() => sfx.coin(i * 2), i * 120);
      this.app.fx.coinBurst(0, 2.5, 2, 40, 8, 0);
      this.days[r.streak - 1].classList.add('done');
      this.msg.textContent = '+' + r.coins + ' pièces d\'or' + (r.skin ? ' et la tenue exclusive Or royal !' : ' !') + ' Reviens demain pour le jour ' + ((r.streak % 7) + 1) + '.';
      this.msg.classList.add('win');
    }, 700);
  }

  update(dt) { this.app.lobby.update(dt); }
  onEvent(ev) {
    if (ev.type === 'confirm') { if (!this.opened) this.open(); else if (!this.chest.classList.contains('shake')) this.app.go(this.app.screens.mainMenu()); }
    else if (ev.type === 'back') this.app.go(this.app.screens.mainMenu());
  }
  exit() { this.el.remove(); }
}
