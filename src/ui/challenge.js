// Écran du défi du jour : mini-jeu et règle du jour, essais restants, record,
// et classement mondial du jour (vrais joueurs).
import { h } from './dom.js';
import { wallet } from '../meta/shop.js';
import { input } from '../input/input.js';
import { MenuList } from './menu.js';
import { buildLobby } from './lobby3d.js';
import { hints } from './screens.js';
import { ROSTER } from '../characters/roster.js';
import { TEAM_MODES } from './setup.js';
import { challenge, todayChallenge, TRIES } from '../meta/challenge.js';
import { ranked } from '../meta/ranked.js';
import { rankOnline } from '../net/rankonline.js';
import { music, sfx } from '../audio/audio.js';
import { store } from '../engine/util.js';
import { sendDefi } from './defi.js';
import { profile } from '../meta/profile.js';

export class ChallengeScreen {
  constructor(opts = {}) { this.opts = opts; }

  enter(app) {
    this.app = app;
    if (!app.lobby) app.lobby = buildLobby(app);
    music.play('menu');
    this.ch = todayChallenge();
    const pref = store.get('rankedPick', { char: 0 });
    this.char = Math.min(pref.char || 0, ROSTER.length - 1);
    const c = challenge.get(), left = challenge.triesLeft();
    this.menu = new MenuList([
      { label: 'Personnage', options: ROSTER.map((r) => r.name), value: this.char, onChange: (v) => { this.char = v; } },
      { label: left ? 'Jouer (essai ' + (c.tries + 1) + ' / ' + TRIES + ')' : 'Plus d\'essai aujourd\'hui', sub: left ? 'Une manche contre 3 bots difficiles' : 'Nouveau défi demain', big: true, disabled: !left, onSelect: () => this.play() },
      c.best ? { label: 'Défier un ami', sub: 'Envoie ton record (' + c.best + ') à battre', onSelect: () => { sfx.confirm(); sendDefi(app, { g: this.ch.G.meta.id, m: this.ch.mod.id, r: this.ch.rivals, c: ROSTER[this.char].id, s: c.best, n: profile.name, G: this.ch.G }); } } : null,
      { label: 'Retour', onSelect: () => app.go(app.screens.mainMenu()) },
    ].filter(Boolean), { onBack: () => app.go(app.screens.mainMenu()) });
    const m = this.ch.G.meta, mod = this.ch.mod;
    this.board = h('div', { class: 'lb-list ch-board' }, h('p', { class: 'lb-note' }, 'Classement du jour…'));
    this.el = h('div', { class: 'screen main-menu challenge' },
      h('div', { class: 'mm-left' }, h('div', { class: 'panel ct-panel' },
        h('h2', {}, 'Défi du jour'),
        h('div', { class: 'ch-game' }, h('b', {}, m.name), h('span', { class: 'ic-chaos', style: { '--mc': mod.color } }, 'Chaos : ' + mod.name, h('small', {}, mod.desc))),
        h('p', { class: 'ol-status' }, m.rule),
        h('div', { class: 'pf-stats ch-stats' },
          h('span', {}, h('b', {}, Math.max(0, TRIES - c.tries)), 'Essais restants'),
          h('span', {}, h('b', {}, c.best || '—'), 'Ton record'),
          this.opts.last != null ? h('span', {}, h('b', {}, this.opts.last), 'Dernier essai') : h('span', {}, h('b', {}, '1 400'), 'Score max')),
        this.menu.el,
        h('p', { class: 'pf-legal' }, 'Score : place (1 000 à 100) + survie (jusqu\'à 300) + score du mini-jeu (jusqu\'à 100). Même défi pour tout le monde, nouveau chaque jour à minuit (heure de Paris).'))),
      h('div', { class: 'panel ch-right' }, h('h3', {}, 'Classement du jour'), this.board),
      hints([['▲ ▼', 'Choisir'], ['Valider', 'Jouer'], ['Retour', 'Menu']]));
    app.ui.appendChild(this.el);
    rankOnline.dailyTop().then((r) => this.renderBoard(r), () => this.renderBoard(null));
  }

  renderBoard(r) {
    if (!this.el.isConnected) return;
    this.board.innerHTML = '';
    if (!r) { this.board.append(h('p', { class: 'lb-note' }, location.protocol === 'file:' ? 'Classement mondial sur la version hébergée du jeu.' : 'Classement indisponible pour le moment.')); return; }
    if (!r.top.length) this.board.append(h('p', { class: 'lb-note' }, 'Personne n\'a encore joué aujourd\'hui. À toi l\'honneur !'));
    r.top.forEach((e, i) => this.board.append(h('div', { class: 'lb-row' }, h('span', { class: 'lb-pos' }, i + 1), h('span', { class: 'lb-name' }, e.name), h('b', {}, e.best))));
    if (r.me) this.board.append(h('p', { class: 'lb-note' }, 'Toi : ' + r.me.pos + 'e sur ' + r.total + ' · record ' + r.me.best));
  }

  play() {
    if (!challenge.triesLeft()) { sfx.locked(); return; }
    const app = this.app, me = ROSTER[this.char];
    store.set('rankedPick', { ...store.get('rankedPick', {}), char: this.char });
    challenge.startTry();
    const rivals = this.ch.rivals.map((id, i) => (id === me.id ? ROSTER[(ROSTER.indexOf(me) + 3 + i) % ROSTER.length].id : id));
    app.session.players = [{ slot: 0, dev: this.lastDev || input.lastDevice, charId: me.id, skin: wallet.outfit(me.id) },
      ...rivals.map((id, i) => ({ slot: i + 1, dev: null, charId: id, skin: 'base' }))];
    app.go(app.screens.match({ games: [this.ch.G], variant: 0, rounds: 1, teamMode: TEAM_MODES[0], botLevel: 2, chaos: 1, forceMod: this.ch.mod.id, challenge: true }));
  }

  update(dt) { this.app.lobby.update(dt); }
  onEvent(ev) { if (ev.dev) this.lastDev = ev.dev; this.menu.handle(ev); }
  exit() { this.el.remove(); }
}
void ranked;
