// Écrans du jeu en ligne : créer ou rejoindre un salon, puis le salon où
// chacun choisit son personnage pendant que l'hôte règle la partie.
import { h } from './dom.js';
import { MenuList } from './menu.js';
import { buildLobby } from './lobby3d.js';
import { hints, logo } from './screens.js';
import { GAMES, FAMILIES } from '../minigames/index.js';
import { ROSTER, SLOT_COLORS, TEAM_INFO } from '../characters/roster.js';
import { BOT_LEVELS } from '../characters/fighter.js';
import { TEAM_MODES, ROUNDS, CHAOS_NAMES, FINALE_NAMES, isVariantUnlocked, cupCard } from './setup.js';
import { CUP_NAMES, cupOpts } from '../modes/cups.js';
import { input } from '../input/input.js';
import { sfx, music } from '../audio/audio.js';
import { realtimeConfig } from '../net/realtime.js';
import { HostLink, ClientLink } from '../net/link.js';
import { NetSession, makeCode, cleanCode } from '../net/session.js';
import { skinById, hatName } from '../meta/shop.js';
import { keysLine } from './select.js';
import { presence } from './contacts.js';
import { shareLink } from '../meta/social.js';
import { isTouch } from '../engine/device.js';
import { publicUrl } from '../engine/pc.js';

const inviteLink = (code) => publicUrl() + '?salon=' + code;

export class OnlineMenu {
  constructor(opts = {}) { this.opts = opts; }

  enter(app) {
    this.app = app;
    if (!app.lobby) app.lobby = buildLobby(app);
    music.play('menu');
    this.status = h('p', { class: 'ol-status' + (this.opts.message ? ' err' : '') }, this.opts.message || 'Joue avec tes amis, chacun chez soi.');
    this.menu = new MenuList([
      { label: 'Créer un salon', sub: 'Tu reçois un code à donner à tes amis', big: true, onSelect: () => this.create() },
      { label: 'Rejoindre un salon', sub: 'Entre le code de ton ami', onSelect: () => app.go(new JoinScreen()) },
      { label: 'Retour', onSelect: () => app.go(app.screens.mainMenu()) },
    ], { onBack: () => app.go(app.screens.mainMenu()) });
    this.el = h('div', { class: 'screen main-menu online' },
      h('div', { class: 'mm-left' }, logo(true), h('div', { class: 'panel ol-panel' }, h('h2', {}, 'Jouer en ligne'), this.status, this.menu.el)),
      hints([['Valider', 'Choisir'], ['Retour', 'Menu']]));
    app.ui.appendChild(this.el);
    realtimeConfig().then((cfg) => {
      this.cfg = cfg;
      if (!cfg) this.setStatus('Le jeu en ligne fonctionne sur la version hébergée du jeu (lien public). Ici, joue en local !', true);
    });
  }

  setStatus(text, err = false) { this.status.textContent = text; this.status.className = 'ol-status' + (err ? ' err' : ''); }

  async create() {
    if (this.busy) return;
    if (!this.cfg) { sfx.locked(); return; }
    this.busy = true;
    this.setStatus('Création du salon…');
    const code = makeCode();
    const app = this.app;
    let session;
    const link = new HostLink(this.cfg, code, {
      onPeer: (p) => session.peerJoined(p),
      onMessage: (p, m) => session.onHostMessage(p, m),
      onLeave: (p) => session.peerLeft(p),
    });
    session = new NetSession(app, 'host', link, code);
    try {
      await link.start();
    } catch {
      this.busy = false;
      this.setStatus('Impossible de joindre le serveur. Vérifie ta connexion et réessaie.', true);
      return;
    }
    app.net = session;
    app.go(new OnlineLobby(session));
  }

  update(dt) { this.app.lobby && this.app.lobby.update(dt); }
  onEvent(ev) { this.menu.handle(ev); }
  exit() { this.el.remove(); }
}

export class JoinScreen {
  constructor(code = '') { this.code = cleanCode(code); }

  enter(app) {
    this.app = app;
    if (!app.lobby) app.lobby = buildLobby(app);
    this.field = h('input', { class: 'ol-code', maxlength: '4', placeholder: 'CODE', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
    this.field.value = this.code;
    this.status = h('p', { class: 'ol-status' }, 'Tape le code à 4 lettres du salon' + (isTouch ? '.' : ', puis Entrée.'));
    const go = h('button', { class: 'menu-item big focus', type: 'button' }, h('span', { class: 'mi-label' }, 'Rejoindre'));
    const back = h('button', { class: 'menu-item', type: 'button' }, h('span', { class: 'mi-label' }, 'Retour'));
    go.addEventListener('click', () => this.join());
    back.addEventListener('click', () => this.back());
    this.field.addEventListener('input', () => { this.field.value = cleanCode(this.field.value); });
    this.field.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); this.join(); }
      if (e.key === 'Escape') { e.preventDefault(); this.back(); }
    });
    this.el = h('div', { class: 'screen main-menu online' },
      h('div', { class: 'mm-left' }, logo(true), h('div', { class: 'panel ol-panel' }, h('h2', {}, 'Rejoindre un salon'), this.field, this.status, h('div', { class: 'menu' }, go, back))));
    app.ui.appendChild(this.el);
    if (!isTouch) setTimeout(() => this.field.focus(), 50); // au doigt, le clavier cacherait l'écran
    realtimeConfig().then((cfg) => {
      this.cfg = cfg;
      if (!cfg) this.setStatus('Le jeu en ligne fonctionne sur la version hébergée du jeu (lien public).', true);
      else if (this.code.length === 4) this.join();
    });
  }

  setStatus(text, err = false) { this.status.textContent = text; this.status.className = 'ol-status' + (err ? ' err' : ''); }
  back() { if (this.busy) { this.cancel = true; } this.app.go(new OnlineMenu()); }

  async join() {
    const code = cleanCode(this.field.value);
    if (code.length !== 4) { sfx.locked(); this.setStatus('Le code fait 4 lettres.', true); return; }
    if (!this.cfg || this.busy) return;
    this.busy = true;
    this.setStatus('Connexion au salon ' + code + '…');
    const app = this.app;
    let session;
    const link = new ClientLink(this.cfg, code, {
      onMessage: (m) => session.onClientMessage(m),
      onClose: () => session.hostGone('Connexion perdue avec l\'hôte'),
    });
    session = new NetSession(app, 'client', link, code);
    try {
      await link.connect();
    } catch (e) {
      this.busy = false;
      if (!this.cancel) this.setStatus(e.message + '.', true);
      return;
    }
    if (this.cancel) { link.close(); return; }
    sfx.join();
    app.net = session;
    app.go(new OnlineLobby(session));
  }

  update(dt) { this.app.lobby && this.app.lobby.update(dt); }
  onEvent(ev) { if (document.activeElement !== this.field && ev.type === 'back') this.back(); }
  exit() { this.el.remove(); }
}

export class OnlineLobby {
  backType = 'pause';
  constructor(session) { this.s = session; }

  enter(app) {
    this.app = app;
    const s = this.s;
    app.lobby = buildLobby(app);
    music.play('menu');
    const cfg = s.lobby.cfg;
    if (s.isHost) {
      const gameNames = ['Au hasard', ...GAMES.map((g) => g.meta.name)];
      this.menu = new MenuList([
        { label: 'Coupe de Midas', options: CUP_NAMES, value: cfg.cup | 0, onChange: (v) => { cfg.cup = v; this.cupRows(); s.pushLobby(); } },
        { label: 'Mini-jeu', options: gameNames, value: cfg.game, onChange: (v) => { cfg.game = v; s.pushLobby(); } },
        { label: 'Variante', options: ['Normale', 'Corsée'], value: cfg.variant, isLocked: (v) => v === 1 && !this.variantOk(), onChange: (v) => { cfg.variant = v; s.pushLobby(); } },
        { label: 'Manches', options: ROUNDS.map(String), value: cfg.rounds, onChange: (v) => { cfg.rounds = v; s.pushLobby(); } },
        { label: 'Équipes', options: TEAM_MODES.map((t) => t.name), value: cfg.teams, onChange: (v) => { cfg.teams = v; s.pushLobby(); } },
        { label: 'Roue du chaos', options: CHAOS_NAMES, value: cfg.chaos | 0, onChange: (v) => { cfg.chaos = v; s.pushLobby(); } },
        { label: 'Finale si égalité', options: FINALE_NAMES, value: cfg.finale | 0, onChange: (v) => { cfg.finale = v; s.pushLobby(); } },
        { label: 'Bots', options: BOT_LEVELS.map((b) => b.name), value: cfg.bots, onChange: (v) => { cfg.bots = v; s.pushLobby(); } },
        { label: 'Lancer la partie !', big: true, onSelect: () => this.launch() },
        { label: 'Inviter mes amis', sub: 'Envoie une invitation à tes amis en ligne', onSelect: () => { presence.beat(); const n = presence.inviteAll(); this.flash(n ? n + ' invitation' + (n > 1 ? 's' : '') + ' envoyée' + (n > 1 ? 's' : '') : 'Aucun ami en ligne pour l\'instant (menu Amis).'); } },
        { label: 'Fermer le salon', onSelect: () => this.quit() },
      ]);
    }
    this.code = h('div', { class: 'ol-code-big' });
    this.slotsEl = h('div', { class: 'ol-slots' });
    this.side = h('div', { class: 'ol-side' });
    this.toastEl = h('div', { class: 'ol-toast' });
    const copy = h('button', { class: 'ol-copy', type: 'button' }, isTouch ? 'Inviter un ami' : 'Copier le lien d\'invitation');
    copy.addEventListener('click', () => {
      if (isTouch) { shareLink(inviteLink(s.code), 'Rejoins mon salon Midas Brawl, code ' + s.code + ' !').then((r) => { if (r === 'copied') this.flash('Lien copié : colle-le à ton ami !'); }); return; }
      navigator.clipboard?.writeText(inviteLink(s.code)).then(() => { copy.textContent = 'Lien copié !'; setTimeout(() => (copy.textContent = 'Copier le lien d\'invitation'), 1600); }, () => {});
    });
    this.el = h('div', { class: 'screen ol-lobby' },
      h('div', { class: 'ol-head' }, h('div', { class: 'ol-code-box' }, h('small', {}, s.isHost ? 'Code du salon' : 'Salon'), this.code, s.isHost ? copy : null)),
      this.slotsEl,
      h('div', { class: 'ol-bottom' }, s.isHost ? h('div', { class: 'panel ol-menu' }, this.menu.el) : null, this.side),
      this.toastEl,
      hints([['Action', 'Rejoindre / prêt'], ['◀ ▶', 'Perso'], ['▲', 'Couleur'], ['▼', 'Chapeau'], ['Retour', 'Annuler'], ['Échap', 'Quitter']]));
    app.ui.appendChild(this.el);
    this.off = s.onChange(() => this.render());
    this.render();
    presence.beat(); // les amis voient tout de suite le salon
  }

  // En coupe, le mini-jeu et le nombre de manches sont imposés : lignes grisées.
  cupRows() {
    if (!this.menu) return;
    const on = !!this.menu.items[0].value;
    let ch = false;
    for (const it of this.menu.items) if ((it.label === 'Mini-jeu' || it.label === 'Manches') && !!it.disabled !== on) { it.disabled = on; ch = true; }
    if (ch) this.menu.render();
  }

  variantOk() {
    const c = this.s.lobby.cfg;
    const co = cupOpts(c.cup);
    if (co) return co.games.every((g) => isVariantUnlocked(g.meta.id));
    if (c.game === 0) return GAMES.every((g) => isVariantUnlocked(g.meta.id));
    return isVariantUnlocked(GAMES[c.game - 1].meta.id);
  }

  launch() {
    const c = this.s.lobby.cfg;
    if (c.variant === 1 && !this.variantOk()) c.variant = 0;
    if (!this.s.launch()) { sfx.locked(); this.flash('Tous les joueurs doivent être prêts ' + (isTouch ? '(touche « Prêt »).' : '(Action pour rejoindre, puis Action).')); }
  }

  quit() {
    this.s.leave();
    this.app.go(new OnlineMenu());
  }

  flash(text) { this.toastEl.textContent = text; this.toastEl.classList.add('on'); clearTimeout(this.ft); this.ft = setTimeout(() => this.toastEl.classList.remove('on'), 2600); }

  ownerName(owner) {
    if (owner === this.s.myIdx) return 'Toi';
    return owner === 0 ? 'Hôte' : 'Ami ' + owner;
  }

  // Au doigt : boutons sur sa propre place.
  touchSlot(sl, c) {
    const btn = (type, text, cls = 'tb-arr') => h('button', { class: cls, type: 'button', onclick: () => this.onEvent({ type, dev: 'touch' }) }, text);
    return [
      h('div', { class: 'ol-face' }, sl.ready ? null : btn('left', '◀\uFE0E'), h('img', { src: this.app.portraits[c.id] || '' }), sl.ready ? null : btn('right', '▶\uFE0E')),
      h('b', {}, c.name),
      sl.ready ? h('span', { class: 'ol-skin' }, skinById(sl.skin).name) : btn('down', 'Tenue : ' + skinById(sl.skin).name, 'tb-skin'),
      sl.ready ? btn('back', 'Prêt ! (changer)', 'tb-go ok') : btn('confirm', 'Prêt', 'tb-go'),
    ];
  }

  render() {
    const s = this.s, L = s.lobby;
    const joined = L.slots.some((sl) => sl && sl.owner === s.myIdx && sl.dev === 'touch');
    this.code.textContent = L.code;
    this.slotsEl.innerHTML = '';
    L.slots.forEach((sl, i) => {
      if (!sl) {
        this.slotsEl.appendChild(h('div', { class: 'ol-slot empty', style: { '--pc': SLOT_COLORS[i] } }, h('b', {}, 'Place libre'), isTouch ? (joined ? null : h('button', { class: 'tb-go', type: 'button', onclick: () => this.onEvent({ type: 'confirm', dev: 'touch' }) }, 'Rejoindre')) : h('span', {}, 'Appuie sur Action pour rejoindre'), h('em', {}, 'sinon : bot')));
        return;
      }
      const c = ROSTER.find((r) => r.id === sl.charId);
      const mine = sl.owner === s.myIdx;
      this.slotsEl.appendChild(h('div', { class: 'ol-slot' + (sl.ready ? ' ready' : '') + (mine ? ' mine' : ''), style: { '--pc': SLOT_COLORS[i] } },
        h('small', {}, 'J' + (i + 1) + ' · ' + this.ownerName(sl.owner) + (mine ? ' (' + input.deviceName(sl.dev) + ')' : '')),
        ...(mine && sl.dev === 'touch' ? this.touchSlot(sl, c) : [h('div', { class: 'ol-face' }, !sl.ready && mine ? h('i', {}, '◀') : null, h('img', { src: this.app.portraits[c.id] || '' }), !sl.ready && mine ? h('i', {}, '▶') : null),
        h('b', {}, c.name),
        h('span', { class: 'ol-skin' }, (!sl.ready && mine ? '▲ ' : '') + skinById(sl.skin).name),
        h('span', { class: 'ol-skin' }, (!sl.ready && mine ? '▼ ' : '') + hatName(sl.skin)),
        mine ? keysLine(sl.dev, 'ol-keys') : null,
        h('span', { class: 'ol-state' }, sl.ready ? 'Prêt !' : 'Choisit…')])));
    });
    const cfg = L.cfg;
    const g = cfg.game > 0 ? GAMES[cfg.game - 1].meta : null;
    this.side.innerHTML = '';
    const co = cupOpts(cfg.cup);
    if (co) this.side.appendChild(cupCard(co.cup));
    const fam = g ? FAMILIES[g.family] : null;

    this.side.appendChild(h('div', { class: 'game-card' },
      co ? null : h('span', { class: 'fam', style: { background: fam ? fam.color : '#c77dff' } }, fam ? fam.name : 'Surprise'),
      co ? null : h('h3', {}, g ? g.name : 'Au hasard'),
      co ? null : h('p', {}, g ? g.rule : 'Un mini-jeu différent à chaque manche, parmi les ' + GAMES.length + '.'),
      h('p', { class: 'ol-cfg' }, (co ? '4 manches' : ROUNDS[cfg.rounds] + ' manche' + (ROUNDS[cfg.rounds] > 1 ? 's' : '')) + ' · ' + TEAM_MODES[cfg.teams].name + ' · bots ' + BOT_LEVELS[cfg.bots].name.toLowerCase() + (cfg.finale ? ' · sans finale' : ' · finale si égalité')),
      cfg.teams ? h('p', { class: 'ol-cfg' }, TEAM_MODES[cfg.teams].teams.map((t, i) => 'J' + (i + 1) + ' ' + TEAM_INFO[t].name).join(' · ')) : null,
      !s.isHost ? h('p', { class: 'ol-wait' }, s.canLaunch() ? 'L\'hôte peut lancer la partie' : 'En attente des joueurs…') : null,
      s.desync ? h('p', { class: 'ol-wait err' }, 'Désynchronisation détectée pendant la dernière partie.') : null));
    if (s.lastToast && performance.now() - s.lastToast.t < 100) this.flash(s.lastToast.text);
    if (this.menu) { this.cupRows(); this.menu.render(); }
  }

  update(dt) { this.app.lobby && this.app.lobby.update(dt); }

  onEvent(ev) {
    const s = this.s;
    if (ev.type === 'pause') { if (s.isHost) this.quit(); else { s.leave(); this.app.go(new OnlineMenu()); } return; }
    if (s.isHost) {
      const r = s.devEvent(0, ev.dev, ev.type);
      if (r === 'menu') this.menu.handle(ev);
    } else {
      // Une place pour un appareil non inscrit : seule « Action » compte.
      s.link.send({ t: 'ev', d: ev.dev, e: ev.type });
    }
  }

  exit() { this.off && this.off(); this.el.remove(); }
}

// Panneau « Quitter ? » pendant une partie en ligne (le jeu continue).
export class NetOverlay {
  constructor(app, session) {
    this.app = app; this.s = session;
    const host = session.isHost;
    this.menu = new MenuList([
      { label: 'Continuer', onSelect: () => this.close() },
      host && { label: 'Finir la manche maintenant', sub: 'Pour tout le monde, selon les scores actuels', onSelect: () => { session.hostCommand('end'); this.close(); } },
      host && { label: 'Terminer le combat', sub: 'Dernière manche pour tous, puis podium', onSelect: () => { session.hostCommand('finish'); this.close(); } },
      host && { label: 'Retour au salon pour tous', onSelect: () => { this.close(); session.hostCommand('lobby'); } },
      { label: host ? 'Fermer le salon' : 'Quitter la partie', sub: host ? 'Tout le monde est renvoyé au menu en ligne' : 'Ton perso reste immobile jusqu\'à la fin du combat', onSelect: () => this.leave() },
    ], { onBack: () => this.close() });
    this.el = h('div', { class: 'pause' }, h('div', { class: 'panel' }, h('h2', {}, host ? 'Menu de l\'hôte' : 'En ligne'), h('p', { class: 'ol-status' }, 'La partie continue pendant que ce menu est ouvert.'), this.menu.el));
    app.ui.appendChild(this.el);
  }
  close() { this.el.remove(); this.s.overlay = null; }
  leave() { this.close(); this.s.leave(); this.app.go(new OnlineMenu()); }
  onEvent(ev) { if (ev.type === 'pause') this.close(); else this.menu.handle(ev); }
}
