// Partie en ligne entre amis. L'hôte fait autorité sur le salon (places,
// personnages, réglages). Pendant les manches, tout le monde fait tourner la
// même simulation : l'hôte numérote chaque image et diffuse les commandes de
// tous les joueurs, chacun applique les mêmes images dans le même ordre avec
// le même hasard. Il ne circule que quelques octets par image.
import { input } from '../input/input.js';
import { ROSTER } from '../characters/roster.js';
import { GAMES } from '../minigames/index.js';
import { cupOpts } from '../modes/cups.js';
import { TEAM_MODES, ROUNDS, CHAOS_EVERY } from '../ui/setup.js';
import { MatchScreen } from '../modes/versus.js';
import { makeRng, withRng } from '../engine/util.js';
import { sfx } from '../audio/audio.js';
import { settings } from '../engine/settings.js';
import { wallet, cycleOutfit, fitOutfit } from '../meta/shop.js';

export const STEP = 1 / 60;
const REPEAT_DELAY = 0.34, REPEAT_RATE = 0.105;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export const makeCode = () => Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
export const cleanCode = (s) => (s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

const q = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 100);
const blank = () => ({ mx: 0, mz: 0, action: false, jump: false, aP: false, jP: false, pP: false, bP: false });

export class NetSession {
  constructor(app, role, link, code) {
    this.app = app;
    this.role = role; // 'host' | 'client'
    this.link = link;
    this.code = code;
    this.myIdx = role === 'host' ? 0 : -1;
    this.lobby = { code, cfg: { game: 0, variant: 0, rounds: 1, teams: 0, bots: settings.botLevel, chaos: 0, cup: 0, finale: 0 }, slots: [null, null, null, null], peers: [] };
    this.mode = 'lobby';
    this.listeners = new Set();
    this.held = new Map(); // clé "owner:dev" -> état des commandes
    this.pingT = 0;
    this.hashes = new Map();
    this.desync = false;
    this.owned = new Map([[0, wallet.owned()]]);
    this.outfits = new Map([[0, wallet.outfits()]]); // tenue préférée par perso, pour chaque appareil
  }

  get isHost() { return this.role === 'host'; }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  changed() { this.listeners.forEach((f) => f()); }

  // ---------- Salon (hôte) ----------
  usedChars(except) { return new Set(this.lobby.slots.filter((s) => s && s !== except).map((s) => s.charId)); }

  // Tenue habituelle de ce joueur pour ce perso (seulement ce qu'il possède).
  outfitFor(owner, char) { return fitOutfit((this.outfits.get(owner) || {})[char], this.owned.get(owner) || ['base'], char); }

  devEvent(owner, dev, type) {
    const L = this.lobby;
    if (this.mode !== 'lobby') return;
    const s = L.slots.find((x) => x && x.owner === owner && x.dev === dev);
    if (!s) {
      if (type !== 'confirm') return false;
      const i = L.slots.indexOf(null);
      if (i < 0) return false;
      const used = this.usedChars();
      const c = ROSTER.find((r) => !used.has(r.id)) || ROSTER[0];
      L.slots[i] = { owner, dev, charId: c.id, ready: false, skin: this.outfitFor(owner, c.id) };
      sfx.join();
    } else if (!s.ready) {
      if (type === 'left' || type === 'right') {
        const used = this.usedChars(s);
        let k = ROSTER.findIndex((r) => r.id === s.charId);
        for (let n = 0; n < ROSTER.length; n++) {
          k = (k + (type === 'right' ? 1 : -1) + ROSTER.length) % ROSTER.length;
          if (!used.has(ROSTER[k].id)) break;
        }
        s.charId = ROSTER[k].id;
        s.skin = this.outfitFor(owner, s.charId);
        sfx.move();
      } else if (type === 'up' || type === 'down') {
        // Haut : couleur, bas : chapeau, achetés par le joueur sur son propre appareil.
        s.skin = cycleOutfit(s.skin, this.owned.get(owner) || ['base'], s.charId, type === 'down' ? 'hat' : 'skin');
        this.outfits.set(owner, { ...this.outfits.get(owner), [s.charId]: s.skin });
        if (owner === 0) wallet.wear(s.charId, s.skin);
        sfx.move();
      } else if (type === 'confirm') { s.ready = true; sfx.confirm(); }
      else if (type === 'back') { L.slots[L.slots.indexOf(s)] = null; sfx.back(); }
      else return true;
    } else {
      if (type === 'back') { s.ready = false; sfx.back(); }
      else return owner === 0 ? 'menu' : true;
    }
    this.pushLobby();
    return true;
  }

  pushLobby() {
    if (!this.isHost) return;
    this.lobby.peers = [...this.link.peers.values()].filter((p) => p.open).map((p) => ({ idx: p.idx, relay: p.relay }));
    this.link.broadcast({ t: 'lobby', s: this.lobby });
    this.changed();
  }

  canLaunch() {
    const sl = this.lobby.slots.filter(Boolean);
    return sl.length > 0 && sl.every((s) => s.ready) && sl.some((s) => s.owner === 0);
  }

  launch() {
    if (!this.isHost || !this.canLaunch()) return false;
    const L = this.lobby;
    const used = new Set(L.slots.filter(Boolean).map((s) => s.charId));
    const free = ROSTER.filter((r) => !used.has(r.id)).map((r) => r.id).sort(() => Math.random() - 0.5);
    const players = L.slots.map((s, slot) => (s ? { slot, charId: s.charId, skin: s.skin || 'base', human: true, owner: s.owner, dev: s.dev } : { slot, charId: free.shift(), human: false }));
    const msg = { t: 'start', seed: (Math.random() * 2 ** 31) | 0, players, cfg: { ...L.cfg } };
    this.link.accepting = false;
    this.link.broadcast(msg);
    this.startMatch(msg);
    return true;
  }

  // ---------- Messages ----------
  onHostMessage(p, m) {
    if (m.t === 'ev') { if (this.devEvent(p.idx, m.d, m.e) === true) { /* déjà diffusé */ } }
    else if (m.t === 'in') {
      for (const [d, mx, mz, b] of m.s) {
        const key = p.idx + ':' + d;
        const st = this.held.get(key) || blank();
        st.mx = mx / 100; st.mz = mz / 100; st.action = !!(b & 1); st.jump = !!(b & 2);
        st.aP ||= !!(b & 4); st.jP ||= !!(b & 8); st.pP ||= !!(b & 16); st.bP ||= !!(b & 32); st.eP ||= (b >> 6) & 7;
        this.held.set(key, st);
      }
    } else if (m.t === 'h') {
      const mine = this.hashes.get(m.n);
      if (mine != null && mine !== m.v && !this.desync) { this.desync = true; console.warn('Midas en ligne : désynchronisation à l\'image', m.n); }
    } else if (m.t === 'own') {
      this.owned.set(p.idx, Array.isArray(m.s) ? m.s.slice(0, 200).map(String) : ['base']);
      if (m.o && typeof m.o === 'object' && !Array.isArray(m.o)) this.outfits.set(p.idx, m.o);
    }
    else if (m.t === 'bye') this.link.drop(p);
  }

  onClientMessage(m) {
    if (m.t === 'lobby') { this.lobby = m.s; this.myIdx = m.you ?? this.myIdx; this.changed(); }
    else if (m.t === 'you') { this.myIdx = m.idx; this.link.send({ t: 'own', s: wallet.owned(), o: wallet.outfits() }); this.changed(); }
    else if (m.t === 'start') this.startMatch(m);
    else if (m.t === 'f') { if (this.mode === 'match') this.queue.push(m); }
    else if (m.t === 'kick' || m.t === 'bye') this.hostGone(m.t === 'kick' ? 'L\'hôte t\'a retiré du salon' : 'L\'hôte a fermé le salon');
  }

  peerJoined(p) {
    this.link.send(p, { t: 'you', idx: p.idx });
    this.pushLobby();
    this.toast('Un ami a rejoint le salon');
  }

  peerLeft(p) {
    const L = this.lobby;
    L.slots = L.slots.map((s) => (s && s.owner === p.idx ? null : s));
    for (const k of [...this.held.keys()]) if (k.startsWith(p.idx + ':')) this.held.delete(k);
    this.toast('Un ami a quitté le salon');
    if (this.mode === 'lobby') this.pushLobby();
  }

  hostGone(why) {
    if (this.closed) return;
    this.closed = true;
    this.mode = 'gone';
    this.goneWhy = why;
    this.link.close(true);
    this.app.net = null;
    this.app.go(this.app.screens.onlineMenu({ message: why }));
  }

  toast(text) { this.lastToast = { text, t: performance.now() }; this.changed(); }

  // ---------- Manche synchronisée ----------
  startMatch(m) {
    this.mode = 'match';
    this.frame = 0;
    this.queue = [];
    this.acc = 0;
    this.rng = makeRng(m.seed);
    this.humans = m.players.filter((p) => p.human).map((p) => p.slot);
    this.slotOwner = new Map(m.players.filter((p) => p.human).map((p) => [p.slot, { owner: p.owner, dev: p.dev }]));
    this.menuRep = new Map();
    input.alias = {};
    for (const p of m.players) if (p.human) input.alias['n' + p.slot] = p.owner === this.myIdx ? p.dev : null;
    this.app.session.players = m.players.map((p) => ({ slot: p.slot, dev: p.human ? 'n' + p.slot : null, charId: p.charId, skin: p.skin || 'base' }));
    const c = m.cfg;
    const opts = {
      games: c.game === 0 ? null : [GAMES[c.game - 1]],
      variant: c.variant, rounds: ROUNDS[c.rounds], teamMode: TEAM_MODES[c.teams], botLevel: c.bots, chaos: CHAOS_EVERY[c.chaos | 0], finale: !c.finale, net: this,
      ...(cupOpts(c.cup) || {}),
    };
    this.local = new Map(); // dev local -> état « appuyé » accumulé
    withRng(this.rng, () => this.app.go(new MatchScreen(opts)));
    this.startState = this.rng.state;
  }

  // Les appuis locaux sont accumulés à chaque image d'écran.
  collectLocal() {
    for (const [slot, o] of this.slotOwner) {
      if (o.owner !== this.myIdx) continue;
      const s = input.state(o.dev);
      const st = this.local.get(o.dev) || blank();
      const quiet = !!this.overlay;
      st.mx = quiet ? 0 : s.mx; st.mz = quiet ? 0 : s.mz;
      st.action = !quiet && s.action; st.jump = !quiet && s.jump;
      if (!quiet) { st.aP ||= s.actionPressed; st.jP ||= s.jumpPressed; st.bP ||= s.backPressed; st.eP ||= s.emote || 0; }
      this.local.set(o.dev, st);
      void slot;
    }
  }

  bits(st) { return (st.action ? 1 : 0) | (st.jump ? 2 : 0) | (st.aP ? 4 : 0) | (st.jP ? 8 : 0) | (st.pP ? 16 : 0) | (st.bP ? 32 : 0) | ((st.eP || 0) << 6); }

  makeFrame() {
    const s = this.humans.map((slot) => {
      const o = this.slotOwner.get(slot);
      const st = o.owner === 0 ? this.local.get(o.dev) : this.held.get(o.owner + ':' + o.dev);
      if (!st) return [0, 0, 0];
      const r = [q(st.mx), q(st.mz), this.bits(st)];
      st.aP = st.jP = st.pP = st.bP = false; st.eP = 0;
      return r;
    });
    const fr = { t: 'f', n: this.frame, s };
    // Commande de l'hôte (finir la manche...) : voyage dans l'image, donc s'applique partout au même pas.
    if (this.pendingCmd) { fr.c = this.pendingCmd; this.pendingCmd = null; }
    return fr;
  }

  applyFrame(fr) {
    const events = [];
    this.humans.forEach((slot, i) => {
      const dev = 'n' + slot;
      const [mx, mz, b] = fr.s[i] || [0, 0, 0];
      const st = input.states[dev] || (input.states[dev] = { dirs: {}, rep: {} });
      st.mx = mx / 100; st.mz = mz / 100;
      st.action = !!(b & 1); st.jump = !!(b & 2);
      st.actionPressed = !!(b & 4); st.jumpPressed = !!(b & 8);
      st.pausePressed = !!(b & 16); st.backPressed = !!(b & 32); st.emote = (b >> 6) & 7;
      // Évènements de menu (résultats, podium), avec répétition, à pas fixe.
      const rep = this.menuRep.get(slot) || { up: 0, down: 0, left: 0, right: 0 };
      const dirs = { left: st.mx < -0.5, right: st.mx > 0.5, up: st.mz < -0.5, down: st.mz > 0.5 };
      for (const d of ['up', 'down', 'left', 'right']) {
        if (dirs[d]) {
          if (rep[d] === 0) events.push({ type: d, dev });
          rep[d] += STEP;
          if (rep[d] > REPEAT_DELAY) { rep[d] -= REPEAT_RATE; events.push({ type: d, dev }); }
        } else rep[d] = 0;
      }
      this.menuRep.set(slot, rep);
      if (st.actionPressed) events.push({ type: 'confirm', dev });
      if (st.jumpPressed || st.backPressed) events.push({ type: 'back', dev });
    });
    const scr = this.app.screen;
    withRng(this.rng, () => {
      if (fr.c && scr.netCommand) scr.netCommand(fr.c);
      for (const ev of events) { if (this.app.screen !== scr) break; scr.onEvent(ev); }
      if (this.app.screen === scr) scr.update(STEP);
    });
    this.frame = fr.n + 1;
    if (this.frame % 240 === 0) {
      const v = this.hash();
      if (this.isHost) { this.hashes.set(this.frame, v); if (this.hashes.size > 20) this.hashes.delete(this.hashes.keys().next().value); }
      else this.link.send({ t: 'h', n: this.frame, v });
    }
  }

  hash() {
    let v = this.rng.state;
    for (const f of (this.app.screen.fighters || [])) v = (v * 31 + Math.round(f.x * 1000) * 7 + Math.round(f.z * 1000) * 13 + Math.round(f.y * 1000) + f.score) | 0;
    return v;
  }

  // Appelé à chaque image d'écran à la place de screen.update().
  tick(dt) {
    this.pingT -= dt;
    if (this.pingT <= 0) {
      this.pingT = 3;
      if (this.isHost) { this.link.broadcast({ t: 'ping' }); this.link.check(); } else { this.link.send({ t: 'ping' }); this.link.check(); }
    }
    if (this.mode !== 'match') return false;
    this.collectLocal();
    if (this.isHost) {
      this.acc += dt;
      let n = 0;
      while (this.acc >= STEP && n < 4 && this.mode === 'match') {
        const fr = this.makeFrame();
        this.link.broadcast(fr);
        this.applyFrame(fr);
        this.acc -= STEP; n++;
      }
      if (n === 4) this.acc = 0;
    } else {
      // Envoi des commandes locales, puis lecture des images reçues.
      const s = [];
      for (const [dev, st] of this.local) { s.push([dev, q(st.mx), q(st.mz), this.bits(st)]); st.aP = st.jP = st.pP = st.bP = false; st.eP = 0; }
      if (s.length) this.link.send({ t: 'in', s });
      this.acc += dt;
      const max = this.queue.length > 8 ? 10 : 3;
      let n = 0;
      while (this.queue.length && (this.acc >= STEP || this.queue.length > 3) && n < max && this.mode === 'match') {
        this.applyFrame(this.queue.shift());
        this.acc = Math.max(0, this.acc - STEP); n++;
      }
      if (!this.queue.length) this.acc = Math.min(this.acc, STEP);
    }
    return true;
  }

  hostCommand(c) { if (this.isHost && this.mode === 'match') this.pendingCmd = c; }

  // Fin du combat : tout le monde revient au salon au même moment.
  backToLobby() {
    this.mode = 'lobby';
    input.alias = {};
    for (const s of this.lobby.slots) if (s) s.ready = false;
    if (this.isHost) { this.link.accepting = true; }
    this.app.go(this.app.screens.onlineLobby(this));
    if (this.isHost) this.pushLobby();
  }

  leave() {
    if (this.closed) return;
    this.closed = true;
    this.link.close();
    this.app.net = null;
    input.alias = {};
  }
}
