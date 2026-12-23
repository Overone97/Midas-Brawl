// Amis : pseudo et code ami locaux, présence en ligne et invitations dans un
// salon. Rien n'est enregistré sur un serveur : la présence passe par le
// canal temps réel (messages éphémères) et ne s'affiche que pour les codes
// que tu as ajoutés. Pas de discussion.
import { h } from './dom.js';
import { MenuList } from './menu.js';
import { buildLobby } from './lobby3d.js';
import { hints } from './screens.js';
import { RealtimeChannel, realtimeConfig } from '../net/realtime.js';
import { profile, cleanName, nameRefused } from '../meta/profile.js';
import { saveName, NAME_REFUSED } from './nametag.js';
import { store } from '../engine/util.js';
import { sfx, music } from '../audio/audio.js';
import { referral, shareLink, SITE, REF_GAMES } from '../meta/social.js';

const cleanFriend = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
const BEAT = 20000, ONLINE = 45000;

export const friends = {
  list() { return store.get('friends', []); },
  save(l) { store.set('friends', l); },
  has(code) { return this.list().some((f) => f.code === code); },
  add(code) {
    code = cleanFriend(code);
    if (code.length !== 6) return 'len';
    if (code === profile.code) return 'self';
    if (this.has(code)) return 'dup';
    const l = this.list();
    l.push({ code, name: 'Ami ' + code });
    this.save(l);
    return 'ok';
  },
  remove(code) { this.save(this.list().filter((f) => f.code !== code)); },
  rename(code, name) {
    const l = this.list(), f = l.find((x) => x.code === code);
    if (f && name && f.name !== name) { f.name = name; this.save(l); }
  },
};

export const presence = {
  seen: new Map(), // code -> { t, salon }
  invites: [], // { from, name, salon, t }
  listeners: new Set(),
  async start(app) {
    this.app = app;
    const cfg = await realtimeConfig();
    if (!cfg) return;
    this.cfg = cfg;
    this.connect();
  },
  connect() {
    const ch = (this.ch = new RealtimeChannel(this.cfg.ws, 'midas-presence', (m) => this.onMessage(m)));
    ch.onClose = () => { this.online = false; this.changed(); setTimeout(() => this.connect(), 8000); };
    ch.open(this.cfg.key).then(() => {
      this.online = true;
      this.beat();
      clearInterval(this.iv);
      this.iv = setInterval(() => this.beat(), BEAT);
      this.changed();
    }, () => { setTimeout(() => this.connect(), 15000); });
  },
  salon() { const n = this.app && this.app.net; return n && !n.closed ? n.code : null; },
  beat() {
    if (!this.online) return;
    this.ch.send({ k: 'here', code: profile.code, name: profile.name, salon: this.salon() });
    // Parrainage : on prévient le parrain tant qu'il n'a pas confirmé.
    const p = referral.get();
    if (p && p.done && !p.acked) this.ch.send({ k: 'filleul', to: p.code, from: profile.code, name: profile.name });
  },
  onMessage(m) {
    if (!m || typeof m !== 'object') return;
    if (m.k === 'here' && friends.has(m.code)) {
      const first = !this.isOnline(m.code);
      this.seen.set(m.code, { t: Date.now(), salon: typeof m.salon === 'string' ? m.salon.slice(0, 4) : null });
      friends.rename(m.code, cleanName(m.name));
      // Un ami arrive : on lui répond tout de suite pour qu'il nous voie aussi.
      if (first) this.beat();
      this.changed();
    } else if (m.k === 'filleul' && m.to === profile.code && typeof m.from === 'string') {
      const from = m.from.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      if (from.length !== 6) return;
      if (!friends.has(from)) friends.add(from);
      friends.rename(from, cleanName(m.name));
      if (referral.rewardSponsor(from) && this.app) { sfx.crown(); this.app.toast((cleanName(m.name) || 'Ton ami') + ' a joué ' + REF_GAMES + ' parties grâce à toi : tenue Or rose débloquée !'); }
      this.ch.send({ k: 'filleul-ok', to: from, from: profile.code });
    } else if (m.k === 'filleul-ok' && m.to === profile.code) {
      referral.ack();
    } else if (m.k === 'invite' && m.to === profile.code && friends.has(m.from) && typeof m.salon === 'string') {
      const f = friends.list().find((x) => x.code === m.from);
      const inv = { from: m.from, name: f ? f.name : m.from, salon: m.salon.slice(0, 4).toUpperCase(), t: Date.now() };
      this.invites = [inv, ...this.invites.filter((i) => i.from !== m.from)].slice(0, 5);
      showInviteToast(this.app, inv);
      this.changed();
    }
  },
  isOnline(code) { const s = this.seen.get(code); return !!s && Date.now() - s.t < ONLINE; },
  salonOf(code) { return this.isOnline(code) ? this.seen.get(code).salon : null; },
  invite(code) {
    const salon = this.salon();
    if (!this.online || !salon) return false;
    this.ch.send({ k: 'invite', to: code, from: profile.code, salon });
    return true;
  },
  inviteAll() {
    let n = 0;
    for (const f of friends.list()) if (this.isOnline(f.code) && this.salonOf(f.code) !== this.salon() && this.invite(f.code)) n++;
    return n;
  },
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
  changed() { this.listeners.forEach((fn) => fn()); },
};

function joinSalon(app, code) {
  if (app.net) return false; // déjà dans un salon
  app.go(app.screens.join(code));
  return true;
}

function showInviteToast(app, inv) {
  sfx.join && sfx.join();
  document.querySelectorAll('.inv-toast').forEach((e) => e.remove());
  const el = h('button', { class: 'inv-toast', type: 'button' },
    h('b', {}, inv.name + ' t\'invite dans son salon'),
    h('span', {}, app.net ? 'Termine ta partie, puis va dans Amis pour le rejoindre' : 'Clique ici ou va dans Amis pour rejoindre (salon ' + inv.salon + ')'));
  el.addEventListener('click', () => { el.remove(); joinSalon(app, inv.salon); });
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 9000);
}

export class ContactsScreen {
  enter(app) {
    this.app = app;
    if (!app.lobby) app.lobby = buildLobby(app);
    music.play('menu');
    const me = profile.get();
    this.nameField = h('input', { class: 'ct-input', maxlength: '16', placeholder: 'Ton pseudo', autocomplete: 'off', spellcheck: 'false' });
    this.nameField.value = profile.chosen;
    this.nameField.addEventListener('change', () => {
      if (nameRefused(this.nameField.value)) { sfx.locked(); this.nameField.value = profile.chosen; this.say(NAME_REFUSED, true); return; }
      this.nameField.value = saveName(this.nameField.value).name;
    });
    this.addField = h('input', { class: 'ct-input code', maxlength: '6', placeholder: 'CODE AMI', autocomplete: 'off', spellcheck: 'false' });
    this.addField.addEventListener('input', () => { this.addField.value = cleanFriend(this.addField.value); });
    const addBtn = h('button', { class: 'ol-copy', type: 'button' }, 'Ajouter');
    addBtn.addEventListener('click', () => this.add());
    for (const f of [this.nameField, this.addField]) f.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); if (f === this.addField) this.add(); else f.blur(); }
      if (e.key === 'Escape') { e.preventDefault(); f.blur(); }
    });
    const copy = h('button', { class: 'ol-copy', type: 'button' }, 'Copier');
    copy.addEventListener('click', () => navigator.clipboard?.writeText(me.code).then(() => { copy.textContent = 'Copié !'; setTimeout(() => (copy.textContent = 'Copier'), 1500); }, () => {}));
    // Lien d'invitation : l'ami qui l'ouvre t'ajoute, et après 3 parties
    // vous recevez tous les deux la tenue Or rose.
    const invite = h('button', { class: 'ol-copy', type: 'button' }, 'Partager mon lien');
    invite.addEventListener('click', () => shareLink(SITE + '?ami=' + me.code, 'Viens te battre pour la couronne de Midas avec moi !').then((r) => {
      invite.textContent = r === 'copied' ? 'Lien copié !' : r === 'shared' ? 'Envoyé !' : invite.textContent;
      if (r === 'shown') this.say('Ton lien : ' + SITE + '?ami=' + me.code);
      setTimeout(() => (invite.textContent = 'Partager mon lien'), 1800);
    }));
    const p = referral.get();
    const refNote = h('p', { class: 'ct-ref' }, 'Parrainage : un ami qui arrive par ton lien et joue ' + REF_GAMES + ' parties vous offre la tenue exclusive Or rose à tous les deux.' +
      (referral.count() ? ' Amis parrainés : ' + referral.count() + '.' : '') + (p && !p.done ? ' Ton parrain t\'attend : partie ' + p.n + ' / ' + REF_GAMES + '.' : ''));
    this.status = h('p', { class: 'ol-status' });
    this.listWrap = h('div', { class: 'ct-list' });
    this.el = h('div', { class: 'screen main-menu contacts' },
      h('div', { class: 'mm-left' }, h('div', { class: 'panel ct-panel' },
        h('h2', {}, 'Amis'),
        h('div', { class: 'ct-row' }, h('label', {}, 'Pseudo'), this.nameField),
        h('div', { class: 'ct-row' }, h('label', {}, 'Ton code ami'), h('b', { class: 'ct-code' }, me.code), copy),
        h('div', { class: 'ct-row' }, h('label', {}, 'Ajouter'), this.addField, addBtn),
        h('div', { class: 'ct-row' }, h('label', {}, 'Inviter'), invite),
        refNote,
        this.status,
        this.listWrap)),
      hints([['▲ ▼', 'Choisir'], ['Valider', 'Ouvrir'], ['Retour', 'Menu']]));
    app.ui.appendChild(this.el);
    this.off = presence.onChange(() => this.render());
    this.render();
    if (!presence.cfg) this.say('Les amis en ligne fonctionnent sur la version hébergée du jeu (lien public).', true);
    else this.say('Donne ton code à tes amis. Chacun ajoute le code de l\'autre pour se voir en ligne et s\'inviter. Pas de discussion, juste des invitations.');
  }

  say(t, err = false) { this.status.textContent = t; this.status.className = 'ol-status' + (err ? ' err' : ''); }

  add() {
    const r = friends.add(this.addField.value);
    if (r === 'ok') { sfx.confirm(); this.addField.value = ''; this.say('Ami ajouté ! Il apparaîtra en ligne quand il jouera.'); presence.beat(); }
    else { sfx.locked(); this.say(r === 'len' ? 'Un code ami fait 6 caractères.' : r === 'self' ? 'C\'est ton propre code !' : 'Cet ami est déjà dans ta liste.', true); }
    this.render();
  }

  render() {
    const app = this.app;
    const idx = this.menu ? this.menu.index : 0;
    const items = [];
    if (this.open) {
      const f = this.open, salon = presence.salonOf(f.code);
      items.push({ label: f.name, sub: 'Code ' + f.code + (presence.isOnline(f.code) ? ' · en ligne' : ' · hors ligne'), disabled: true });
      items.push({ label: 'Rejoindre son salon', sub: salon ? 'Salon ' + salon : 'Ton ami n\'est pas dans un salon', disabled: !salon || !!app.net, onSelect: () => joinSalon(app, salon) });
      items.push({ label: 'Inviter dans mon salon', sub: presence.salon() ? 'Il recevra une invitation' : 'Crée d\'abord un salon (Jouer en ligne)', disabled: !presence.salon() || !presence.isOnline(f.code), onSelect: () => { presence.invite(f.code); this.say('Invitation envoyée à ' + f.name + '.'); } });
      items.push({ label: 'Retirer de mes amis', onSelect: () => { friends.remove(f.code); this.open = null; this.render(); } });
      items.push({ label: 'Retour', onSelect: () => { this.open = null; this.render(); } });
    } else {
      for (const inv of presence.invites) {
        if (Date.now() - inv.t > 10 * 60000) continue;
        items.push({ label: 'Invitation de ' + inv.name, sub: 'Rejoindre le salon ' + inv.salon, badge: 'Rejoindre', big: true, disabled: !!app.net, onSelect: () => joinSalon(app, inv.salon) });
      }
      const l = friends.list().sort((a, b) => presence.isOnline(b.code) - presence.isOnline(a.code));
      for (const f of l) {
        const on = presence.isOnline(f.code), salon = presence.salonOf(f.code);
        items.push({ label: (on ? '● ' : '○ ') + f.name, badge: on ? (salon ? 'En salon' : 'En ligne') : 'Hors ligne', sub: 'Code ' + f.code, onSelect: () => { this.open = f; this.render(); } });
      }
      if (!l.length) items.push({ label: 'Aucun ami pour l\'instant', sub: 'Ajoute le code de ton ami ci-dessus', disabled: true });
      items.push({ label: 'Retour', onSelect: () => app.go(app.screens.mainMenu()) });
    }
    this.menu = new MenuList(items, { onBack: () => { if (this.open) { this.open = null; this.render(); } else app.go(app.screens.mainMenu()); }, className: 'ct-menu' });
    if (idx < items.length && !items[idx].disabled) { this.menu.index = idx; this.menu.render(); }
    this.listWrap.innerHTML = '';
    this.listWrap.appendChild(this.menu.el);
  }

  update(dt) {
    this.app.lobby && this.app.lobby.update(dt);
    this.rt = (this.rt || 0) + dt;
    if (this.rt > 5) { this.rt = 0; this.render(); } // mise à jour de « en ligne »
  }
  onEvent(ev) { if (document.activeElement && document.activeElement.tagName === 'INPUT') return; this.menu.handle(ev); }
  exit() { this.off && this.off(); this.el.remove(); }
}
