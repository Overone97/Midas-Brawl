// Profil : niveau de compte, statistiques et sauvegarde en ligne (invité ou Google).
import { h } from './dom.js';
import { MenuList } from './menu.js';
import { buildLobby } from './lobby3d.js';
import { hints } from './screens.js';
import { account, levelOf, levelReward } from '../meta/account.js';
import { profile } from '../meta/profile.js';
import { nameTag } from './nametag.js';
import { cloud } from '../net/cloud.js';
import { BADGES, badges } from '../meta/badges.js';
import { daily } from '../meta/daily.js';
import { cupWins } from '../modes/cups.js';
import { music, sfx } from '../audio/audio.js';

// Pastille de niveau (menu principal, profil).
export function levelChip() {
  const L = levelOf(account.xp);
  return h('div', { class: 'lv-chip' }, h('b', {}, 'Niv. ' + L.level), h('span', { class: 'lv-bar' }, h('i', { style: { width: Math.round(L.k * 100) + '%' } })));
}

const maskEmail = (e) => e.replace(/^(.)[^@]*(@.*)$/, '$1•••$2');

export class ProfileScreen {
  enter(app) {
    this.app = app;
    if (!app.lobby) app.lobby = buildLobby(app);
    music.play('menu');
    this.tag = nameTag({ onClose: () => this.render() });
    this.info = h('div', { class: 'pf-info' });
    this.status = h('p', { class: 'ol-status' });
    this.menuWrap = h('div');
    this.el = h('div', { class: 'screen main-menu contacts profile' },
      h('div', { class: 'mm-left' }, h('div', { class: 'panel ct-panel' }, h('h2', {}, 'Profil'), this.info, this.status, this.menuWrap,
        h('p', { class: 'pf-legal' }, 'Sauvegarde en ligne : ton pseudo, ton niveau, tes pièces, tes tenues, ton classement et tes codes amis. Rien d\'autre. ',
          h('a', { href: 'confidentialite.html', target: '_blank', rel: 'noopener' }, 'Confidentialité')))),
      hints([['▲ ▼', 'Choisir'], ['Valider', 'OK'], ['Retour', 'Menu']]));
    app.ui.appendChild(this.el);
    this.off = cloud.onChange(() => this.render());
    this.render();
  }

  render() {
    if (this.tag.editing) return; // ne pas couper la saisie
    this.tag.show();
    const a = account.get(), L = levelOf(a.xp);
    this.info.innerHTML = '';
    this.info.append(
      h('div', { class: 'pf-head' }, h('b', { class: 'pf-lvl' }, L.level), h('div', {},
        h('div', { class: 'pf-name' }, this.tag.el),
        h('div', { class: 'pf-xp' }, h('span', { class: 'lv-bar big' }, h('i', { style: { width: Math.round(L.k * 100) + '%' } })), L.into + ' / ' + L.need + ' XP'),
        h('small', {}, 'Niveau ' + (L.level + 1) + ' : +' + levelReward(L.level + 1) + ' pièces d\'or'))),
      h('div', { class: 'pf-stats' },
        [['Combats', a.matches], ['Victoires', a.wins], ['Manches', a.rounds], ['Coupes', cupWins.total()], ['Série du coffre', daily.get().streak]].map(([k, v]) => h('span', {}, h('b', {}, v || 0), k))),
      h('div', { class: 'pf-badges' }, h('b', { class: 'pf-badge on' }, 'Badges ' + badges.owned().length + ' / ' + BADGES.length),
        BADGES.map((b) => h('span', { class: 'pf-badge' + (badges.has(b.id) ? ' on' : ''), title: b.desc + ' · +' + b.coins + ' pièces' }, b.name))));
    const items = [];
    const st = cloud.state;
    if (st === 'unavailable') {
      this.say('La sauvegarde en ligne fonctionne sur la version hébergée du jeu (lien public). Ici, ta progression reste sur cet appareil.');
    } else if (!cloud.enabled || st === 'off') {
      this.say('Ta progression est gardée sur cet appareil. Active la sauvegarde en ligne pour ne jamais la perdre' + (cloud.google ? ', puis relie-la à Google pour jouer sur tous tes appareils.' : '.'));
      items.push({ label: 'Activer la sauvegarde en ligne', sub: 'Crée un compte invité, sans adresse ni mot de passe', big: true, onSelect: () => { sfx.confirm(); cloud.enable(); } });
    } else if (st === 'connecting') {
      this.say('Connexion…');
    } else if (st === 'error') {
      this.say('Connexion impossible pour le moment. Ta progression reste sur cet appareil.', true);
      items.push({ label: 'Réessayer', onSelect: () => cloud.connect() });
      items.push({ label: 'Désactiver la sauvegarde en ligne', onSelect: () => cloud.disable() });
    } else if (cloud.isGuest()) {
      this.say('Sauvegarde en ligne active (compte invité). ' + (cloud.google ? 'Relie-la à Google pour la retrouver sur un autre appareil.' : 'La connexion Google arrive bientôt.'));
      if (cloud.google) {
        items.push({ label: 'Sauvegarder avec Google', sub: 'Ta progression suit ton compte Google', big: true, onSelect: () => cloud.linkGoogle() });
        items.push({ label: 'J\'ai déjà un compte Google Midas', sub: 'Reprendre la progression de ce compte', onSelect: () => cloud.signInGoogle() });
      }
      items.push({ label: 'Désactiver la sauvegarde en ligne', sub: 'Ta progression reste sur cet appareil', onSelect: () => cloud.disable() });
    } else {
      const e = cloud.email();
      this.say('Connecté avec Google' + (e ? ' (' + maskEmail(e) + ')' : '') + '. Ta progression est sauvegardée automatiquement.');
      items.push({ label: 'Se déconnecter', sub: 'Ta progression reste aussi sur cet appareil', onSelect: () => cloud.disable() });
    }
    if (st !== 'unavailable' && st !== 'connecting') items.push({ label: 'Supprimer mes données en ligne', sub: 'Sauvegarde et classement en ligne effacés ; le jeu reste sur cet appareil', onSelect: () => this.forget() });
    items.push({ label: 'Retour', onSelect: () => this.app.go(this.app.screens.mainMenu()) });
    this.menu = new MenuList(items, { onBack: () => this.app.go(this.app.screens.mainMenu()) });
    this.menuWrap.innerHTML = '';
    this.menuWrap.appendChild(this.menu.el);
  }

  async forget() {
    if (!this.confirmForget) { this.confirmForget = true; sfx.locked(); this.say('Valide encore une fois pour tout effacer en ligne.', true); return; }
    this.confirmForget = false;
    const ok = await cloud.forget().catch(() => false);
    this.render();
    this.say(ok ? 'Tes données en ligne sont effacées. Ta progression reste sur cet appareil.' : 'Effacement impossible pour le moment, réessaie plus tard.', !ok);
  }

  say(t, err = false) { this.status.textContent = t; this.status.className = 'ol-status' + (err ? ' err' : ''); }
  update(dt) { this.app.lobby.update(dt); }
  onEvent(ev) { if (!this.tag.editing) this.menu.handle(ev); }
  exit() { this.el.remove(); if (this.off) this.off(); }
}
