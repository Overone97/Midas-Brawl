// Écran de sélection : chaque joueur rejoint en appuyant sur sa touche
// d'action, puis choisit son aventurier. Les places vides seront des bots.
import { radialMaterial, stoneMaterial } from '../engine/materials.js';
import { phones, qrSvg } from '../net/phones.js';
import * as THREE from 'three';
import { h } from './dom.js';
import { store } from '../engine/util.js';
import { ROSTER, SLOT_COLORS } from '../characters/roster.js';
import { CharacterModel } from '../characters/model.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { input } from '../input/input.js';
import { sfx, cry, music } from '../audio/audio.js';
import { hints } from './screens.js';
import { isTouch } from '../engine/device.js';
import { wallet, skinById, cycleOutfit, fitOutfit, hatName, skinsFor } from '../meta/shop.js';

const PX = [-4.5, -1.5, 1.5, 4.5];

// Rappel des touches de ce joueur, pour savoir qui joue avec quoi.
export function keysLine(dev, cls = 'sc-keys') {
  return h('div', { class: cls, title: 'Bouger · Action · Saut' },
    h('kbd', {}, input.label(dev, 'move')), h('kbd', {}, input.label(dev, 'action')), h('kbd', {}, input.label(dev, 'jump')));
}

export class SelectScreen {
  backType = 'pause';
  constructor(opts = {}) { this.opts = opts; }

  enter(app) {
    this.app = app;
    app.lobby = null;
    const { stage } = app;
    stage.clearWorld();
    music.play('menu');
    this.bd = buildBackdrop(stage, 'menu', { islands: [[-14, -3, -12], [15, -4, -10]], clouds: 6 });
    this.g = new THREE.Group();
    stage.root.add(this.g);
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.22 });
    const stone = new THREE.MeshStandardMaterial({ color: 0xf6e8d6, roughness: 0.5 });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(16, 15, 0.8, 64), [stoneMaterial('#c9a88a', 16, 0.5), radialMaterial({ a: '#f6e8d6', b: '#ecd8c0', line: '#e0a83a', rings: 7 }), stone]);
    floor.position.y = -1.1;
    floor.receiveShadow = true;
    this.g.add(floor);
    this.pedestals = PX.map((x, i) => {
      const p = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 0.7, 32), stone);
      base.position.y = -0.35;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.08, 0.08, 32), gold);
      top.position.y = 0.0;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.05, 8, 40), new THREE.MeshBasicMaterial({ color: SLOT_COLORS[i] }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.05;
      p.add(base, top, ring);
      p.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      p.position.set(x, 0, 0);
      this.g.add(p);
      return p;
    });
    stage.setView(new THREE.Vector3(0, 2.6, 15.5), new THREE.Vector3(0, 1.5, 0), true);

    const prev = app.session.players || [];
    this.slots = [0, 1, 2, 3].map((i) => {
      const p = prev[i];
      return { dev: p && p.dev && input.devices().includes(p.dev) ? p.dev : null, char: p ? ROSTER.findIndex((c) => c.id === p.charId) : i * 2, skin: p && p.dev && p.skin ? fitOutfit(p.skin, wallet.owned(), p.charId) : null, ready: false, model: null, shownChar: -1, shownSkin: null, vt: 0 };
    });
    // Au doigt : pas de touche pour rejoindre, le joueur est déjà là.
    if (isTouch && !this.humans().length) {
      const last = store.get('lastChar', null);
      const k = last ? ROSTER.findIndex((c) => c.id === last.charId) : -1;
      this.slots[0].dev = 'touch';
      this.slots[0].skin = null;
      if (k >= 0) this.slots[0].char = k;
    }
    this.slots.forEach((s) => { if (s.char < 0) s.char = 0; if (!s.skin) s.skin = wallet.outfit(ROSTER[s.char].id); });

    this.el = h('div', { class: 'screen select' });
    this.el.appendChild(h('h2', { class: 'sel-title' }, isTouch ? 'Choisis ton aventurier' : 'Choisissez vos aventuriers'));
    this.strip = h('div', { class: 'roster-strip' }, ROSTER.map((c, i) => h('div', { class: 'rs-item', style: { '--c': c.color }, onclick: () => this.tapChar(i) },
      h('img', { src: app.portraits[c.id] || '', alt: c.name }),
      h('div', { class: 'rs-marks' }))));
    this.el.appendChild(this.strip);
    this.cards = this.slots.map((s, i) => {
      const card = h('div', { class: 'slot-card', style: { '--pc': SLOT_COLORS[i] } });
      this.el.appendChild(card);
      return card;
    });
    this.banner = h('div', { class: 'sel-banner' });
    this.el.appendChild(this.banner);
    this.el.appendChild(hints([['Espace / Entrée / A', 'Rejoindre et valider'], ['◀ ▶', 'Perso'], ['▲', 'Couleur'], ['▼', 'Chapeau'], ['Maj / B', 'Annuler']]));
    app.ui.appendChild(this.el);
    this.renderCards();
    // Pas assez de manettes ? Les téléphones des amis font l'affaire.
    if (!isTouch) phones.open().then((code) => {
      if (!code || !this.el.isConnected) return;
      this.phoneCard = h('div', { class: 'phone-card' });
      this.el.appendChild(this.phoneCard);
      const draw = () => {
        this.phoneCard.innerHTML = '';
        const qr = h('div', { class: 'qr' });
        qr.innerHTML = qrSvg(phones.url());
        const n = phones.count();
        this.phoneCard.append(qr, h('div', {}, h('b', {}, 'Ton téléphone = manette'), h('span', {}, 'Scanne avec l\'appareil photo, puis A.'), n ? h('span', {}, h('em', {}, n + ' téléphone' + (n > 1 ? 's' : '') + ' connecté' + (n > 1 ? 's' : ''))) : null));
      };
      draw();
      this.offPhones = phones.onChange(draw);
    });
  }

  humans() { return this.slots.filter((s) => s.dev); }

  // Toucher un portrait choisit ce perso.
  tapChar(i) {
    const s = this.slots.find((x) => x.dev === 'touch');
    if (!s || s.ready || s.char === i) return;
    if (this.takenBy(i, s)) { sfx.locked(); return; }
    s.char = i;
    s.skin = wallet.outfit(ROSTER[i].id);
    sfx.move();
    this.renderCards();
  }

  takenBy(charIdx, except) {
    return this.slots.some((s) => s !== except && s.dev && s.ready && s.char === charIdx);
  }

  onEvent(ev) {
    // Échap / Start : retour direct au menu principal.
    if (ev.type === 'pause') { sfx.back(); this.app.go(this.app.screens.mainMenu()); return; }
    const slot = this.slots.find((s) => s.dev === ev.dev);
    if (!slot) {
      if (ev.type === 'confirm') {
        const free = this.slots.find((s) => !s.dev);
        if (!free) return;
        free.dev = ev.dev;
        free.ready = false;
        while (this.takenBy(free.char, free)) free.char = (free.char + 1) % ROSTER.length;
        free.skin = wallet.outfit(ROSTER[free.char].id);
        sfx.join();
        this.renderCards();
      } else if (ev.type === 'back' && !this.humans().length) {
        this.app.go(this.app.screens.mainMenu());
      }
      return;
    }
    if (ev.type === 'up' || ev.type === 'down') {
      // Haut : couleur suivante ; bas : chapeau suivant (achetés à la Boutique).
      this.dress(slot, ev.type === 'down' ? 'hat' : 'skin');
    } else if (ev.type === 'left' || ev.type === 'right') {
      if (slot.ready) return;
      const d = ev.type === 'left' ? -1 : 1;
      let c = slot.char;
      for (let k = 0; k < ROSTER.length; k++) {
        c = (c + d + ROSTER.length) % ROSTER.length;
        if (!this.takenBy(c, slot)) break;
      }
      slot.char = c;
      slot.skin = wallet.outfit(ROSTER[c].id);
      sfx.move();
      this.renderCards();
    } else if (ev.type === 'confirm') {
      if (!slot.ready) {
        if (this.takenBy(slot.char, slot)) { sfx.locked(); return; }
        slot.ready = true;
        slot.vt = 0;
        sfx.confirm();
        cry(ROSTER[slot.char].cry);
        const x = PX[this.slots.indexOf(slot)];
        this.app.fx.sparkBurst(x, 1, 0, 40, [1, 0.85, 0.4], 6, 0.8, 0.5);
        this.app.fx.coinBurst(x, 1.4, 0, 10, 6, 0);
        // Les autres non prêts sur ce perso se décalent
        for (const o of this.slots) if (o !== slot && o.dev && !o.ready && o.char === slot.char) { o.char = (o.char + 1) % ROSTER.length; o.skin = wallet.outfit(ROSTER[o.char].id); }
        this.renderCards();
        // Au doigt, un seul appui suffit : on enchaîne après la pose du perso.
        if (ev.dev === 'touch') setTimeout(() => { if (this.el.isConnected && this.allReady()) this.proceed(); }, 900);
      } else if (this.allReady()) {
        this.proceed();
      }
    } else if (ev.type === 'back') {
      if (slot.ready) slot.ready = false;
      else { slot.dev = null; }
      sfx.back();
      this.renderCards();
    }
  }

  // Couleur ou chapeau suivant (dir 1) ou précédent (dir -1).
  dress(slot, what, dir = 1) {
    if (slot.ready) return;
    const char = ROSTER[slot.char].id, next = cycleOutfit(slot.skin, wallet.owned(), char, what, dir);
    if (next === slot.skin) { sfx.locked(); return; }
    slot.skin = next;
    wallet.wear(char, next);
    sfx.move();
    this.renderCards();
  }

  allReady() {
    const hs = this.humans();
    return hs.length > 0 && hs.every((s) => s.ready);
  }

  proceed() {
    sfx.go();
    const used = new Set(this.slots.filter((s) => s.dev).map((s) => s.char));
    const free = ROSTER.map((_, i) => i).filter((i) => !used.has(i)).sort(() => Math.random() - 0.5);
    this.app.session.players = this.slots.map((s, i) => ({
      slot: i,
      dev: s.dev,
      charId: ROSTER[s.dev ? s.char : free.pop()].id,
      skin: s.dev ? s.skin : 'base',
    }));
    const me = this.app.session.players.find((p) => p.dev);
    if (me) store.set('lastChar', { charId: me.charId, skin: me.skin });
    if (this.opts.then) this.opts.then();
    else this.app.go(this.app.screens.versusSetup());
  }

  touchCard(card, s) {
    const c = ROSTER[s.char], go = (type) => (e) => { e.stopPropagation(); this.onEvent({ type, dev: 'touch' }); };
    const wear = (what, dir) => (e) => { e.stopPropagation(); this.dress(s, what, dir); };
    const arrows = (cls, text, a, b) => h('div', { class: cls }, h('button', { class: 'tb-arr', type: 'button', onclick: a }, '◀\uFE0E'), h('span', {}, text), h('button', { class: 'tb-arr', type: 'button', onclick: b }, '▶\uFE0E'));
    card.append(arrows('sc-name', c.name, go('left'), go('right')),
      h('div', { class: 'sc-title' }, c.title),
      this.statsOf(c),
      skinsFor(c.id).filter((x) => wallet.owns(x.id)).length > 1 ? arrows('sc-skin', skinById(s.skin).name, wear('skin', -1), wear('skin', 1)) : '',
      arrows('sc-skin', hatName(s.skin), wear('hat', -1), wear('hat', 1)),
      h('button', { class: 'tb-go', type: 'button', onclick: go('confirm') }, s.ready ? 'PRÊT !' : 'Choisir'));
  }

  statsOf(c) {
    return h('div', { class: 'sc-stats' },
      h('label', {}, 'Vitesse'), h('div', { class: 'bar' }, h('i', { style: { width: Math.round((c.speed - 0.75) / 0.45 * 100) + '%' } })),
      h('label', {}, 'Poids'), h('div', { class: 'bar' }, h('i', { style: { width: Math.round((c.weight - 0.7) / 0.7 * 100) + '%' } })));
  }

  renderCards() {
    this.el.classList.toggle('solo', isTouch && this.humans().length < 2);
    const az = (dev) => input.label(dev, 'action');
    this.slots.forEach((s, i) => {
      const card = this.cards[i];
      card.innerHTML = '';
      card.classList.toggle('joined', !!s.dev);
      card.classList.toggle('ready', s.ready);
      card.appendChild(h('div', { class: 'sc-head' }, h('b', {}, 'J' + (i + 1)), h('span', {}, s.dev ? input.deviceName(s.dev) : 'CPU')));
      if (s.dev === 'touch') this.touchCard(card, s);
      else if (s.dev) {
        const c = ROSTER[s.char];
        card.appendChild(h('div', { class: 'sc-name' }, h('i', { class: 'arr' }, '◀'), h('span', {}, c.name), h('i', { class: 'arr' }, '▶')));
        card.appendChild(h('div', { class: 'sc-title' }, c.title));
        card.appendChild(this.statsOf(c));
        card.appendChild(h('div', { class: 'sc-skin' }, !s.ready ? h('i', { class: 'arr' }, '▲') : null, skinById(s.skin).name));
        card.appendChild(h('div', { class: 'sc-skin' }, !s.ready ? h('i', { class: 'arr' }, '▼') : null, hatName(s.skin)));
        card.appendChild(keysLine(s.dev));
        card.appendChild(h('div', { class: 'sc-state' }, s.ready ? 'PRÊT !' : az(s.dev) + ' pour valider'));
      } else {
        card.appendChild(h('div', { class: 'sc-join' }, 'Pour rejoindre, appuie sur :',
          h('span', {}, h('kbd', {}, 'Espace'), 'clavier gauche (' + input.label('kb1', 'move') + ')'),
          h('span', {}, h('kbd', {}, 'Entrée'), 'clavier droit (flèches)'),
          h('span', {}, h('kbd', {}, 'A'), 'manette')));
      }
    });
    // Curseurs sur la bande de portraits
    [...this.strip.children].forEach((el, ci) => {
      const marks = el.querySelector('.rs-marks');
      marks.innerHTML = '';
      this.slots.forEach((s, i) => { if (s.dev && s.char === ci) marks.appendChild(h('span', { class: 'mark' + (s.ready ? ' locked' : ''), style: { background: SLOT_COLORS[i] } }, 'J' + (i + 1))); });
      el.classList.toggle('taken', this.slots.some((s) => s.dev && s.ready && s.char === ci));
    });
    const hs = this.humans();
    this.banner.className = 'sel-banner' + (this.allReady() ? ' show' : '');
    this.banner.textContent = this.allReady()
      ? 'Tout le monde est prêt ! Valide pour continuer' + (hs.length < 4 ? ' (' + (4 - hs.length) + ' bot' + (4 - hs.length > 1 ? 's' : '') + ')' : '')
      : '';
  }

  update(dt) {
    // Un seul joueur au doigt : la caméra se rapproche de son perso.
    const d = isTouch && this.humans().length < 2 ? 10.5 : 15.5;
    if (isTouch && d !== this.camD) { this.camD = d; this.app.stage.setView(new THREE.Vector3(0, d === 15.5 ? 2.6 : 1.9, d), new THREE.Vector3(0, d === 15.5 ? 1.5 : 1.0, 0), true); }
    this.bd.update((this.t = (this.t || 0) + dt));
    this.slots.forEach((s, i) => {
      const want = s.dev ? s.char : -1;
      if (s.shownChar !== want || (s.model && s.shownSkin !== s.skin)) {
        if (s.model) { this.pedestals[i].remove(s.model.root); s.model.dispose(); s.model = null; }
        if (want >= 0) {
          s.model = new CharacterModel(ROSTER[want], s.skin);
          s.model.root.position.y = 0.04;
          s.model.root.scale.setScalar(1.25);
          s.model.squashV = 6;
          this.pedestals[i].add(s.model.root);
        }
        s.shownChar = want;
        s.shownSkin = s.skin;
      }
      if (s.model) {
        s.vt += dt;
        s.model.root.rotation.y = s.ready ? 0 : Math.sin(this.t * 0.8 + i) * 0.5;
        s.model.update(dt, { victory: s.ready ? s.vt : null });
      }
      // Socles répartis sur la largeur visible, les cartes suivent leur projection.
      const cam = this.app.stage.camera;
      const halfW = Math.tan((cam.fov * Math.PI) / 360) * (this.camD || 15.5) * cam.aspect * (this.app.stage.aspectFit || 1);
      let px = (-0.75 + 0.5 * i) * halfW * 0.96;
      if (isTouch) {
        // Seuls les joueurs présents ont un socle.
        const here = this.slots.filter((x) => x.dev), k = here.indexOf(s);
        this.pedestals[i].visible = k >= 0;
        if (k >= 0) px = here.length > 1 ? ((2 * k + 1) / here.length - 1) * halfW * 0.9 : halfW * 0.09;
      }
      this.pedestals[i].position.x = px;
      PX[i] = px;
      const p = this.app.stage.project(new THREE.Vector3(px, -0.6, 0), {});
      this.cards[i].style.left = p.x + 'px';
    });
  }

  exit() { this.offPhones && this.offPhones();
    this.el.remove();
    for (const s of this.slots) if (s.model) s.model.dispose();
  }
}
