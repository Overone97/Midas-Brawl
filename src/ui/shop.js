// Boutique : la cabine d'essayage. Un aventurier au centre, ses couleurs et les
// chapeaux à gauche ; tout s'essaie avant d'acheter. Pièces d'or (gagnées en
// jouant) ou couronnes (gagnées en remportant des combats). Les tenues en
// gemmes sont visibles mais leur achat n'est pas ouvert.
import * as THREE from 'three';
import { h, crownIcon, cupIcon } from './dom.js';
import { hints } from './screens.js';
import { skinsFor, splitOutfit, joinOutfit, hatKey, wallet } from '../meta/shop.js';
import { HATS } from '../characters/hats.js';
import { lookOf, PAT_TONE } from '../characters/looks.js';
import { ROSTER } from '../characters/roster.js';
import { CharacterModel, renderHats } from '../characters/model.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { radialMaterial, stoneMaterial } from '../engine/materials.js';
import { store } from '../engine/util.js';
import { sfx, music, cry } from '../audio/audio.js';

const COLS = 4;
let hatPics = null;
const zoneColor = (z) => (z ? z.c || z : null);
// Pastille d'une couleur : ses teintes en parts, comme un petit nuancier.
function swatch(id, char) {
  const L = lookOf(id);
  if (L && L.fx) return h('span', { class: 'sw fx-' + L.fx });
  if (!L) return h('span', { class: 'sw base', style: { '--a': ROSTER.find((r) => r.id === char).color } });
  const pc = L.pat && !L.pc ? PAT_TONE[L.pat] : L.pc;
  const c = ['A', 'B', 'C', 'D'].map((k) => (L[k] && L[k].p && !L.pc ? pc : zoneColor(L[k]))).filter(Boolean);
  while (c.length < 4) c.push(c[c.length % 2]);
  return h('span', { class: 'sw' + (L.rim || L.pg ? ' glow' : ''), style: { '--a': c[0], '--b': c[1], '--c': c[2], '--d': c[3] } }, L.pc ? h('i', { style: { background: L.pc } }) : null);
}

export class ShopScreen {
  enter(app) {
    this.app = app;
    app.lobby = null;
    const { stage } = app;
    stage.clearWorld();
    music.play('menu');
    this.t = 0;
    this.char = Math.max(0, ROSTER.findIndex((r) => r.id === (store.get('lastChar', null) || {}).charId));
    this.tab = 0; // 0 couleurs, 1 chapeaux
    this.row = 0; // 0 perso, 1 onglets, 2+ grille
    this.sel = 0;
    this.buildScene();
    if (!hatPics) hatPics = renderHats(HATS.map((x) => x.id));

    this.purse = h('div', { class: 'shop-purse' });
    this.who = h('div', { class: 'sh-who' });
    this.tabs = h('div', { class: 'sh-tabs' }, ['Couleurs', 'Chapeaux'].map((n, i) => h('button', { type: 'button', onClick: () => { this.row = 1; this.setTab(i); } }, n)));
    this.grid = h('div', { class: 'sh-grid' });
    this.info = h('div', { class: 'sh-info' });
    this.el = h('div', { class: 'screen shop2' },
      h('div', { class: 'panel sh-panel' }, h('h2', {}, 'Boutique'), this.purse, this.who, this.tabs, this.grid, this.info),
      h('button', { class: 'sh-back', type: 'button', onClick: () => this.leave() }, '◀ Menu'),
      hints([['◀ ▶ ▲ ▼', 'Choisir'], ['Valider', 'Acheter ou porter'], ['Retour', 'Menu']]));
    app.ui.appendChild(this.el);
    this.pickChar(0);
    this.row = 2;
    this.render();
  }

  buildScene() {
    const { stage } = this.app;
    this.bd = buildBackdrop(stage, 'menu', { islands: [[-14, -3, -12], [15, -4, -10]], clouds: 6 });
    const g = (this.g = new THREE.Group());
    stage.root.add(g);
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.22 });
    const stone = new THREE.MeshStandardMaterial({ color: 0xf6e8d6, roughness: 0.5 });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(16, 15, 0.8, 64), [stoneMaterial('#c9a88a', 16, 0.5), radialMaterial({ a: '#f6e8d6', b: '#ecd8c0', line: '#e0a83a', rings: 7 }), stone]);
    floor.position.y = -1.1; floor.receiveShadow = true;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.7, 48), stone); base.position.y = -0.35;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 0.08, 48), gold);
    for (const m of [base, top]) { m.castShadow = true; m.receiveShadow = true; }
    this.stand = new THREE.Group();
    g.add(floor, base, top, this.stand);
    this.aim(true);
  }

  // L'aventurier se tient au milieu de la place laissée par le panneau.
  aim(instant = false) {
    const { stage } = this.app, a = stage.camera.aspect, tall = a < 1;
    const fit = stage.aspectFit || 1, d = tall ? 12.5 / fit : 7.6; // la caméra recule de « fit » sur un écran étroit
    const half = Math.tan((stage.camera.fov * Math.PI) / 360) * d * fit;
    const pw = this.el ? this.el.firstChild.getBoundingClientRect() : null;
    const off = tall || !pw ? 0 : (pw.right / stage.w) * half * a;
    const up = tall ? -half * 0.5 : 0;
    stage.setView(new THREE.Vector3(-off, (tall ? 1.45 : 1.9) + up, d), new THREE.Vector3(-off, 1.3 + up, 0), instant, 6);
  }

  get id() { return ROSTER[this.char].id; }
  get worn() { return splitOutfit(wallet.outfit(this.id)); }
  items() {
    return this.tab
      ? [{ id: '', name: 'Sans chapeau', price: 0, key: 'base' }, ...HATS.map((x) => ({ ...x, key: hatKey(x.id) })).sort((a, b) => !!b.luxe - !!a.luxe)]
      // Ses couleurs à lui d'abord, puis les tenues communes.
      : skinsFor(this.id).map((s) => ({ ...s, key: s.id })).sort((a, b) => rank(a) - rank(b));
  }

  pickChar(d) {
    this.char = (this.char + d + ROSTER.length) % ROSTER.length;
    this.list = this.items();
    this.sel = Math.max(0, this.list.findIndex((x) => x.id === (this.tab ? this.worn.hat : this.worn.skin)));
    this.dress(true);
  }

  setTab(i) {
    if (this.tab !== i) sfx.move();
    this.tab = i;
    this.pickChar(0);
    this.render();
  }

  // Essayage : l'objet choisi, avec le reste de la tenue portée.
  tryOn() {
    const w = this.worn, it = this.list[this.sel];
    return this.tab ? joinOutfit(w.skin, it.id) : joinOutfit(it.id, w.hat);
  }

  dress(fresh = false) {
    if (fresh && this.modelId !== this.id) {
      if (this.model) { this.stand.remove(this.model.root); this.model.dispose(); }
      this.model = new CharacterModel(ROSTER[this.char], this.tryOn());
      this.modelId = this.id;
      this.model.root.position.y = 0.04;
      this.model.root.scale.setScalar(1.35);
      this.model.squashV = 6;
      this.stand.add(this.model.root);
    } else if (this.model.outfit !== this.tryOn()) { this.model.setSkin(this.tryOn()); this.model.squashV = 4; }
  }

  focus(i) { this.row = 2; if (i === this.sel) return; this.sel = i; this.dress(); this.render(); }

  priceTag(it, tile = false) {
    if (wallet.owns(it.key)) return h('span', { class: 'sh-price own' }, 'À toi');
    if (it.eur && tile) return h('span', { class: 'sh-price duo' }, h('span', {}, cupIcon(), Math.min(it.price, wallet.coupes) + '/' + it.price), h('i', {}, 'ou ' + it.eur));
    if (it.cur === 'coupes') return null;
    if (it.exclusive) return h('span', { class: 'sh-price ex' }, 'À gagner');
    if (it.premium) return h('span', { class: 'sh-price gem' }, 'Bientôt');
    return it.cur === 'cr' ? h('span', { class: 'sh-price cr' }, crownIcon(), it.price) : h('span', { class: 'sh-price or' }, '● ' + it.price);
  }

  render() {
    const c = ROSTER[this.char], w = this.worn, on = this.tab ? w.hat : w.skin, it = this.list[this.sel];
    this.purse.replaceChildren(h('span', { class: 'or' }, '● ' + wallet.or), h('span', { class: 'cr' }, crownIcon(), ' ' + wallet.cr));
    this.who.className = 'sh-who' + (this.row === 0 ? ' focus' : '');
    this.who.replaceChildren(h('button', { type: 'button', 'aria-label': 'Perso précédent', onClick: () => this.turn(-1) }, '◀'),
      h('img', { src: this.app.portraits[c.id] || '', alt: '' }), h('b', {}, c.name), h('button', { type: 'button', 'aria-label': 'Perso suivant', onClick: () => this.turn(1) }, '▶'));
    [...this.tabs.children].forEach((b, i) => { b.className = (i === this.tab ? 'on' : '') + (this.row === 1 && i === this.tab ? ' focus' : ''); });
    const scroll = this.grid.scrollTop;
    this.grid.replaceChildren(...this.list.map((x, i) => {
      const el = h('button', { type: 'button', class: 'sh-tile' + (i === this.sel ? ' sel' : '') + (i === this.sel && this.row === 2 ? ' focus' : '') + (x.id === on ? ' worn' : '') + (x.cur === 'cr' || x.luxe ? ' lux' : '') + (x.luxe ? ' vip' : '') },
        this.tab ? (x.id ? h('img', { src: hatPics[x.id] || '', alt: '' }) : h('span', { class: 'sw none' })) : swatch(x.id, this.id),
        h('small', {}, x.name), x.id === on ? h('span', { class: 'sh-price on' }, 'Porté') : this.priceTag(x, true), x.luxe ? h('em', { class: 'sh-star' }, '★ Légendaire') : null);
      // Souris : survoler essaie, cliquer achète. Doigt : un premier appui essaie.
      el.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && this.sel !== i) { sfx.move(); this.focus(i); } });
      el.addEventListener('click', () => { if (this.sel === i) this.act(); else { sfx.move(); this.focus(i); } });
      return el;
    }));
    this.grid.scrollTop = scroll;
    const t = this.grid.children[this.sel];
    if (t && this.row === 2) { const a = t.offsetTop - 8, b = t.offsetTop + t.offsetHeight + 8; if (a < this.grid.scrollTop) this.grid.scrollTop = a; else if (b > this.grid.scrollTop + this.grid.clientHeight) this.grid.scrollTop = b - this.grid.clientHeight; }
    const own = wallet.owns(it.key), worn = it.id === on, poor = !own && !it.exclusive && !it.premium && wallet[it.cur] < it.price;
    const label = worn ? 'Tenue portée ✓' : own ? 'Porter' : it.exclusive ? 'À gagner' : it.premium ? 'Bientôt disponible' : it.cur === 'coupes' ? (poor ? 'Verrouillé' : 'Débloquer') : 'Acheter';
    const say = this.msg || (it.exclusive && !own ? it.exclusive : it.premium && !own ? 'Tenue en gemmes : l\'achat n\'est pas encore ouvert.' : poor ? (it.cur === 'cr' ? 'Il te manque ' + (it.price - wallet.cr) + ' couronne' + (it.price - wallet.cr > 1 ? 's' : '') + ' : gagne des combats !' : 'Il te manque ' + (it.price - wallet.or) + ' pièces d\'or.') : it.char ? 'Rien que pour ' + c.name + '.' : this.tab ? 'Pour tous tes aventuriers.' : it.id === 'base' ? 'Ses couleurs de naissance.' : 'Pour tous tes aventuriers.');
    // Légendaire : le prix en euros est écrit, mais rien ne peut encore être payé.
    const euro = it.eur && !own ? h('small', { class: 'sh-eur' }, 'ou ' + it.eur, h('i', {}, 'bientôt')) : null;
    const won = Math.min(it.price, wallet.coupes);
    this.info.replaceChildren(h('div', {}, h('b', {}, it.name), it.luxe ? h('p', { class: 'sh-luxe' }, it.luxe) : null, it.luxe && !own ? h('div', { class: 'sh-goal' }, h('i', { style: { width: (won / it.price) * 100 + '%' } }), h('span', {}, cupIcon(), won + ' / ' + it.price + ' Coupes de Midas gagnées')) : null,
      it.luxe && !this.msg ? null : h('p', { class: 'shop-status' }, say)), euro || '',
      h('button', { type: 'button', class: 'sh-act' + (worn || poor || (!own && (it.exclusive || it.premium)) ? ' off' : ''), onClick: () => this.act() }, label, !own && !it.exclusive && !it.premium ? this.priceTag(it) : null));
  }

  turn(d) { this.row = 0; this.msg = null; sfx.move(); this.pickChar(d); this.render(); }

  act() {
    const it = this.list[this.sel], own = wallet.owns(it.key);
    const r = own ? 'owned' : wallet.buy(it, it.key);
    if (r === 'ok' || r === 'owned') {
      if (r === 'owned' && it.id === (this.tab ? this.worn.hat : this.worn.skin)) { sfx.locked(); return; }
      wallet.wear(this.id, this.tryOn());
      this.cheer = 1.8; this.vt = 0;
      if (r === 'ok') {
        sfx.fanfare(); cry(ROSTER[this.char].cry);
        this.app.fx.coinBurst(0, 2.4, 0.4, 26, 7, 0);
        this.app.fx.sparkBurst(0, 1.6, 0.4, 40, [1, 0.85, 0.4], 6, 0.8, 0.5);
        this.msg = 'C\'est à toi ! ' + ROSTER[this.char].name + ' le porte déjà.';
      } else { sfx.confirm(); this.msg = null; }
    } else { sfx.locked(); this.msg = null; }
    this.render();
    this.msg = null;
  }

  leave() { sfx.back(); this.app.go(this.app.screens.mainMenu()); }

  onEvent(ev) {
    const { type } = ev, dx = type === 'left' ? -1 : type === 'right' ? 1 : 0;
    if (type === 'back' || type === 'pause') { this.leave(); return; }
    if (type === 'confirm') { if (this.row === 2) this.act(); else { this.row++; sfx.move(); this.render(); } return; }
    if (this.row === 0) { if (dx) { this.turn(dx); return; } if (type === 'down') this.row = 1; else return; }
    else if (this.row === 1) { if (dx) { this.setTab(this.tab ^ 1); return; } this.row = type === 'up' ? 0 : 2; }
    else {
      const n = this.list.length;
      let i = this.sel;
      if (dx) i = Math.min(n - 1, Math.max(0, i + dx));
      else if (type === 'down') i = i + COLS < n ? i + COLS : Math.floor(i / COLS) < Math.floor((n - 1) / COLS) ? n - 1 : i;
      else if (type === 'up') { if (i < COLS) { this.row = 1; sfx.move(); this.render(); return; } i -= COLS; }
      if (i === this.sel) return;
      this.sel = i; this.dress();
    }
    sfx.move();
    this.render();
  }

  update(dt) {
    this.t += dt;
    this.bd.update(this.t);
    this.aim();
    const m = this.model;
    if (!m) return;
    if (this.cheer > 0) { this.cheer -= dt; this.vt += dt; }
    m.root.rotation.y = this.cheer > 0 ? 0 : Math.sin(this.t * 0.7) * 0.75;
    m.update(dt, { victory: this.cheer > 0 ? this.vt : null });
  }

  exit() { this.el.remove(); if (this.model) this.model.dispose(); }
}

function rank(s) { return s.id === 'base' ? 0 : s.luxe ? 0.5 : s.char ? 1 : s.premium ? 4 : s.exclusive ? 3 : 2; }
