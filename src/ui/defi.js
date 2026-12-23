// Lien de défi : un ami t'envoie son score sur une épreuve précise (mini-jeu,
// règle du chaos, rivaux). Tu joues la même, autant de fois que tu veux, et
// tu peux renvoyer ton propre défi.
import { h } from './dom.js';
import { input } from '../input/input.js';
import { MenuList } from './menu.js';
import { buildLobby } from './lobby3d.js';
import { hints } from './screens.js';
import { ROSTER } from '../characters/roster.js';
import { TEAM_MODES } from './setup.js';
import { defi, shareLink } from '../meta/social.js';
import { profile } from '../meta/profile.js';
import { music, sfx } from '../audio/audio.js';
import { store } from '../engine/util.js';

// Bouton « Défier un ami » : construit le lien depuis l'épreuve jouée.
export function sendDefi(app, d, onDone) {
  const url = defi.link(d);
  const G = d.G || null;
  const text = (d.n || 'Un ami') + ' te défie sur ' + (G ? G.meta.name : 'Midas Brawl') + ' : ' + d.s + ' points à battre !';
  shareLink(url, text).then((r) => {
    if (r === 'copied') app.toast('Lien du défi copié : colle-le à ton ami !');
    else if (r === 'shown') { app.toast('Copie ce lien : ' + url); console.log(url); }
    onDone && onDone(r, url);
  });
}

export class DefiScreen {
  constructor(d, opts = {}) { this.d = d; this.opts = opts; }

  enter(app) {
    this.app = app;
    if (!app.lobby) app.lobby = buildLobby(app);
    music.play('menu');
    const d = this.d, m = d.G.meta;
    this.char = Math.max(0, ROSTER.findIndex((r) => r.id === ((store.get('lastChar', null) || {}).charId || d.char)));
    const last = this.opts.last;
    const best = Math.max(last || 0, this.opts.best || 0);
    this.menu = new MenuList([
      { label: 'Personnage', options: ROSTER.map((r) => r.name), value: this.char, onChange: (v) => { this.char = v; } },
      { label: last == null ? 'Relever le défi' : 'Réessayer', sub: 'Une manche contre 3 bots difficiles', big: true, onSelect: () => this.play() },
      best ? { label: 'Renvoyer un défi', sub: 'Ton score : ' + best + ' points', onSelect: () => this.resend(best) } : null,
      { label: 'Menu principal', onSelect: () => app.go(app.screens.mainMenu()) },
    ].filter(Boolean), { onBack: () => app.go(app.screens.mainMenu()) });
    const won = last != null && last > d.score;
    this.el = h('div', { class: 'screen main-menu challenge defi' },
      h('div', { class: 'mm-left' }, h('div', { class: 'panel ct-panel' },
        h('h2', {}, d.name + ' te défie !'),
        h('div', { class: 'ch-game' }, h('b', {}, m.name), d.mod ? h('span', { class: 'ic-chaos', style: { '--mc': d.mod.color } }, 'Chaos : ' + d.mod.name, h('small', {}, d.mod.desc)) : null),
        h('p', { class: 'ol-status' }, m.rule),
        h('div', { class: 'pf-stats ch-stats' },
          h('span', {}, h('b', {}, d.score), 'À battre'),
          h('span', {}, h('b', {}, best || '—'), 'Ton meilleur'),
          h('span', {}, h('b', {}, last == null ? '—' : won ? 'Battu !' : 'Raté'), 'Dernier essai')),
        last != null ? h('p', { class: 'df-verdict' + (won ? ' win' : '') }, won ? 'Bravo, tu as battu ' + d.name + ' ! Renvoie-lui un défi pour le narguer.' : 'Encore ' + (d.score - last + 1) + ' points pour passer devant.') : null,
        this.menu.el,
        h('p', { class: 'pf-legal' }, 'Score : place (1 000 à 100) + survie (jusqu\'à 300) + score du mini-jeu (jusqu\'à 100). Les rivaux sont des bots.'))),
      hints([['▲ ▼', 'Choisir'], ['Valider', 'Jouer'], ['Retour', 'Menu']]));
    app.ui.appendChild(this.el);
  }

  play() {
    const app = this.app, d = this.d, me = ROSTER[this.char];
    store.set('lastChar', { charId: me.id, skin: (store.get('lastChar', null) || {}).skin || 'base' });
    const rivals = d.rivals.map((id, i) => (id === me.id ? ROSTER[(ROSTER.indexOf(me) + 3 + i) % ROSTER.length].id : id));
    app.session.players = [{ slot: 0, dev: this.lastDev || input.lastDevice, charId: me.id, skin: (store.get('lastChar', null) || {}).skin || 'base' },
      ...rivals.map((id, i) => ({ slot: i + 1, dev: null, charId: id, skin: 'base' }))];
    app.go(app.screens.match({ games: [d.G], variant: 0, rounds: 1, teamMode: TEAM_MODES[0], botLevel: 2, chaos: d.mod ? 1 : 0, forceMod: d.mod ? d.mod.id : null, defi: { ...d, best: Math.max(this.opts.last || 0, this.opts.best || 0) } }));
  }

  resend(score) {
    sfx.confirm();
    const d = this.d;
    sendDefi(this.app, { g: d.G.meta.id, m: d.mod ? d.mod.id : null, r: d.rivals, c: ROSTER[this.char].id, s: score, n: profile.name, G: d.G });
  }

  update(dt) { this.app.lobby.update(dt); }
  onEvent(ev) { if (ev.dev) this.lastDev = ev.dev; this.menu.handle(ev); }
  exit() { this.el.remove(); }
}
