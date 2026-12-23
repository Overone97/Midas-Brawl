// Entrées : deux joueurs au clavier et jusqu'à quatre manettes (Gamepad API).
// Chaque « appareil » donne un déplacement, une action (A) et un saut (B),
// plus des évènements de menu (haut, bas, gauche, droite, valider, retour, pause).

import { isTouch } from '../engine/device.js';

const KB = {
  kb1: {
    up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
    action: ['Space', 'KeyF'], jump: ['ShiftLeft', 'KeyG'], back: ['Escape', 'Backspace'],
    emote: ['Digit1', 'Digit2', 'Digit3', 'Digit4'],
  },
  kb2: {
    up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
    action: ['Enter', 'NumpadEnter', 'Numpad0'], jump: ['ShiftRight', 'Numpad1'], back: [],
    emote: ['Digit7', 'Digit8', 'Digit9', 'Digit0'],
  },
};
const ALL_GAME_KEYS = new Set(Object.values(KB).flatMap((d) => Object.values(d).flat()));

const DEAD = 0.28;
const REPEAT_DELAY = 0.34;
const REPEAT_RATE = 0.105;

function blankState() {
  return {
    mx: 0, mz: 0, action: false, jump: false,
    actionPressed: false, jumpPressed: false, pausePressed: false, backPressed: false, emote: 0,
    dirs: { up: false, down: false, left: false, right: false },
    rep: { up: 0, down: 0, left: 0, right: 0 },
    lastAction: false, lastJump: false, lastPause: false, lastBack: false,
  };
}

class Input {
  constructor() {
    this.down = new Set();
    this.pressedThisFrame = new Set();
    this.states = { kb1: blankState(), kb2: blankState() };
    this.pads = new Map(); // index -> id string 'padN'
    this.phones = new Map(); // 'phN' -> dernier état reçu du téléphone
    this.events = [];
    this.layout = 'qwerty';
    this.lastDevice = 'kb1';
    this.anyKey = false;
    this.listeners = new Set();
    // Écran tactile : rempli par ui/touch.js, lu comme un téléphone-manette.
    this.touch = { x: 0, z: 0, a: 0, j: 0, ac: 0, jc: 0, pc: 0, ec: 0, ei: 0, prevAc: 0, prevJc: 0, prevPc: 0, prevEc: 0 };
    this.claimed = null; // en combat : appareils déjà pris par un joueur
    if (isTouch) { this.phones.set('touch', this.touch); this.states.touch = blankState(); this.lastDevice = 'touch'; }
    this._detectLayout();

    window.addEventListener('keydown', (e) => {
      // Saisie de texte (code de salon) : on laisse le champ recevoir les touches.
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (ALL_GAME_KEYS.has(e.code) || e.code === 'Tab') e.preventDefault();
      if (e.code === 'KeyW' && e.key && e.key.length === 1) this.layout = e.key.toLowerCase() === 'z' ? 'azerty' : 'qwerty';
      if (e.code === 'KeyA' && e.key && e.key.length === 1 && e.key.toLowerCase() === 'q') this.layout = 'azerty';
      if (!e.repeat) this.pressedThisFrame.add(e.code);
      this.down.add(e.code);
      this.anyKey = true;
      this.listeners.forEach((f) => f());
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());
    // Au doigt on attend « click » : changer d'écran dès l'appui ferait
    // retomber le même toucher sur le bouton du nouvel écran.
    window.addEventListener(isTouch ? 'click' : 'pointerdown', () => {
      this.anyKey = true;
      if (isTouch) this.lastDevice = 'touch';
      this.listeners.forEach((f) => f());
    });
  }

  async _detectLayout() {
    try {
      if (navigator.keyboard && navigator.keyboard.getLayoutMap) {
        const map = await navigator.keyboard.getLayoutMap();
        if (map.get('KeyW') === 'z') this.layout = 'azerty';
        return;
      }
    } catch { /* ignore */ }
    if ((navigator.language || '').toLowerCase().startsWith('fr')) this.layout = 'azerty';
  }

  onActivity(fn) { this.listeners.add(fn); }

  // La Gamepad API peut être interdite (cadre sécurisé, politique de
  // permissions) : on l'ignore alors sans bloquer le clavier.
  readPads() {
    if (this.padsBlocked || !navigator.getGamepads) return [];
    try {
      return navigator.getGamepads() || [];
    } catch {
      this.padsBlocked = true;
      return [];
    }
  }

  // Appareils présents : claviers toujours, manettes branchées.
  devices() {
    return ['kb1', 'kb2', ...[...this.pads.values()], ...this.phones.keys()];
  }

  isPad(dev) { const d = this.real(dev); return d.startsWith('pad') || d.startsWith('ph'); }
  isPhone(dev) { return this.real(dev).startsWith('ph'); }

  // Téléphone-manette : état brut reçu par le réseau.
  phoneUpdate(dev, raw) {
    if (!this.states[dev]) this.states[dev] = blankState();
    const r = this.phones.get(dev);
    if (!r) { this.phones.set(dev, { ...raw, prevAc: raw.ac, prevJc: raw.jc, prevPc: raw.pc, prevEc: raw.ec }); return; }
    r.x = raw.x; r.z = raw.z; r.a = raw.a; r.j = raw.j; r.ac = raw.ac; r.jc = raw.jc; r.pc = raw.pc; r.ec = raw.ec; r.ei = raw.ei;
  }
  phoneGone(dev) { this.phones.delete(dev); delete this.states[dev]; }

  // En ligne, un joueur « nN » correspond à un appareil local (ou distant).
  real(dev) { return dev && dev[0] === 'n' ? (this.alias && this.alias[dev]) || 'kb1' : dev || 'kb1'; }

  poll(dt) {
    this.events.length = 0;
    // Claviers
    for (const dev of ['kb1', 'kb2']) {
      const m = KB[dev];
      const s = this.states[dev];
      // Une touche tapée plus vite qu'une image compte quand même.
      const k = (list) => list.some((c) => this.down.has(c) || this.pressedThisFrame.has(c));
      const p = (list) => list.some((c) => this.pressedThisFrame.has(c));
      s.dirs.up = k(m.up); s.dirs.down = k(m.down); s.dirs.left = k(m.left); s.dirs.right = k(m.right);
      let x = (s.dirs.right ? 1 : 0) - (s.dirs.left ? 1 : 0);
      let z = (s.dirs.down ? 1 : 0) - (s.dirs.up ? 1 : 0);
      if (x && z) { x *= Math.SQRT1_2; z *= Math.SQRT1_2; }
      s.mx = x; s.mz = z;
      s.action = k(m.action); s.jump = k(m.jump);
      s.actionPressed = p(m.action);
      s.jumpPressed = p(m.jump);
      s.backPressed = p(m.back);
      s.emote = m.emote.findIndex((c) => this.pressedThisFrame.has(c)) + 1;
      s.pausePressed = this.pressedThisFrame.has('Escape') || this.pressedThisFrame.has('KeyP');
      if (s.actionPressed || s.jumpPressed || x || z) this.lastDevice = dev;
      this._menu(dev, s, dt, s.actionPressed, s.jumpPressed || s.backPressed, s.pausePressed);
    }
    // Manettes
    const gps = this.readPads();
    const seen = new Set();
    for (const gp of gps) {
      if (!gp || !gp.connected) continue;
      seen.add(gp.index);
      const dev = 'pad' + gp.index;
      if (!this.pads.has(gp.index)) {
        this.pads.set(gp.index, dev);
        this.states[dev] = blankState();
      }
      const s = this.states[dev];
      const b = (i) => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
      let ax = gp.axes[0] || 0;
      let az = gp.axes[1] || 0;
      const mag = Math.hypot(ax, az);
      if (mag < DEAD) { ax = 0; az = 0; } else {
        const k = Math.min(1, (mag - DEAD) / (1 - DEAD)) / mag;
        ax *= k; az *= k;
      }
      if (b(14)) ax = -1; if (b(15)) ax = 1; if (b(12)) az = -1; if (b(13)) az = 1;
      const l = Math.hypot(ax, az);
      if (l > 1) { ax /= l; az /= l; }
      s.mx = ax; s.mz = az;
      s.dirs.left = ax < -0.5; s.dirs.right = ax > 0.5; s.dirs.up = az < -0.5; s.dirs.down = az > 0.5;
      const action = b(0) || b(2);
      const jump = b(1) || b(3);
      const pause = b(9);
      const back = b(8);
      s.actionPressed = action && !s.lastAction;
      s.jumpPressed = jump && !s.lastJump;
      s.pausePressed = pause && !s.lastPause;
      s.backPressed = back && !s.lastBack;
      s.lastAction = action; s.lastJump = jump; s.lastPause = pause; s.lastBack = back;
      // Gâchettes LB, RB, LT, RT : les quatre emotes.
      const eb = [4, 5, 6, 7].map(b);
      s.emote = 0;
      eb.forEach((on, i) => { if (on && !s.lastEm?.[i]) s.emote = i + 1; });
      s.lastEm = eb;
      s.action = action; s.jump = jump;
      if (s.actionPressed || s.jumpPressed || s.pausePressed || l > 0.5) {
        this.lastDevice = dev;
        if (!this.anyKey) { this.anyKey = true; this.listeners.forEach((f) => f()); }
      }
      this._menu(dev, s, dt, s.actionPressed, s.jumpPressed || s.backPressed, s.pausePressed);
    }
    for (const [idx, dev] of this.pads) {
      if (!seen.has(idx)) { this.pads.delete(idx); delete this.states[dev]; }
    }
    // Téléphones : les compteurs d'appuis ne perdent jamais un appui bref.
    for (const [dev, r] of this.phones) {
      const s = this.states[dev] || (this.states[dev] = blankState());
      let ax = r.x || 0, az = r.z || 0;
      const l = Math.hypot(ax, az);
      if (l > 1) { ax /= l; az /= l; }
      s.mx = ax; s.mz = az;
      s.dirs.left = ax < -0.5; s.dirs.right = ax > 0.5; s.dirs.up = az < -0.5; s.dirs.down = az > 0.5;
      s.action = !!r.a; s.jump = !!r.j;
      s.actionPressed = r.ac !== r.prevAc;
      s.jumpPressed = r.jc !== r.prevJc;
      s.pausePressed = r.pc !== r.prevPc;
      s.backPressed = false;
      s.emote = r.ec !== r.prevEc ? r.ei | 0 : 0;
      r.prevAc = r.ac; r.prevJc = r.jc; r.prevPc = r.pc; r.prevEc = r.ec;
      if (s.actionPressed || s.jumpPressed || l > 0.5) {
        this.lastDevice = dev;
        if (!this.anyKey) { this.anyKey = true; this.listeners.forEach((f) => f()); }
      }
      this._menu(dev, s, dt, s.actionPressed, s.jumpPressed, s.pausePressed);
      if (dev === 'touch') this._mergeFree(s);
    }
    this.pressedThisFrame.clear();
  }

  // Jeu lancé au doigt, puis manette Bluetooth prise en main : tout appareil
  // qui n'appartient à personne pilote aussi le joueur tactile.
  _mergeFree(s) {
    if (!this.claimed) return;
    for (const dev of ['kb1', 'kb2', ...this.pads.values()]) {
      if (this.claimed.has(dev)) continue;
      const o = this.states[dev];
      if (Math.hypot(o.mx, o.mz) > Math.hypot(s.mx, s.mz)) { s.mx = o.mx; s.mz = o.mz; }
      s.action ||= o.action; s.jump ||= o.jump;
      s.actionPressed ||= o.actionPressed; s.jumpPressed ||= o.jumpPressed;
    }
  }

  _menu(dev, s, dt, confirm, back, pause) {
    for (const d of ['up', 'down', 'left', 'right']) {
      if (s.dirs[d]) {
        if (s.rep[d] === 0) this.events.push({ type: d, dev });
        s.rep[d] += dt;
        if (s.rep[d] > REPEAT_DELAY) {
          s.rep[d] -= REPEAT_RATE;
          this.events.push({ type: d, dev });
        }
      } else s.rep[d] = 0;
    }
    if (confirm) this.events.push({ type: 'confirm', dev });
    if (back) this.events.push({ type: 'back', dev });
    if (pause) this.events.push({ type: 'pause', dev });
  }

  state(dev) { return this.states[dev] || blankState(); }

  // Étiquettes lisibles des touches pour l'écran de tutoriel et la sélection.
  label(dev, what) {
    dev = this.real(dev);
    if (what === 'emote') return dev === 'touch' ? 'bouton ☺' : this.isPhone(dev) ? 'boutons du haut' : this.isPad(dev) ? 'gâchettes' : dev === 'kb1' ? '1 2 3 4' : '7 8 9 0';
    if (this.isPhone(dev) || dev === 'touch') return { move: 'Joystick', action: 'A', jump: 'B', back: 'B', pause: '❚❚', actionLong: 'A', jumpLong: 'B' }[what];
    if (this.isPad(dev)) return { move: 'Stick', action: 'A', jump: 'B', back: 'B', pause: 'Start', actionLong: 'A', jumpLong: 'B' }[what];
    const az = this.layout === 'azerty';
    if (dev === 'kb1') return { move: az ? 'ZQSD' : 'WASD', action: 'Espace', jump: 'Maj gauche', back: 'Échap', pause: 'Échap', actionLong: 'Espace ou F', jumpLong: 'Maj G ou G' }[what];
    return { move: 'Flèches', action: 'Entrée', jump: 'Maj droite', back: 'Maj droite', pause: 'Échap', actionLong: 'Entrée ou 0', jumpLong: 'Maj D ou 1' }[what];
  }

  deviceName(dev) {
    dev = this.real(dev);
    if (dev === 'touch') return 'Écran tactile';
    if (dev === 'kb1') return 'Clavier gauche';
    if (dev === 'kb2') return 'Clavier droit';
    if (dev.startsWith('ph')) return 'Téléphone ' + (Number(dev.slice(2)) + 1);
    return 'Manette ' + (Number(dev.slice(3)) + 1);
  }

  rumble(dev, strength = 0.5, ms = 120) {
    if (dev && dev[0] === 'n') { if (!this.alias || !this.alias[dev]) return; dev = this.alias[dev]; }
    if (dev === 'touch') { try { navigator.vibrate?.(Math.min(120, ms)); } catch { /* rien */ } return; }
    if (!dev || !this.isPad(dev)) return;
    if (this.isPhone(dev)) { this.onPhoneRumble && this.onPhoneRumble(dev, ms); return; }
    const gp = this.readPads()[Number(dev.slice(3))];
    const act = gp && gp.vibrationActuator;
    if (act && act.playEffect) {
      act.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 }).catch(() => {});
    }
  }
}

export const input = new Input();
