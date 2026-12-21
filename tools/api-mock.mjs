// Faux serveur du classement en ligne (mêmes règles que la migration
// orbiluce 008_midas_brawl.sql) pour tester sans Internet.
import http from 'node:http';

export function startApiMock(port = 4020) {
  const players = new Map(); // secret -> joueur
  const floor = (p) => (p >= 2100 ? 2100 : p >= 1800 ? 1800 : p >= 1500 ? 1500 : Math.floor(p / 100) * 100);
  const view = (r) => ({ code: r.code, name: r.name, pts: r.pts, played: r.played, wins: r.wins, pos: [...players.values()].filter((o) => o.pts > r.pts).length + 1, total: [...players.values()].filter((o) => o.played > 0).length });
  const fns = {
    midas_join({ p_secret, p_code, p_name, p_pts }) {
      const r = players.get(p_secret);
      if (r) { r.name = p_name || 'Aventurier'; return view(r); }
      if ([...players.values()].some((o) => o.code === p_code)) return { error: 'code_pris' };
      const n = { code: p_code, name: p_name || 'Aventurier', pts: Math.min(300, Math.max(0, p_pts | 0)), played: 0, wins: 0, guard: false, last: 0 };
      players.set(p_secret, n);
      return view(n);
    },
    midas_result({ p_secret, p_place }) {
      const r = players.get(p_secret);
      if (!r) throw new Error('inconnu');
      const base = [32, 14, -8, -18][p_place - 1];
      const old = r.pts;
      let d = Math.round(base > 0 ? base * (old < 300 ? 1.25 : old < 1500 ? 1 : 0.85) : base * (old < 300 ? 0.6 : old < 1500 ? 1 : 1.2));
      let nxt = Math.max(0, old + d);
      if (d < 0 && r.guard) nxt = Math.max(nxt, floor(old));
      r.guard = floor(nxt) > floor(old);
      r.pts = nxt; r.played++; if (p_place === 1) r.wins++;
      return { ...view(r), delta: nxt - old };
    },
    midas_top() {
      const l = [...players.values()].filter((p) => p.played > 0).sort((a, b) => b.pts - a.pts);
      return l.map((p) => ({ pos: l.filter((o) => o.pts > p.pts).length + 1, name: p.name, pts: p.pts, played: p.played, wins: p.wins }));
    },
  };
  let calls = 0;
  const srv = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'apikey, content-type, authorization');
    if (req.method === 'OPTIONS') { res.end(); return; }
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const fn = (req.url.match(/rpc\/(\w+)/) || [])[1];
      try {
        calls++;
        const out = fns[fn](JSON.parse(body || '{}'));
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(out));
      } catch (e) { res.statusCode = 400; res.end(JSON.stringify({ message: e.message })); }
    });
  });
  srv.listen(port);
  // Deux vrais joueurs déjà présents.
  fns.midas_join({ p_secret: 'x1', p_code: 'AAAAA1', p_name: 'Zoé', p_pts: 250 }); players.get('x1').played = 3;
  fns.midas_join({ p_secret: 'x2', p_code: 'AAAAA2', p_name: 'Malik', p_pts: 90 }); players.get('x2').played = 1;
  return { close: () => srv.close(), calls: () => calls, players };
}
