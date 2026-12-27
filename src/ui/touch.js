// Commandes tactiles : joystick flottant sous le pouce gauche, boutons A et B
// à droite, pause et emotes. Tout passe par input.touch, au même format que le
// téléphone-manette. Dans les menus, on touche directement les boutons.
import { h } from './dom.js';
import { input } from '../input/input.js';
import { settings } from '../engine/settings.js';
import { isTouch, isAndroid, isStandalone, insetTwice } from '../engine/device.js';
import { suspendAudio, resumeAudio } from '../audio/audio.js';

const R = 54; // course du joystick, en pixels
const PLAY = new Set(['count', 'play', 'end']);

export class TouchUI {
  constructor(app) {
    this.app = app;
    this.st = input.touch;
    this.pressed = { a: new Set(), j: new Set() };
    document.body.classList.add('touch');
    document.body.classList.toggle('no-inset', insetTwice);
    document.documentElement.style.background = '#000'; // à côté de l'encoche, quand le navigateur garde une bande
    this.lockGestures();
    this.build();
    this.applySide();
    // Android : plein écran et paysage dès le premier appui.
    if (isAndroid) document.addEventListener('click', () => this.goFullscreen(), { once: true });
    document.addEventListener('visibilitychange', () => this.onVisibility());
    window.addEventListener('blur', () => this.release());
  }

  applySide() { document.body.classList.toggle('lefty', !!settings.lefty); }

  goFullscreen() {
    if (isStandalone() || document.fullscreenElement) return;
    const p = document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
    if (p) p.then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  }

  // iOS ignore « user-scalable=no » : pincer ou taper deux fois zoomait la page.
  // touch-action (CSS) bloque le double appui sur les boutons, ceci fait le reste.
  lockGestures() {
    const stop = (e) => { if (e.cancelable) e.preventDefault(); };
    for (const t of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu']) document.addEventListener(t, stop, { passive: false });
    document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) stop(e); }, { passive: false });
    document.addEventListener('touchstart', (e) => { if (e.touches.length > 1 && !e.target.closest?.('button, input')) stop(e); }, { passive: false });
    // Le clavier de l'iPhone laisse parfois la page décalée.
    document.addEventListener('focusout', () => setTimeout(() => window.scrollTo(0, 0), 80));
  }

  build() {
    this.knob = h('div', { class: 'pp-knob' });
    this.base = h('div', { class: 'pp-base' }, this.knob);
    this.stick = h('div', { class: 'tc-stick' }, this.base);
    this.btnA = h('div', { class: 'pp-btn a' }, h('b', {}, 'A'), h('small', {}));
    this.btnB = h('div', { class: 'pp-btn b' }, h('b', {}, 'B'), h('small', {}));
    this.right = h('div', { class: 'tc-right' }, this.btnB, this.btnA);
    this.pause = h('button', { class: 'tc-pause', type: 'button', 'aria-label': 'Pause' }, '❚❚\uFE0E');
    this.emBtn = h('button', { class: 'tc-emote', type: 'button', 'aria-label': 'Emotes' }, '☺\uFE0E');
    this.emTray = h('div', { class: 'tc-tray' }, ['☺\uFE0E', '✦\uFE0E', '☹\uFE0E', '●\uFE0E'].map((t, i) => {
      const b = h('button', { class: 'pp-emote', type: 'button' }, t);
      b.addEventListener('pointerdown', () => { this.st.ec++; this.st.ei = i + 1; this.emTray.classList.remove('on'); });
      return b;
    }));
    this.pause.addEventListener('pointerdown', () => { this.st.pc++; });
    this.emBtn.addEventListener('pointerdown', () => { this.emTray.classList.toggle('on'); clearTimeout(this.emT); this.emT = setTimeout(() => this.emTray.classList.remove('on'), 3500); });
    this.game = h('div', { class: 'tc-game' }, this.stick, this.right, this.pause, this.emBtn, this.emTray);
    this.back = h('button', { class: 'tc-back', type: 'button', 'aria-label': 'Retour' }, '‹');
    this.back.addEventListener('click', () => { const s = this.app.screen; if (s && !s.noBack) s.onEvent({ type: s.backType || 'back', dev: 'touch' }); });
    this.rotate = h('div', { class: 'tc-rotate' }, h('div', { class: 'tc-phone' }), h('b', {}, 'Tourne ton téléphone'), h('span', {}, 'Midas Brawl se joue à l\'horizontale. Si l\'écran ne tourne pas, désactive le verrouillage de la rotation.'));
    document.body.append(this.game, this.back, this.rotate);
    this.game.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    this.bindStick();
    this.bindButtons();
  }

  bindStick() {
    const z = this.stick;
    let id = null, cx = 0, cy = 0;
    z.addEventListener('pointerdown', (e) => {
      if (id !== null) return;
      id = e.pointerId;
      try { z.setPointerCapture(id); } catch { /* évènement simulé */ }
      cx = e.clientX; cy = e.clientY;
      this.place(cx, cy);
      this.base.classList.add('on');
    });
    z.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const l = Math.hypot(dx, dy);
      // Le socle suit le pouce : changer de sens répond tout de suite.
      if (l > R) { const k = 1 - R / l; cx += dx * k; cy += dy * k; dx *= R / l; dy *= R / l; this.place(cx, cy); }
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const live = l >= 9 ? 1 : 0;
      this.st.x = (dx / R) * live; this.st.z = (dy / R) * live;
    });
    const end = (e) => { if (!e || e.pointerId === id) { id = null; this.center(); } };
    z.addEventListener('pointerup', end);
    z.addEventListener('pointercancel', end);
    this.dropStick = () => end();
  }

  place(x, y) {
    const r = this.stick.getBoundingClientRect();
    this.base.style.left = x - r.left + 'px';
    this.base.style.top = y - r.top + 'px';
  }

  center() {
    this.st.x = this.st.z = 0;
    this.knob.style.transform = '';
    this.base.style.left = this.base.style.top = '';
    this.base.classList.remove('on');
  }

  // Toute la zone de droite vaut A, sauf le bouton B : en martelant vite, un
  // pouce qui dérive un peu ne rate jamais son appui.
  bindButtons() {
    const z = this.right;
    z.addEventListener('pointerdown', (e) => {
      const b = this.btnB.getBoundingClientRect();
      const inB = !this.btnB.hidden && Math.hypot(e.clientX - (b.left + b.width / 2), e.clientY - (b.top + b.height / 2)) < b.width / 2 + 8;
      const k = inB ? 'j' : 'a';
      this.pressed[k].add(e.pointerId);
      this.st[k] = 1;
      this.st[k === 'a' ? 'ac' : 'jc']++;
      (inB ? this.btnB : this.btnA).classList.add('on');
    });
    const up = (e) => {
      for (const k of ['a', 'j']) if (this.pressed[k].delete(e.pointerId) && !this.pressed[k].size) { this.st[k] = 0; (k === 'a' ? this.btnA : this.btnB).classList.remove('on'); }
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  release() {
    this.pressed.a.clear(); this.pressed.j.clear();
    this.st.a = this.st.j = 0;
    this.btnA.classList.remove('on'); this.btnB.classList.remove('on');
    this.dropStick();
  }

  // Un toucher sur une carte (règles, résultats) vaut un appui sur Action.
  tap() { this.st.ac++; }

  get portrait() { return window.innerHeight > window.innerWidth && window.innerWidth < 600; }

  onVisibility() {
    if (document.hidden) {
      this.release();
      if (this.app.screen && this.app.screen.openPause) this.app.screen.openPause();
      suspendAudio();
    } else { resumeAudio(); this.wake = null; }
  }

  update() {
    const app = this.app, s = app.screen;
    if (!s) return;
    const match = !!s.fighters;
    const mine = match && (s.game ? s.game.fighters : s.fighters).some((f) => input.real(f.dev) === 'touch' && !f.isBot);
    const play = mine && PLAY.has(s.phase) && !s.paused && !(app.net && app.net.overlay);
    if (match && !s.paused && this.portrait && s.openPause) s.openPause();
    if (play !== this.shown) {
      this.shown = play;
      this.game.classList.toggle('on', play);
      this.emTray.classList.remove('on');
      if (!play) this.release();
      if (play && !this.wake) { this.wake = true; try { navigator.wakeLock?.request('screen').catch(() => {}); } catch { /* rien */ } }
    }
    if (play && this.forGame !== s.game) {
      this.forGame = s.game;
      const c = s.game.meta.controls;
      this.btnA.lastChild.textContent = c.action;
      this.btnB.lastChild.textContent = c.jump;
      this.btnB.hidden = c.jump === '—';
      const me = s.fighters.find((f) => input.real(f.dev) === 'touch');
      this.game.style.setProperty('--pc', me.color);
    }
    const back = !s.noBack;
    if (back !== this.backOn) { this.backOn = back; this.back.classList.toggle('on', back); }
  }
}

export const touchUI = { ui: null, start(app) { if (isTouch) this.ui = app.touch = new TouchUI(app); } };
