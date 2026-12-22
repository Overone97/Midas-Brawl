// Écran du téléphone-manette (?pad=CODE) : joystick à gauche, boutons A et B
// à droite. Envoie l'état au jeu jusqu'à 30 fois par seconde.
import { h } from './dom.js';
import { ClientLink } from '../net/link.js';
import { realtimeConfig } from '../net/realtime.js';

export class PhonePad {
  constructor(code) { this.code = (code || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5); }

  enter(app) {
    this.app = app;
    app.noRender = true;
    document.body.classList.add('phone-mode');
    this.st = { x: 0, z: 0, a: 0, j: 0, ac: 0, jc: 0, pc: 0, ec: 0, ei: 0 };
    this.status = h('div', { class: 'pp-status' }, 'Connexion au jeu…');
    this.who = h('div', { class: 'pp-who' }, 'Manette');
    this.knob = h('div', { class: 'pp-knob' });
    this.base = h('div', { class: 'pp-base' }, this.knob);
    this.stickZone = h('div', { class: 'pp-stick' }, this.base, h('span', { class: 'pp-tip' }, 'Glisse ton pouce pour bouger'));
    this.btnA = h('button', { class: 'pp-btn a', type: 'button' }, h('b', {}, 'A'), h('small', {}, 'Action'));
    this.btnB = h('button', { class: 'pp-btn b', type: 'button' }, h('b', {}, 'B'), h('small', {}, 'Saut'));
    const pause = h('button', { class: 'pp-pause', type: 'button' }, '❚❚');
    // Emotes : rire, clin d'œil, grimace, pièce.
    const emotes = h('div', { class: 'pp-emotes' }, ['☺\uFE0E', '✦\uFE0E', '☹\uFE0E', '●\uFE0E'].map((t, i) => {
      const b = h('button', { class: 'pp-emote', type: 'button', title: 'Emote' }, t);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.st.ec++; this.st.ei = i + 1; this.push(true); });
      return b;
    }));
    this.el = h('div', { class: 'phonepad' },
      h('div', { class: 'pp-top' }, this.who, this.status, emotes, pause),
      h('div', { class: 'pp-main' }, this.stickZone, h('div', { class: 'pp-btns' }, this.btnB, this.btnA)));
    document.body.appendChild(this.el);
    this.lockZoom();
    this.bindStick();
    this.bindBtn(this.btnA, 'a', 'ac');
    this.bindBtn(this.btnB, 'j', 'jc');
    pause.addEventListener('pointerdown', (e) => { e.preventDefault(); this.st.pc++; this.push(true); });
    // Garder l'écran allumé si possible.
    try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch { /* rien */ }
    this.connect();
  }

  // Taper vite ou poser deux pouces zoomait la page (iPhone surtout, qui ignore
  // « user-scalable=no ») : on bloque tous les gestes du navigateur ici.
  lockZoom() {
    const meta = document.querySelector('meta[name=viewport]');
    const lock = 'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
    if (meta) meta.setAttribute('content', lock);
    const stop = (e) => { if (e.cancelable) e.preventDefault(); };
    for (const t of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu', 'selectstart']) document.addEventListener(t, stop, { passive: false });
    // Page déjà zoomée (rotation, retour sur l'onglet) : on revient à la taille normale.
    const vv = window.visualViewport;
    const reset = () => {
      if (!meta || !vv || vv.scale < 1.01) return;
      meta.setAttribute('content', lock.replace('maximum-scale=1', 'maximum-scale=1.001'));
      setTimeout(() => { meta.setAttribute('content', lock); window.scrollTo(0, 0); }, 60);
    };
    if (vv) vv.addEventListener('resize', reset);
    window.addEventListener('orientationchange', () => setTimeout(reset, 300));
  }

  async connect() {
    const cfg = await realtimeConfig();
    if (!cfg) { this.say('Ouvre ce lien depuis la version en ligne du jeu.', true); return; }
    this.link = new ClientLink(cfg, this.code, {
      onMessage: (m) => this.onMsg(m),
      onClose: () => { this.say('Connexion perdue. Recharge la page pour revenir.', true); this.link = null; },
    });
    try {
      await this.link.connect();
    } catch (e) {
      this.say((e.message === 'Salon introuvable' ? 'Jeu introuvable : vérifie que l\'écran du jeu est ouvert.' : e.message === 'Salon complet' ? 'Déjà 4 téléphones connectés.' : e.message) , true);
      this.link = null;
      return;
    }
    this.say('Connecté ! Appuie sur A pour rejoindre.');
    this.push(true);
    this.iv = setInterval(() => { this.push(true); if (this.link) this.link.check(); }, 1000);
  }

  say(t, err = false) { this.status.textContent = t; this.status.classList.toggle('err', err); }

  onMsg(m) {
    if (!m) return;
    if (m.t === 'hi') this.who.textContent = 'Téléphone ' + (m.n + 1);
    else if (m.t === 'v') { try { navigator.vibrate && navigator.vibrate(Math.min(200, m.ms | 0)); } catch { /* rien */ } }
    else if (m.t === 'ping') { if (this.link) this.link.send({ t: 'ping' }); }
    else if (m.t === 'me') {
      if (m.color) this.el.style.setProperty('--pc', m.color);
      this.who.textContent = m.slot >= 0 ? 'J' + (m.slot + 1) + (m.name ? ' · ' + m.name : '') : this.who.textContent;
      this.btnA.classList.toggle('call', m.w === 1);
      if (m.w) this.say(m.w === 1 ? 'Lis les règles à l\'écran, puis A = prêt !' : 'Prêt ! On attend les autres…');
      else if (m.slot >= 0) this.say(m.a ? 'A : ' + m.a + ' · B : ' + m.j : 'À toi de jouer !');
      this.btnA.querySelector('small').textContent = m.w === 1 ? 'Prêt !' : m.a && m.a !== '—' ? m.a : 'Action';
      this.btnB.querySelector('small').textContent = m.j && m.j !== '—' ? m.j : 'Saut';
    } else if (m.t === 'bye' || m.t === 'kick') this.say('Le jeu a été fermé.', true);
  }

  push(force = false) {
    if (!this.link) return;
    const now = performance.now();
    if (!force && now - (this.lastSend || 0) < 33) { this.pending = true; return; }
    this.lastSend = now;
    this.pending = false;
    const s = this.st;
    this.link.send({ t: 's', x: Math.round(s.x * 100) / 100, z: Math.round(s.z * 100) / 100, a: s.a, j: s.j, ac: s.ac, jc: s.jc, pc: s.pc, ec: s.ec, ei: s.ei });
  }

  bindBtn(btn, k, c) {
    const down = (e) => { e.preventDefault(); if (this.st[k]) return; this.st[k] = 1; this.st[c]++; btn.classList.add('on'); try { navigator.vibrate && navigator.vibrate(12); } catch { /* rien */ } this.push(true); };
    const up = (e) => { e.preventDefault(); this.st[k] = 0; btn.classList.remove('on'); this.push(true); };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('pointerleave', up);
  }

  // Joystick flottant : il apparaît là où le pouce se pose.
  bindStick() {
    const z = this.stickZone;
    let id = null, cx = 0, cy = 0;
    const R = 60;
    const move = (e) => {
      if (e.pointerId !== id) return;
      e.preventDefault();
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const l = Math.hypot(dx, dy);
      if (l > R) { dx *= R / l; dy *= R / l; }
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const k = l < 10 ? 0 : 1;
      this.st.x = (dx / R) * k; this.st.z = (dy / R) * k;
      this.push();
    };
    z.addEventListener('pointerdown', (e) => {
      if (id !== null) return;
      e.preventDefault();
      id = e.pointerId;
      try { z.setPointerCapture(id); } catch { /* évènement simulé */ }
      const r = z.getBoundingClientRect();
      cx = e.clientX; cy = e.clientY;
      this.base.style.left = (cx - r.left) + 'px';
      this.base.style.top = (cy - r.top) + 'px';
      this.base.classList.add('on');
    });
    z.addEventListener('pointermove', move);
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      this.st.x = 0; this.st.z = 0;
      this.knob.style.transform = '';
      this.base.classList.remove('on');
      this.push(true);
    };
    z.addEventListener('pointerup', end);
    z.addEventListener('pointercancel', end);
  }

  update() { if (this.pending) this.push(); }
  onEvent() {}
  exit() { this.el.remove(); clearInterval(this.iv); }
}
