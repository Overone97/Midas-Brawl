// Faux serveur temps réel (protocole Phoenix de Supabase, sous-ensemble) pour
// tester le jeu en ligne sans Internet : node tools/rt-mock.mjs [port]
import { WebSocketServer } from 'ws';

export function startMock(port = 4010, log = false) {
  const wss = new WebSocketServer({ port });
  const topics = new Map(); // topic -> Set(ws)
  let msgs = 0;
  wss.on('connection', (ws) => {
    ws.topics = new Set();
    ws.on('message', (data) => {
      let m;
      try { m = JSON.parse(data); } catch { return; }
      if (m.event === 'phx_join') {
        if (!topics.has(m.topic)) topics.set(m.topic, new Set());
        topics.get(m.topic).add(ws);
        ws.topics.add(m.topic);
        ws.send(JSON.stringify({ topic: m.topic, event: 'phx_reply', ref: m.ref, join_ref: m.join_ref, payload: { status: 'ok', response: {} } }));
      } else if (m.event === 'heartbeat') {
        ws.send(JSON.stringify({ topic: 'phoenix', event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: {} } }));
      } else if (m.event === 'broadcast') {
        msgs++;
        if (log) console.log('bc', JSON.stringify(m.payload.payload).slice(0, 90));
        for (const o of topics.get(m.topic) || []) if (o !== ws && o.readyState === 1) o.send(JSON.stringify({ topic: m.topic, event: 'broadcast', payload: m.payload }));
      }
    });
    ws.on('close', () => { for (const t of ws.topics) topics.get(t)?.delete(ws); });
  });
  return { wss, count: () => msgs, close: () => wss.close() };
}

if (process.argv[1] && process.argv[1].endsWith('rt-mock.mjs')) {
  startMock(Number(process.argv[2] || 4010), true);
  console.log('Faux serveur temps réel sur ws://127.0.0.1:' + (process.argv[2] || 4010));
}
