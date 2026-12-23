// Mode classé : rang, points, lancement d'une partie contre des bots du
// niveau du joueur, et classement (rivaux bots clairement signalés).
import { h } from './dom.js';
import { input } from '../input/input.js';
import { MenuList } from './menu.js';
import { buildLobby } from './lobby3d.js';
import { hints } from './screens.js';
import { ROSTER } from '../characters/roster.js';
import { TEAM_MODES } from './setup.js';
import { isTouch } from '../engine/device.js';
import { HATS } from '../characters/hats.js';
import { skinsFor, splitOutfit, joinOutfit, hatKey, wallet } from '../meta/shop.js';
import { ranked, rankOf, botLevelFor, leaderboard, TIERS } from '../meta/ranked.js';
import { profile } from '../meta/profile.js';
import { rankOnline } from '../net/rankonline.js';
import { nameTag } from './nametag.js';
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
    this.pick = { char: Math.min(pref.char, ROSTER.length - 1) };
    // Couleurs et chapeaux possédés pour le perso choisi ; son choix est retenu.
    const id = () => ROSTER[this.pick.char].id;
    const hats = [{ id: '', name: 'Sans chapeau' }, ...HATS.filter((x) => wallet.owns(hatKey(x.id)))];
    const skins = () => skinsFor(id()).filter((s) => wallet.owns(s.id));
    const colorRow = { label: 'Couleur' }, hatRow = { label: 'Chapeau', options: hats.map((x) => x.name) };
    const wear = () => wallet.wear(id(), joinOutfit(skins()[colorRow.value].id, hats[hatRow.value].id));
    const dress = () => { const o = splitOutfit(wallet.outfit(id())); colorRow.options = skins().map((s) => s.name); colorRow.value = Math.max(0, skins().findIndex((s) => s.id === o.skin)); hatRow.value = Math.max(0, hats.findIndex((x) => x.id === o.hat)); };
    colorRow.onChange = hatRow.onChange = wear;
    dress();
    // Petit écran : Jouer d'abord, pour rester visible sans faire défiler.
    const play = { label: 'Jouer en classé', sub: '3 manches contre 3 bots de ton niveau', big: true, onSelect: () => this.play() };
    this.menu = new MenuList([
      ...(isTouch ? [play] : []),
      { label: 'Personnage', options: ROSTER.map((c) => c.name), value: this.pick.char, onChange: (v) => { this.pick.char = v; dress(); } },
      colorRow, hatRow,
      ...(isTouch ? [] : [play]),
      { label: 'Classement', onSelect: () => app.go(new LeaderboardScreen()) },
      ...(isTouch ? [] : [{ label: 'Changer de pseudo', onSelect: () => this.tag.edit() }]),
      { label: 'Retour', onSelect: () => app.go(app.screens.mainMenu()) },
    ], { onBack: () => app.go(app.screens.mainMenu()) });
    const last = this.opts.last;
    this.tag = nameTag();
    this.headEl = h('div', { class: 'rk-head' });
    this.onlineEl = h('p', { class: 'rk-online' }, 'Connexion au classement en ligne…');
    this.renderHead();
    this.el = h('div', { class: 'screen main-menu ranked' },
      h('div', { class: 'mm-left' }, h('div', { class: 'panel rk-panel' },
        h('div', { class: 'rk-title' }, h('h2', {}, 'Classé'), this.tag.el),
        this.headEl,
        this.onlineEl,
        last ? h('div', { class: 'rk-last' + (last.delta >= 0 ? ' up' : ' down') }, (last.delta >= 0 ? '+' : '') + last.delta + ' PC', last.promoted ? h('em', {}, 'Promotion : ' + last.after.label + ' !') : last.demoted ? h('em', {}, 'Rétrogradé en ' + last.after.label) : null) : null,
        this.menu.el)),
      hints([['◀ ▶', 'Changer'], ['Valider', 'Choisir'], ['Retour', 'Menu']]));
    app.ui.appendChild(this.el);
    rankOnline.join(ranked.pts).then((r) => {
      if (!this.el.isConnected || !r) return;
      ranked.sync(r.pts);
      this.renderHead();
      this.onlineEl.textContent = 'En ligne : ' + r.pos + 'e sur ' + Math.max(r.total, r.pos) + ' vrais joueurs';
    }, () => {
      this.onlineEl.textContent = location.protocol === 'file:' ? 'Classement en ligne : sur la version hébergée du jeu' : 'Classement en ligne indisponible pour le moment (tes points restent sur cet appareil)';
    });
  }

  renderHead() {
    const d = ranked.data, r = rankOf(d.pts);
    const pct = r.next ? Math.round(((d.pts - r.floor) / (r.next - r.floor)) * 100) : 100;
    this.headEl.innerHTML = '';
    this.headEl.append(rankBadge(r, true), h('div', { class: 'rk-info' },
      h('div', { class: 'rk-pts' }, r.next ? r.lp + ' PC' : d.pts + ' PC'),
      h('div', { class: 'rk-bar' }, h('i', { style: { width: pct + '%' } })),
      h('small', {}, r.next ? (r.next - d.pts) + ' PC avant ' + rankOf(r.next).label : 'Sommet du classement !'),
      h('small', {}, 'Adversaires : bots niveau ' + botLevelFor(d.pts) + ' / 20'),
      h('small', {}, (d.played || 0) + ' parties · ' + (d.wins || 0) + ' victoires')));
  }

  play() {
    const app = this.app;
    const dev = this.lastDev || input.lastDevice;
    const lvl = botLevelFor(ranked.pts);
    const me = ROSTER[this.pick.char];
    const skin = wallet.outfit(me.id);
    store.set('rankedPick', { char: this.pick.char, skin });
    const others = ROSTER.filter((c) => c.id !== me.id).sort(() => Math.random() - 0.5);
    app.session.players = [
      { slot: 0, dev, charId: me.id, skin },
      ...[1, 2, 3].map((i) => ({ slot: i, dev: null, charId: others[i].id, skin: 'base', rankLevel: Math.max(1, Math.min(20, lvl + [-1, 0, 1][i - 1])) })),
    ];
    app.go(app.screens.match({ games: null, variant: 0, rounds: 3, teamMode: TEAM_MODES[0], botLevel: 1, ranked: true }));
  }

  update(dt) { this.app.lobby && this.app.lobby.update(dt); }
  onEvent(ev) { if (ev.dev) this.lastDev = ev.dev; if (!this.tag.editing) this.menu.handle(ev); }
  exit() { this.el.remove(); }
}

// Deux onglets : vrais joueurs (en ligne) et rivaux bots (toujours marqués BOT).
export class LeaderboardScreen {
  enter(app) {
    this.app = app;
    if (!app.lobby) app.lobby = buildLobby(app);
    this.tab = 0;
    this.online = null;
    this.tabsEl = h('div', { class: 'lb-tabs' });
    this.note = h('p', { class: 'lb-note' });
    this.list = h('div', { class: 'lb-list' });
    this.foot = h('p', { class: 'lb-note' });
    this.el = h('div', { class: 'screen lb' },
      h('div', { class: 'panel lb-panel' }, h('h2', {}, 'Classement'), this.tabsEl, this.note, this.list, this.foot),
      hints([['◀ ▶', 'Onglet'], ['▲ ▼', 'Défiler'], ['Retour', 'Classé']]));
    app.ui.appendChild(this.el);
    this.tag = nameTag({ onClose: () => this.render(), onSaved: (sent) => sent.then(() => this.load()) });
    this.render();
    this.load();
  }

  load() {
    return rankOnline.join(ranked.pts).then((me) => {
      ranked.sync(me.pts);
      this.me = me;
      return rankOnline.top(50);
    }).then((rows) => { this.online = rows || []; if (this.el.isConnected) this.render(); }, () => { this.online = false; if (this.el.isConnected) this.render(); });
  }

  row(e) {
    const r = rankOf(e.pts);
    return h('div', { class: 'lb-row' + (e.me ? ' me' : ''), style: { '--tc': r.tier.color } },
      h('span', { class: 'lb-pos' }, e.pos),
      h('span', { class: 'lb-name' }, e.me ? this.tag.el : e.name, e.bot ? h('em', { class: 'bot-tag' }, 'BOT') : e.me ? h('em', { class: 'me-tag' }, 'TOI') : h('em', { class: 'real-tag' }, 'JOUEUR')),
      h('span', { class: 'lb-rank' }, r.label),
      h('span', { class: 'lb-pts' }, e.pts + ' PC'));
  }

  render() {
    if (this.tag.editing) return; // ne pas couper la saisie
    this.tabsEl.innerHTML = '';
    ['Vrais joueurs', 'Rivaux bots'].forEach((t, i) => {
      const b = h('button', { class: 'lb-tab' + (i === this.tab ? ' on' : ''), type: 'button' }, t);
      b.addEventListener('click', () => { this.tab = i; this.render(); });
      this.tabsEl.appendChild(b);
    });
    this.list.innerHTML = '';
    if (this.tab === 0) {
      if (this.online === null) { this.note.textContent = 'Chargement du classement en ligne…'; this.foot.textContent = ''; return; }
      if (this.online === false) {
        this.note.textContent = location.protocol === 'file:' ? 'Le classement des vrais joueurs fonctionne sur la version hébergée du jeu.' : 'Classement en ligne indisponible pour le moment.';
        this.foot.textContent = '';
        return;
      }
      this.note.textContent = 'Les vrais joueurs du mode Classé. Les points sont calculés par le serveur à chaque partie.';
      const myName = this.me ? this.me.name : null, mePts = this.me ? this.me.pts : null;
      let meShown = false;
      for (const e of this.online) {
        const me = !meShown && this.me && e.name === myName && e.pts === mePts;
        if (me) meShown = true;
        this.list.appendChild(this.row({ ...e, me }));
      }
      if (!this.online.length) this.list.appendChild(h('p', { class: 'lb-note' }, 'Personne n\'a encore joué en classé. Sois le premier !'));
      this.foot.textContent = this.me && this.me.played ? 'Ta place : ' + this.me.pos + ' / ' + Math.max(this.me.total, this.me.pos) : 'Joue une partie classée pour apparaître ici.';
    } else {
      const list = leaderboard(profile.name);
      this.note.textContent = 'Tes rivaux d\'entraînement : ce sont des bots, marqués BOT. Ils progressent eux aussi avec le temps.';
      for (const e of list.slice(0, 50)) this.list.appendChild(this.row(e));
      this.foot.textContent = 'Ta place parmi les rivaux : ' + (list.findIndex((e) => e.me) + 1) + ' / ' + list.length;
    }
    setTimeout(() => { const me = this.list.querySelector('.me'); if (me) me.scrollIntoView({ block: 'center' }); }, 50);
  }

  update(dt) { this.app.lobby && this.app.lobby.update(dt); }
  onEvent(ev) {
    if (this.tag.editing) return;
    if (ev.type === 'up') this.list.scrollTop -= 60;
    else if (ev.type === 'down') this.list.scrollTop += 60;
    else if (ev.type === 'left' || ev.type === 'right') { this.tab = 1 - this.tab; this.render(); }
    else if (ev.type === 'back' || ev.type === 'confirm') this.app.go(new RankedScreen());
  }
  exit() { this.el.remove(); }
}
