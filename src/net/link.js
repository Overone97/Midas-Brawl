// Liens entre l'hôte et ses amis : connexion directe WebRTC (canal de données),
// avec mise en relation et relais de secours par le canal temps réel.
import { RealtimeChannel } from './realtime.js';

const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
const DIRECT_TIMEOUT = 8000;
const rid = () => Math.random().toString(36).slice(2, 10);

function makePc(onIce) {
  const pc = new RTCPeerConnection({ iceServers: ICE });
  pc.onicecandidate = (e) => { if (e.candidate) onIce(e.candidate.toJSON()); };
  return pc;
}

// Envoi groupé par le relais : au plus vingt messages par seconde.
class RelayOut {
  constructor(chan, from, to) { this.chan = chan; this.from = from; this.to = to; this.buf = []; }
  push(m) {
    this.buf.push(m);
    if (!this.t) this.t = setTimeout(() => this.flush(), 50);
  }
  flush() {
    this.t = null;
    if (!this.buf.length) return;
    this.chan.send({ k: 'r', from: this.from, to: this.to, m: this.buf });
    this.buf = [];
  }
}

export class HostLink {
  constructor(cfg, code, h) {
    this.cfg = cfg; this.code = code; this.h = h;
    this.peers = new Map();
    this.nextIdx = 1;
    this.accepting = true;
    this.max = h.max || 3;
  }

  async start() {
    this.chan = new RealtimeChannel(this.cfg.ws, 'midas-' + this.code, (m) => this.onSignal(m));
    await this.chan.open(this.cfg.key);
  }

  onSignal(m) {
    if (!m || (m.to && m.to !== 'host')) return;
    if (m.k === 'hello') {
      if (this.peers.has(m.from)) return;
      if (!this.accepting || this.peers.size >= this.max) { this.chan.send({ k: 'busy', to: m.from, why: this.accepting ? 'full' : 'playing' }); return; }
      this.addPeer(m.from);
      return;
    }
    const p = this.peers.get(m.from);
    if (!p) return;
    p.seen = performance.now();
    if (m.k === 'answer') p.pc.setRemoteDescription(m.sdp).catch(() => {});
    else if (m.k === 'ice') p.pc.addIceCandidate(m.c).catch(() => {});
    else if (m.k === 'r') m.m.forEach((x) => this.h.onMessage(p, x));
    else if (m.k === 'bye') this.drop(p);
  }

  async addPeer(id) {
    const p = { id, idx: this.nextIdx++, open: false, relay: false, seen: performance.now() };
    this.peers.set(id, p);
    const toRelay = () => {
      if (p.open || !this.peers.has(id)) return;
      p.relay = true; p.open = true;
      p.out = new RelayOut(this.chan, 'host', id);
      try { p.pc && p.pc.close(); } catch { /* rien */ }
      this.chan.send({ k: 'relay', to: id });
      this.h.onPeer(p);
    };
    try {
      p.pc = makePc((c) => this.chan.send({ k: 'ice', to: id, c }));
    } catch {
      toRelay(); // pas de WebRTC ici : relais direct
      return;
    }
    p.dc = p.pc.createDataChannel('g', { ordered: true });
    p.dc.onopen = () => { if (!p.open) { p.open = true; this.h.onPeer(p); } };
    p.dc.onmessage = (e) => { p.seen = performance.now(); this.h.onMessage(p, JSON.parse(e.data)); };
    p.dc.onclose = () => { if (!p.relay) this.drop(p); };
    p.pc.onconnectionstatechange = () => { if (p.pc.connectionState === 'failed' && !p.relay && p.open) this.drop(p); };
    const offer = await p.pc.createOffer();
    await p.pc.setLocalDescription(offer);
    this.chan.send({ k: 'offer', to: id, sdp: p.pc.localDescription.toJSON ? p.pc.localDescription.toJSON() : p.pc.localDescription });
    // Pas de connexion directe à temps : on passe par le relais.
    p.timer = setTimeout(toRelay, DIRECT_TIMEOUT);
  }

  send(p, msg) {
    if (!p.open) return;
    if (p.relay) p.out.push(msg);
    else if (p.dc.readyState === 'open') p.dc.send(JSON.stringify(msg));
  }

  broadcast(msg) {
    const s = JSON.stringify(msg);
    for (const p of this.peers.values()) {
      if (!p.open) continue;
      if (p.relay) p.out.push(msg);
      else if (p.dc.readyState === 'open') p.dc.send(s);
    }
  }

  // Un ami silencieux depuis longtemps est considéré parti.
  check() {
    const now = performance.now();
    for (const p of this.peers.values()) if (p.open && now - p.seen > 12000) this.drop(p);
  }

  drop(p) {
    if (!this.peers.has(p.id)) return;
    this.peers.delete(p.id);
    clearTimeout(p.timer);
    try { p.pc.close(); } catch { /* rien */ }
    if (p.open) this.h.onLeave(p);
  }

  kick(p) {
    this.send(p, { t: 'kick' });
    setTimeout(() => this.drop(p), 300);
  }

  close() {
    this.broadcast({ t: 'bye' });
    for (const p of this.peers.values()) { if (p.out) p.out.flush(); }
    setTimeout(() => {
      for (const p of [...this.peers.values()]) { clearTimeout(p.timer); try { p.pc.close(); } catch { /* rien */ } }
      this.peers.clear();
      if (this.chan) this.chan.close();
    }, 200);
  }
}

export class ClientLink {
  constructor(cfg, code, h) {
    this.cfg = cfg; this.code = code; this.h = h;
    this.id = rid();
    this.open = false;
    this.relay = false;
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.resolve = resolve; this.reject = reject;
      this.chan = new RealtimeChannel(this.cfg.ws, 'midas-' + this.code, (m) => this.onSignal(m));
      this.chan.open(this.cfg.key).then(() => {
        this.chan.send({ k: 'hello', from: this.id });
        // L'hôte répond vite s'il existe ; sinon le salon n'existe pas.
        this.helloT = setTimeout(() => this.fail('Salon introuvable'), 7000);
        this.retry = setInterval(() => { if (!this.gotOffer) this.chan.send({ k: 'hello', from: this.id }); }, 1500);
      }, () => this.fail('Serveur injoignable'));
    });
  }

  fail(why) {
    clearTimeout(this.helloT); clearInterval(this.retry);
    if (this.reject) { this.reject(new Error(why)); this.reject = null; this.resolve = null; }
    this.close(true);
  }

  ok() {
    clearTimeout(this.helloT); clearInterval(this.retry);
    this.open = true;
    this.lastSeen = performance.now();
    if (this.resolve) { this.resolve(); this.resolve = null; this.reject = null; }
  }

  async onSignal(m) {
    if (!m || m.to !== this.id) return;
    if (m.k === 'busy') { this.fail(m.why === 'playing' ? 'Partie déjà en cours' : 'Salon complet'); return; }
    if (m.k === 'offer') {
      if (this.gotOffer) return;
      this.gotOffer = true;
      clearTimeout(this.helloT);
      this.helloT = setTimeout(() => { if (!this.open) this.fail('Connexion impossible'); }, DIRECT_TIMEOUT + 6000);
      try {
        this.pc = makePc((c) => this.chan.send({ k: 'ice', from: this.id, to: 'host', c }));
      } catch { return; } // l'hôte basculera sur le relais
      this.pc.ondatachannel = (e) => {
        this.dc = e.channel;
        this.dc.onopen = () => { if (!this.relay) this.ok(); };
        this.dc.onmessage = (ev) => { this.lastSeen = performance.now(); this.h.onMessage(JSON.parse(ev.data)); };
        this.dc.onclose = () => { if (!this.relay && this.open) this.lost(); };
      };
      try {
        await this.pc.setRemoteDescription(m.sdp);
        const ans = await this.pc.createAnswer();
        await this.pc.setLocalDescription(ans);
      } catch { return; }
      this.chan.send({ k: 'answer', from: this.id, to: 'host', sdp: this.pc.localDescription.toJSON ? this.pc.localDescription.toJSON() : this.pc.localDescription });
    } else if (m.k === 'ice' && this.pc) this.pc.addIceCandidate(m.c).catch(() => {});
    else if (m.k === 'relay') {
      this.relay = true;
      this.out = new RelayOut(this.chan, this.id, 'host');
      try { this.pc && this.pc.close(); } catch { /* rien */ }
      this.ok();
    } else if (m.k === 'r') { this.lastSeen = performance.now(); m.m.forEach((x) => this.h.onMessage(x)); }
  }

  send(msg) {
    if (!this.open) return;
    if (this.relay) this.out.push(msg);
    else if (this.dc && this.dc.readyState === 'open') this.dc.send(JSON.stringify(msg));
  }

  check() { if (this.open && performance.now() - this.lastSeen > 12000) this.lost(); }

  lost() {
    if (!this.open) return;
    this.open = false;
    this.h.onClose && this.h.onClose();
    this.close(true);
  }

  close(silent = false) {
    if (!silent && this.open) { this.send({ t: 'bye' }); if (this.out) this.out.flush(); if (this.relay) this.chan.send({ k: 'bye', from: this.id, to: 'host' }); }
    this.open = false;
    clearTimeout(this.helloT); clearInterval(this.retry);
    setTimeout(() => { try { this.pc && this.pc.close(); } catch { /* rien */ } if (this.chan) this.chan.close(); }, 150);
  }
}
