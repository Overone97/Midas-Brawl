// Mode classé : rang, points, lancement d'une partie contre des bots du
// niveau du joueur, et classement (rivaux bots clairement signalés).
import { h } from './dom.js';
import { MenuList } from './menu.js';
import { buildLobby } from './lobby3d.js';
import { hints } from './screens.js';
import { ROSTER } from '../characters/roster.js';
import { TEAM_MODES } from './setup.js';
import { SKINS, wallet } from '../meta/shop.js';
import { ranked, rankOf, botLevelFor, leaderboard, TIERS } from '../meta/ranked.js';
import { profile } from '../meta/profile.js';
import { music } from '../audio/audio.js';
import { store } from '../engine/util.js';

export function rankBadge(r, big = false) {
  const i = TIERS.indexOf(r.tier);
  return h('div', { class: 'rk-badge' + (big ? ' big' : ''), style: { '--tc': r.tier.color } },
    h('div', { class: 'rk-gem' }, h('span', {}, '★'.repeat(Math.min(3, 1 + Math.floor(i / 3))))),
    h('b', {}, r.label));
}

export class RankedScreen {
  constructor(opts = {}) { this.opts = opts; }

  enter(app) {
    this.app = app;
    if (!app.lobby) app.lobby = buildLobby(app);
    music.play('menu');
    const pref = store.get('rankedPick', { char: 0, skin: 'base' });
    const owned = SKINS.filter((s) => wallet.owns(s.id));
    this.pick = { char: Math.min(pref.char, ROSTER.length - 1), skin: Math.max(0, owned.findIndex((s) => s.id === pref.skin)) };
    this.menu = new MenuList([
      { label: 'Personnage', options: ROSTER.map((c) => c.name), value: this.pick.char, onChange: (v) => { this.pick.char = v; } },
      { label: 'Tenue', options: owned.map((s) => s.name), value: this.pick.skin, onChange: (v) => { this.pick.skin = v; } },
      { label: 'Jouer en classé', sub: '3 manches contre 3 bots de ton niveau', big: true, onSelect: () => this.play() },
      { label: 'Classement', onSelect: () => app.go(new LeaderboardScreen()) },
      { label: 'Retour', onSelect: () => app.go(app.screens.mainMenu()) },
    ], { onBack: () => app.go(app.screens.mainMenu()) });
    this.owned = owned;
    const d = ranked.data, r = rankOf(d.pts);
    const pct = r.next ? Math.round(((d.pts - r.floor) / (r.next - r.floor)) * 100) : 100;
    const last = this.opts.last;
    this.el = h('div', { class: 'screen main-menu ranked' },
      h('div', { class: 'mm-left' }, h('div', { class: 'panel rk-panel' },
        h('h2', {}, 'Classé'),
        h('div', { class: 'rk-head' }, rankBadge(r, true), h('div', { class: 'rk-info' },
          h('div', { class: 'rk-pts' }, r.next ? r.lp + ' PC' : d.pts + ' PC'),
          h('div', { class: 'rk-bar' }, h('i', { style: { width: pct + '%' } })),
          h('small', {}, r.next ? (r.next - d.pts) + ' PC avant ' + rankOf(r.next).label : 'Sommet du classement !'),
          h('small', {}, 'Adversaires : bots niveau ' + botLevelFor(d.pts) + ' / 20'),
          h('small', {}, (d.played || 0) + ' parties · ' + (d.wins || 0) + ' victoires'))),
        last ? h('div', { class: 'rk-last' + (last.delta >= 0 ? ' up' : ' down') }, (last.delta >= 0 ? '+' : '') + last.delta + ' PC', last.promoted ? h('em', {}, 'Promotion : ' + last.after.label + ' !') : last.demoted ? h('em', {}, 'Rétrogradé en ' + last.after.label) : null) : null,
        this.menu.el)),
      hints([['◀ ▶', 'Changer'], ['Valider', 'Choisir'], ['Retour', 'Menu']]));
    app.ui.appendChild(this.el);
  }

  play() {
    const app = this.app;
    const dev = this.lastDev || 'kb1';
    const lvl = botLevelFor(ranked.pts);
    const me = ROSTER[this.pick.char];
    const skin = this.owned[this.pick.skin] ? this.owned[this.pick.skin].id : 'base';
    store.set('rankedPick', { char: this.pick.char, skin });
    const others = ROSTER.filter((c) => c.id !== me.id).sort(() => Math.random() - 0.5);
    app.session.players = [
      { slot: 0, dev, charId: me.id, skin },
      ...[1, 2, 3].map((i) => ({ slot: i, dev: null, charId: others[i].id, skin: 'base', rankLevel: Math.max(1, Math.min(20, lvl + [-1, 0, 1][i - 1])) })),
    ];
    app.go(app.screens.match({ games: null, variant: 0, rounds: 3, teamMode: TEAM_MODES[0], botLevel: 1, ranked: true }));
  }

  update(dt) { this.app.lobby && this.app.lobby.update(dt); }
  onEvent(ev) { if (ev.dev) this.lastDev = ev.dev; this.menu.handle(ev); }
  exit() { this.el.remove(); }
}

export class LeaderboardScreen {
  enter(app) {
    this.app = app;
    if (!app.lobby) app.lobby = buildLobby(app);
    const list = leaderboard(profile.name);
    const meIdx = list.findIndex((e) => e.me);
    const rows = list.slice(0, 50).map((e) => h('div', { class: 'lb-row' + (e.me ? ' me' : ''), style: { '--tc': e.rank.tier.color } },
      h('span', { class: 'lb-pos' }, e.pos),
      h('span', { class: 'lb-name' }, e.name, e.bot ? h('em', { class: 'bot-tag' }, 'BOT') : h('em', { class: 'me-tag' }, 'TOI')),
      h('span', { class: 'lb-rank' }, e.rank.label),
      h('span', { class: 'lb-pts' }, e.pts + ' PC')));
    this.list = h('div', { class: 'lb-list' }, rows);
    this.el = h('div', { class: 'screen lb' },
      h('div', { class: 'panel lb-panel' },
        h('h2', {}, 'Classement'),
        h('p', { class: 'lb-note' }, 'Il n\'y a pas encore de joueurs en ligne : tes rivaux sont des bots, marqués BOT. Ils progressent eux aussi avec le temps.'),
        this.list,
        h('p', { class: 'lb-note' }, 'Ta place : ' + (meIdx + 1) + ' / ' + list.length)),
      hints([['▲ ▼', 'Défiler'], ['Retour', 'Classé']]));
    app.ui.appendChild(this.el);
    setTimeout(() => { const me = this.list.querySelector('.me'); if (me) me.scrollIntoView({ block: 'center' }); }, 50);
  }
  update(dt) { this.app.lobby && this.app.lobby.update(dt); }
  onEvent(ev) {
    if (ev.type === 'up') this.list.scrollTop -= 60;
    else if (ev.type === 'down') this.list.scrollTop += 60;
    else if (ev.type === 'back' || ev.type === 'confirm') this.app.go(new RankedScreen());
  }
  exit() { this.el.remove(); }
}
