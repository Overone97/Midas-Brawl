// Boutique : tenues payées en pièces d'or (gagnées en jouant) et tenues
// premium en gemmes. L'achat de gemmes n'est pas encore ouvert.
import { h } from './dom.js';
import { isTouch } from '../engine/device.js';
import { MenuList } from './menu.js';
import { buildLobby } from './lobby3d.js';
import { hints } from './screens.js';
import { SKINS, wallet } from '../meta/shop.js';
import { sfx, music } from '../audio/audio.js';

export class ShopScreen {
  enter(app) {
    this.app = app;
    if (!app.lobby) app.lobby = buildLobby(app);
    music.play('menu');
    const items = SKINS.filter((s) => s.id !== 'base').map((sk) => ({
      label: sk.name, skin: sk,
      sub: sk.exclusive ? 'Exclusive · ' + sk.exclusive : sk.premium ? 'Tenue premium, en gemmes' : 'À porter sur tous les aventuriers',
      onSelect: () => this.buy(sk),
    }));
    items.push({ label: 'Obtenir des gemmes', sub: 'Le paiement n\'est pas encore ouvert', disabled: true, badge: 'Bientôt' });
    items.push({ label: 'Retour', onSelect: () => app.go(app.screens.mainMenu()) });
    this.menu = new MenuList(items, { onBack: () => app.go(app.screens.mainMenu()), className: 'shop-menu', tapToPreview: true });
    this.purse = h('div', { class: 'shop-purse' });
    this.status = h('p', { class: 'ol-status shop-status' }, 'Gagne des pièces d\'or en jouant, puis choisis ta tenue à la sélection des persos' + (isTouch ? '. Touche une tenue pour la voir, touche encore pour l\'acheter.' : ' (▲ ▼).'));
    this.el = h('div', { class: 'screen main-menu shop' },
      h('div', { class: 'mm-left' }, h('div', { class: 'panel shop-panel' }, h('h2', {}, 'Boutique'), this.purse, this.status, this.menu.el)),
      hints([['▲ ▼', 'Voir'], ['Valider', 'Acheter'], ['Retour', 'Menu']]));
    app.ui.appendChild(this.el);
    this.shown = -1;
    this.refresh();
  }

  refresh() {
    this.purse.innerHTML = '';
    this.purse.append(h('span', { class: 'or' }, '● ' + wallet.or + ' pièces d\'or'), h('span', { class: 'gem' }, '◆ ' + wallet.gemmes + ' gemmes'));
    for (const it of this.menu.items) {
      if (!it.skin) continue;
      const sk = it.skin;
      it.badge = wallet.owns(sk.id) ? 'Possédée ✓' : sk.exclusive ? 'Exclusive' : sk.premium ? '◆ ' + sk.price : '● ' + sk.price;
    }
    this.menu.render();
  }

  say(text, err = false) { this.status.textContent = text; this.status.className = 'ol-status shop-status' + (err ? ' err' : ''); }

  buy(sk) {
    const r = wallet.buy(sk);
    if (r === 'ok') {
      sfx.fanfare();
      this.app.fx.coinBurst(0, 3, 0, 24, 7, 0);
      this.say(sk.name + ' est à toi ! Choisis-la à la sélection des persos.');
    } else if (r === 'owned') this.say('Tu as déjà cette tenue.');
    else if (r === 'exclusive') { sfx.locked(); this.say('Tenue exclusive : ' + sk.exclusive.toLowerCase() + '.', true); }
    else if (r === 'premium') { sfx.locked(); this.say('Les tenues premium s\'achètent en gemmes. L\'achat de gemmes n\'est pas encore ouvert.', true); }
    else { sfx.locked(); this.say('Il te manque ' + (sk.price - wallet.or) + ' pièces d\'or. Gagne des manches pour en récolter !', true); }
    this.refresh();
  }

  update(dt) {
    this.app.lobby.update(dt);
    // Aperçu : tous les aventuriers portent la tenue survolée.
    const it = this.menu.current;
    const id = it && it.skin ? it.skin.id : 'base';
    if (id !== this.shown) {
      this.shown = id;
      for (const m of this.app.lobby.models) { m.setSkin(id); m.vt = 6.5; }
    }
  }

  onEvent(ev) { this.menu.handle(ev); }
  exit() {
    this.el.remove();
    if (this.app.lobby) for (const m of this.app.lobby.models) m.setSkin('base');
  }
}
