// Téléphones-manettes : chacun scanne le QR code affiché sur l'écran du jeu
// et son téléphone devient une manette (joystick + boutons A et B). Même mise
// en relation que le jeu en ligne : connexion directe WebRTC, relais sinon.
import qrcode from 'qrcode-generator';
import { input } from '../input/input.js';
import { realtimeConfig } from './realtime.js';
import { HostLink } from './link.js';
import { makeCode } from './session.js';
import { ROSTER, SLOT_COLORS } from '../characters/roster.js';
import { publicUrl } from '../engine/pc.js';

export const phones = {
  code: null,
  link: null,
  devs: new Map(), // id du pair -> 'phN'
  listeners: new Set(),
  async open() {
    if (this.link || this.opening) return this.code;
    this.opening = true;
    const cfg = await realtimeConfig();
    if (!cfg) { this.opening = false; return null; }
    const code = 'T' + makeCode();
    const link = new HostLink(cfg, code, {
      max: 4,
      onPeer: (p) => {
        let n = 0;
        while ([...this.devs.values()].includes('ph' + n)) n++;
        const dev = 'ph' + n;
        this.devs.set(p.id, dev);
        input.phoneUpdate(dev, { x: 0, z: 0, a: 0, j: 0, ac: 0, jc: 0, pc: 0, ec: 0, ei: 0 });
        link.send(p, { t: 'hi', n });
        this.changed();
      },
      onMessage: (p, m) => {
        const dev = this.devs.get(p.id);
        if (!dev || !m) return;
        if (m.t === 's') input.phoneUpdate(dev, { x: +m.x || 0, z: +m.z || 0, a: m.a ? 1 : 0, j: m.j ? 1 : 0, ac: m.ac | 0, jc: m.jc | 0, pc: m.pc | 0, ec: m.ec | 0, ei: m.ei | 0 });
      },
      onLeave: (p) => {
        const dev = this.devs.get(p.id);
        this.devs.delete(p.id);
        if (dev) input.phoneGone(dev);
        this.changed();
      },
    });
    try {
      await link.start();
    } catch {
      this.opening = false;
      return null;
    }
    this.link = link;
    this.code = code;
    this.opening = false;
    if (this.app) { this.app.phonesCode = code; this.app.phonesLink = link; } // tests
    input.onPhoneRumble = (dev, ms) => {
      for (const [id, d] of this.devs) if (d === dev) { const p = link.peers.get(id); if (p) link.send(p, { t: 'v', ms }); }
    };
    // Entretien : présence des téléphones et infos affichées sur chacun.
    setInterval(() => { link.check(); link.broadcast({ t: 'ping' }); this.sendInfo(); }, 1000);
    this.changed();
    return code;
  },
  url() {
    return publicUrl() + '?pad=' + this.code;
  },
  count() { return this.devs.size; },
  // Chaque téléphone affiche sa couleur, son perso et le rôle des boutons.
  sendInfo() {
    const app = this.app;
    if (!app || !this.link) return;
    const scr = app.screen;
    const ctrl = scr && scr.game && scr.game.constructor.meta ? scr.game.constructor.meta.controls : null;
    for (const [id, dev] of this.devs) {
      const p = this.link.peers.get(id);
      if (!p) continue;
      let slot = -1, charId = null;
      if (scr && scr.slots && scr.slots.some((s) => s && s.dev !== undefined && 'char' in s)) {
        slot = scr.slots.findIndex((s) => s.dev === dev);
        if (slot >= 0) charId = ROSTER[scr.slots[slot].char].id;
      } else {
        const pl = (app.session.players || []).find((x) => x.dev === dev);
        if (pl) { slot = pl.slot; charId = pl.charId; }
      }
      const c = charId ? ROSTER.find((r) => r.id === charId) : null;
      // Explications à l'écran : 1 = on attend ce joueur, 2 = il est prêt.
      const me = scr && scr.phase === 'intro' && scr.ready ? scr.fighters.find((f) => f.dev === dev) : null;
      this.link.send(p, { t: 'me', w: me ? (scr.ready.has(me) ? 2 : 1) : 0, slot, color: slot >= 0 ? SLOT_COLORS[slot] : null, name: c ? c.name : null, a: ctrl ? ctrl.action : null, j: ctrl ? ctrl.jump : null });
    }
  },
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },
  changed() { this.listeners.forEach((f) => f()); },
};

// Petit encart « Scanne pour jouer » avec le QR code.
export function qrSvg(text, cell = 4) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: cell, margin: 2, scalable: true });
}
