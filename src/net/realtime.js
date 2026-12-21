// Petit client du canal temps réel Supabase (protocole Phoenix, JSON). Il ne
// sert qu'à la mise en relation des joueurs : offres WebRTC, et relais de
// secours si la connexion directe échoue.
export class RealtimeChannel {
  constructor(wsUrl, topic, onMessage) {
    this.wsUrl = wsUrl;
    this.topic = 'realtime:' + topic;
    this.onMessage = onMessage;
    this.ref = 1;
    this.joinRef = null;
    this.ready = false;
    this.queue = [];
    this.closed = false;
  }

  open(apiKey) {
    return new Promise((resolve, reject) => {
      let ws;
      try { ws = new WebSocket(this.wsUrl); } catch (e) { reject(e); return; }
      this.ws = ws;
      const fail = setTimeout(() => reject(new Error('timeout')), 9000);
      ws.onopen = () => {
        this.joinRef = String(this.ref++);
        ws.send(JSON.stringify({
          topic: this.topic, event: 'phx_join', ref: this.joinRef, join_ref: this.joinRef,
          payload: { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, private: false }, ...(apiKey.split('.').length === 3 ? { access_token: apiKey } : {}) },
        }));
      };
      ws.onmessage = (e) => {
        let m;
        try { m = JSON.parse(e.data); } catch { return; }
        if (m.event === 'phx_reply' && m.ref === this.joinRef) {
          if (m.payload && m.payload.status === 'ok') {
            clearTimeout(fail);
            this.ready = true;
            this.queue.forEach((q) => ws.send(q));
            this.queue = [];
            this.hb = setInterval(() => this.raw({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(this.ref++) }), 25000);
            resolve();
          } else { clearTimeout(fail); reject(new Error('join')); }
          return;
        }
        if (m.event === 'broadcast' && m.payload && m.payload.event === 'm') this.onMessage(m.payload.payload);
      };
      ws.onerror = () => { clearTimeout(fail); reject(new Error('ws')); };
      ws.onclose = () => { this.ready = false; clearInterval(this.hb); if (!this.closed && this.onClose) this.onClose(); };
    });
  }

  raw(obj) {
    const s = JSON.stringify(obj);
    if (this.ready && this.ws.readyState === 1) this.ws.send(s);
    else this.queue.push(s);
  }

  send(payload) {
    this.raw({ topic: this.topic, event: 'broadcast', ref: String(this.ref++), join_ref: this.joinRef, payload: { type: 'broadcast', event: 'm', payload } });
  }

  close() {
    this.closed = true;
    clearInterval(this.hb);
    try { this.ws && this.ws.close(); } catch { /* déjà fermé */ }
  }
}

// Adresse du serveur temps réel : réglage de test (?rt=ws://...) ou
// online-config.json posé à côté du jeu hébergé.
export async function realtimeConfig() {
  const p = new URLSearchParams(location.search);
  if (p.get('rt')) return { ws: p.get('rt'), key: 'test' };
  if (location.protocol === 'file:') return null;
  try {
    const res = await fetch('online-config.json', { cache: 'no-store' });
    if (!res.ok) return null;
    const c = await res.json();
    if (!c.url || !c.key) return null;
    return { ws: c.url.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(c.key) + '&vsn=1.0.0', key: c.key };
  } catch {
    return null;
  }
}
