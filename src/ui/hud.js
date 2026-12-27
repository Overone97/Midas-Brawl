// Interface en jeu : chrono, cartes des joueurs, étiquettes au-dessus des
// têtes, annonces, carte de tutoriel et compte à rebours.
import * as THREE from 'three';
import { h } from './dom.js';
import { FAMILIES } from '../minigames/index.js';
import { input } from '../input/input.js';
import { TEAM_INFO } from '../characters/roster.js';
import { isTouch } from '../engine/device.js';
import { sfx } from '../audio/audio.js';

const CORNERS = ['tl', 'tr', 'bl', 'br'];

export class Hud {
  constructor(app, game, match) {
    this.app = app;
    this.game = game;
    this.match = match;
    this.el = h('div', { class: 'hud' + (game.fighters.length === 1 ? ' alone' : '') });
    this.timer = h('div', { class: 'hud-timer' });
    this.gname = h('div', { class: 'hud-game' }, game.meta.name + (game.variant ? ' · Corsée' : ''));
    this.round = h('div', { class: 'hud-round' }, match.sudden ? 'Finale' : 'Manche ' + match.roundNo + ' / ' + match.opts.rounds);
    this.el.appendChild(h('div', { class: 'hud-top' }, this.round, this.timer, this.gname));
    this.cards = game.fighters.map((f, i) => {
      const status = h('div', { class: 'pc-status' });
      const teamTag = match.teamMode.id !== 'ffa' ? h('em', { style: { background: TEAM_INFO[f.team].color } }, TEAM_INFO[f.team].name.replace('Équipe ', '')) : null;
      const card = h('div', { class: 'pcard ' + CORNERS[i], style: { '--pc': f.color } },
        h('img', { src: app.portraits[f.def.id] || '' }),
        h('div', { class: 'pc-body' }, h('div', { class: 'pc-line' }, h('b', {}, f.label), h('span', {}, f.def.name), teamTag), status,
          !f.isBot ? h('div', { class: 'pc-keys' }, keyHints(game, f).filter(([, v]) => v !== 'Bouger').map(([k, v]) => h('span', {}, h('kbd', {}, k), v))) : null),
        h('div', { class: 'pc-out' }, 'EN OR'), h('div', { class: 'pc-crown' }));
      this.el.appendChild(card);
      return { card, status, last: '' };
    });
    this.tags = game.fighters.map((f) => {
      // Au début de la manche, une bulle rappelle les touches au-dessus de chaque joueur.
      const coach = !f.isBot ? h('div', { class: 'coach' }, keyHints(game, f, true).map(([k, v]) => h('span', {}, h('kbd', {}, k), v))) : null;
      const t = h('div', { class: 'tag' + (f.isBot ? ' bot' : ''), style: { '--pc': f.color } }, f.label, !f.isBot ? h('small', {}, input.label(f.dev, 'move')) : null, coach);
      if (coach) t.coach = coach;
      this.el.appendChild(t);
      return t;
    });
    this.callout = h('div', { class: 'callout' });
    this.el.appendChild(this.callout);
    this.toasts = h('div', { class: 'toasts' });
    this.el.appendChild(this.toasts);
    app.ui.appendChild(this.el);
    this._v = new THREE.Vector3();
    this._p = {};
    this.lastSec = -1;
    if (isTouch) app.stage.setBand(26); // le bandeau du haut ne cache plus le fond de l'arène
  }

  toast(text, color = '#ffd23f') {
    const t = h('div', { class: 'toast', style: { '--tc': color } }, text);
    this.toasts.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  }

  update() {
    const g = this.game;
    const left = Math.max(0, g.duration - g.time);
    const sec = Math.ceil(left);
    if (sec !== this.lastSec) {
      this.lastSec = sec;
      this.timer.textContent = g.duration > 900 ? '' : Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
      this.timer.classList.toggle('hurry', sec <= 10 && g.state === 'play');
      if (sec <= 5 && sec > 0 && g.state === 'play' && g.duration < 900) sfx.tick();
    }
    g.fighters.forEach((f, i) => {
      const c = this.cards[i];
      c.card.classList.toggle('out', !f.alive);
      c.card.classList.toggle('crowned', g.crownHolder === f);
      const info = g.hudInfo(f);
      let key = '';
      if (info) key = info.kind + info.value + '/' + (info.max || 0);
      if (key !== c.last) {
        c.last = key;
        c.status.innerHTML = '';
        if (info && info.kind === 'hearts') for (let k = 0; k < info.max; k++) c.status.appendChild(h('i', { class: 'heart' + (k < info.value ? '' : ' empty') }));
        else if (info && info.kind === 'pips') for (let k = 0; k < info.max; k++) c.status.appendChild(h('i', { class: 'pip' + (k < info.value ? '' : ' empty') }));
        else if (info && info.kind === 'ko') c.status.appendChild(h('span', { class: 'ko' }, info.value + ' éjection' + (info.value > 1 ? 's' : '')));
        else if (info && info.kind === 'coins') c.status.appendChild(h('span', { class: 'coins' + (String(info.value).length > 13 && g.fighters.length > 1 ? ' long' : '') }, info.value));
        if (c.status.firstChild) c.card.classList.add('bump'), setTimeout(() => c.card.classList.remove('bump'), 250);
      }
      // Étiquette au-dessus de la tête
      const tag = this.tags[i];
      if (!f.alive || g.state === 'end') { tag.style.opacity = '0'; return; }
      this._v.set(f.x, f.y + (g.crownHolder === f ? 3.0 : 2.25) * f.model.root.scale.y, f.z);
      const p = this.app.stage.project(this._v, this._p);
      tag.style.opacity = '1';
      if (tag.coach) tag.coach.classList.toggle('on', g.time < 7 && g.state !== 'end');
      tag.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
    });
    // Annonce d'un mini-jeu (ex. la couleur de la Mémoire du Roi)
    const co = g.callout;
    const ck = co ? co.key + (co.swatch || '') : '';
    if (ck !== this.calloutKey) {
      this.calloutKey = ck;
      this.callout.innerHTML = '';
      this.callout.className = 'callout' + (co ? ' on' : '') + (co && co.swatch ? ' big' : '');
      if (co) {
        if (co.swatch) this.callout.style.setProperty('--cc', co.swatch);
        this.callout.append(co.swatch ? h('i', {}) : '', h('b', { style: { color: co.color } }, co.text), co.swatch ? h('i', {}) : '');
      }
    }
    // Annonces d'élimination
    while (g.events.length) {
      const e = g.events.shift();
      if (e.type === 'msg') this.toast(e.text, e.color);
      else if (e.type === 'crown') this.toast(e.f.label + ' (' + e.f.def.name + ') vole la couronne de Midas ! +1 pt', '#ffc83d');
      else if (e.type === 'elim') this.toast(e.f.def.name + (e.how === 'fall' ? ' tombe dans l\'or !' : e.how === 'launch' ? ' s\'envole hors de l\'arène !' : ' est changé en or !'), e.f.color);
    }
  }

  dispose() { this.el.remove(); this.app.stage.setBand(0); }
}

// Touches utiles dans ce mini-jeu : [touche, ce qu'elle fait].
export function keyHints(game, f, short = false) {
  const m = game.meta;
  const out = [];
  let moves = 1;
  try { moves = game.speedMul(f); } catch (e) { moves = 1; }
  if (moves !== 0 || m.controls.move) out.push([input.label(f.dev, 'move'), m.controls.move || 'Bouger']);
  if (m.controls.action && m.controls.action !== '—') out.push([input.label(f.dev, short ? 'action' : 'action'), m.controls.action]);
  if (m.controls.jump && m.controls.jump !== '—') out.push([input.label(f.dev, 'jump'), m.controls.jump]);
  return out;
}

// Carte de règles + tutoriel de 3 secondes avant chaque manche.
export function introCard(app, game, match, humans) {
  const m = game.meta;
  const fam = FAMILIES[m.family];
  const rows = new Map();
  const ctrl = humans.length
    ? humans.map((f) => { const row = h('div', { class: 'ic-ctrl', style: { '--pc': f.color } }, h('b', {}, f.label),
      keyHints(game, f).filter(([, v]) => v === 'Bouger' || v === m.controls.move).map(([k, v]) => h('span', {}, h('kbd', {}, k), v)),
      h('span', {}, h('kbd', {}, input.label(f.dev, 'actionLong')), m.controls.action),
      m.controls.jump !== '—' ? h('span', {}, h('kbd', {}, input.label(f.dev, 'jumpLong')), m.controls.jump) : null,
      h('em', { class: 'ic-ok' }, 'Prêt ?')); rows.set(f, row); return row; })
    : [h('div', { class: 'ic-ctrl' }, match.sudden ? 'Les ex æquo s\'affrontent, regarde le duel !' : 'Démonstration : 4 bots')];
  // Deux joueurs sur le même clavier : on rappelle qui est de quel côté.
  const devs = humans.map((f) => input.real(f.dev));
  const shared = devs.includes('kb1') && devs.includes('kb2');
  const bar = h('i');
  const el = h('div', { class: 'intro-card' },
    h('div', { class: 'ic-top' }, h('span', { class: 'fam', style: { background: fam.color } }, fam.name), h('span', { class: 'ic-round' }, match.sudden ? 'Finale' : 'Manche ' + match.roundNo + ' / ' + match.opts.rounds)),
    h('h1', {}, m.name),
    game.variant ? h('div', { class: 'ic-variant' }, 'Variante corsée') : null,
    h('p', { class: 'ic-rule' }, m.rule),
    h('div', { class: 'ic-tips' }, m.tips.map((t) => h('span', {}, t))),
    h('div', { class: 'ic-ctrls' }, ctrl),
    shared ? h('div', { class: 'ic-shared' }, 'Clavier partagé : ' + humans.filter((f) => input.real(f.dev) === 'kb1').map((f) => f.label).join(', ') + ' à gauche (' + input.label('kb1', 'move') + ' + Espace), ' + humans.filter((f) => input.real(f.dev) === 'kb2').map((f) => f.label).join(', ') + ' à droite (flèches + Entrée)') : null,
    humans.length ? h('div', { class: 'ic-go' }, humans.length > 1 ? 'Chacun appuie sur Action quand il est prêt' : input.real(humans[0].dev) === 'touch' ? 'Je suis prêt !' : 'Appuie sur ' + input.label(humans[0].dev, 'action') + ' quand tu es prêt') : null,
    h('div', { class: 'ic-bar' + (humans.length ? ' off' : '') }, bar));
  if (isTouch && app.touch) el.addEventListener('click', () => app.touch.tap());
  app.ui.appendChild(el);
  return { el, bar, rows };
}

export function countdown(app, n) {
  const el = h('div', { class: 'countdown' }, h('span', { key: n }, n === 0 ? 'GO !' : String(n)));
  app.ui.appendChild(el);
  setTimeout(() => el.remove(), 900);
}
