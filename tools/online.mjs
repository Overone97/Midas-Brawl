// Test du jeu en ligne : un hôte et un ami dans deux navigateurs séparés,
// reliés par le faux serveur temps réel. Salon, partie complète, retour au
// salon, puis départ de l'ami.
import { createRequire } from 'node:module';
import { startMock } from './rt-mock.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const relay = process.argv.includes('--relay');
const PORT = Number(process.env.PORT_RT || 4010);
const mock = startMock(PORT);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', '--disable-features=WebRtcHideLocalIpsWithMdns', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const mk = async (name) => {
  const ctx = await browser.newContext({ viewport: { width: 480, height: 270 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => { if (!localStorage.getItem('midas.onboarded')) localStorage.setItem('midas.onboarded', 'true'); });
  page.on('pageerror', (e) => errors.push(name + ': ' + e.message));
  page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') errors.push(name + ' console: ' + m.text()); });
  if (relay) await page.addInitScript(() => { const R = window.RTCPeerConnection; window.RTCPeerConnection = class extends R { addIceCandidate() { return Promise.resolve(); } }; });
  return page;
};
const base = 'file://' + process.cwd() + '/dist/index.html?rt=ws://127.0.0.1:' + PORT + (process.env.MODELS ? '' : '&nomodels=1');
const host = await mk('hôte');
const guest = await mk('ami');
const wait = async (page, fn, what, ms = 30000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await page.evaluate(fn)) return true; await page.waitForTimeout(250); }
  throw new Error('attente trop longue : ' + what);
};
const log = (...a) => console.log(...a);
try {
  await host.goto(base);
  await host.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
  await host.waitForTimeout(500);
  await host.evaluate(() => { const a = window.__midas; a.go(a.screens.onlineMenu()); });
  await host.waitForTimeout(300);
  await host.evaluate(() => window.__midas.screen.create());
  await wait(host, () => window.__midas.net && window.__midas.net.code, 'salon créé');
  const code = await host.evaluate(() => window.__midas.net.code);
  log('salon', code);
  await guest.goto(base + '&salon=' + code.toLowerCase());
  await guest.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
  await wait(guest, () => window.__midas.net && window.__midas.net.myIdx > 0 && window.__midas.net.lobby.code, 'ami connecté', relay ? 40000 : 40000);
  log('ami connecté, mode', await host.evaluate(() => [...window.__midas.net.link.peers.values()].map((p) => (p.relay ? 'relais' : 'direct')).join(',')));
  // Chacun rejoint et se dit prêt au clavier.
  for (const p of [host, guest]) { await p.keyboard.press('Space'); await p.waitForTimeout(400); }
  await guest.keyboard.press('KeyD'); await guest.waitForTimeout(400);
  for (const p of [host, guest]) { await p.keyboard.press('Space'); await p.waitForTimeout(400); }
  await wait(host, () => window.__midas.net.lobby.slots.filter((s) => s && s.ready).length === 2, 'deux joueurs prêts');
  const slots = await guest.evaluate(() => window.__midas.net.lobby.slots.map((s) => s && s.owner + ':' + s.charId + (s.ready ? '✓' : '')).join(' '));
  log('salon vu par l\'ami :', slots);
  // L'hôte choisit Mémoire du Roi (court) puis lance avec le clavier.
  await host.evaluate((G) => { const s = window.__midas.net; s.lobby.cfg.game = 1 + G; s.lobby.cfg.rounds = 0; s.lobby.cfg.chaos = 1; s.pushLobby(); }, Number(process.env.JEU || 10)); // JEU : rang dans GAMES
  if (process.argv.includes('--trace')) for (const p of [host, guest]) await p.evaluate(() => { window.__rngTrace = []; });
  for (let i = 0; i < 8; i++) { await host.keyboard.press('KeyS'); await host.waitForTimeout(400); }
  log('menu de l\'hôte sur :', await host.evaluate(() => window.__midas.screen.menu.current.label));
  await host.keyboard.press('Space');
  await wait(guest, () => window.__midas.net.mode === 'match' && window.__midas.screen.game, 'partie lancée chez l\'ami');
  log('partie lancée :', await guest.evaluate(() => window.__midas.screen.game.meta.name), 'hasard après création', await host.evaluate(() => window.__midas.net.startState), await guest.evaluate(() => window.__midas.net.startState));
  if (process.argv.includes('--trace')) {
    const hook = () => { const n = window.__midas.net; window.__tr = []; const o = n.applyFrame.bind(n); n.applyFrame = (fr) => { o(fr); const fs = window.__midas.screen.fighters || []; window.__tr.push([n.frame, n.rng.state, fs.map((f) => f.x.toFixed(4) + ',' + f.z.toFixed(4) + ',' + f.y.toFixed(4)).join(' '), window.__midas.screen.phase]); }; };
    const ta = await host.evaluate(() => window.__rngTrace.slice(0, 400)); const tb = await guest.evaluate(() => window.__rngTrace.slice(0, 400));
    log('appels au hasard', ta.length, tb.length); for (let i = 0; i < Math.max(ta.length, tb.length); i++) if (ta[i] !== tb[i]) { log('premier écart', i, '\n  H', ta[i], '\n  A', tb[i]); break; }
    await host.evaluate(hook); await guest.evaluate(hook);
    await host.waitForTimeout(8000);
    const a = await host.evaluate(() => window.__tr); const b = await guest.evaluate(() => window.__tr);
    const mb = new Map(b.map((r) => [r[0], r]));
    let shown = 0;
    for (const r of a) { const o = mb.get(r[0]); if (o && (o[1] !== r[1] || o[2] !== r[2])) { log('DIFF', JSON.stringify(r), '\n    ', JSON.stringify(o)); if (++shown > 3) break; } }
    log('trace', a.length, b.length, shown ? 'divergence' : 'identique');
  }
  // L'ami se déplace pendant la manche.
  // Explications : la manche attend que les deux joueurs aient validé.
  for (const p of [host, guest]) await wait(p, () => window.__midas.screen.phase === 'intro' && window.__midas.screen.phaseT > 1, 'explications', 40000);
  await guest.keyboard.press('Space');
  await wait(host, () => window.__midas.screen.ready.size === 1, 'l\'hôte voit l\'ami prêt', 10000);
  await host.waitForTimeout(3000);
  log('un seul prêt, la manche attend :', await host.evaluate(() => window.__midas.screen.phase), await guest.evaluate(() => window.__midas.screen.phase));
  await host.keyboard.press('Space');
  await wait(guest, () => window.__midas.screen.phase === 'play', 'manche en cours', 40000);
  await guest.keyboard.down('KeyD'); await guest.waitForTimeout(1500); await guest.keyboard.up('KeyD');
  log('roue du chaos :', await host.evaluate(() => window.__midas.screen.chaos && window.__midas.screen.chaos.id), await guest.evaluate(() => window.__midas.screen.chaos && window.__midas.screen.chaos.id));
  await guest.keyboard.press('Digit3'); await guest.waitForTimeout(600);
  log('emote de l\'ami vue chez l\'hôte :', await host.evaluate(() => window.__midas.screen.emotes.list.map((e) => e.f.slot + ':' + e.id).join(',')), 'chez l\'ami :', await guest.evaluate(() => window.__midas.screen.emotes.list.map((e) => e.f.slot + ':' + e.id).join(',')));
  const snap = async (p) => p.evaluate(() => { const a = window.__midas; const f = a.screen.fighters[1]; return { frame: a.net.frame, x: +f.x.toFixed(3), z: +f.z.toFixed(3), q: a.net.queue ? a.net.queue.length : 0 }; });
  log('hôte', JSON.stringify(await snap(host)), 'ami', JSON.stringify(await snap(guest)));
  // L'hôte force la fin de la manche (menu de l'hôte) : elle doit finir des deux côtés.
  await host.evaluate(() => window.__midas.net.hostCommand('end'));
  log('hôte : « Finir la manche maintenant »');
  await wait(guest, () => ['end', 'results', 'podium'].includes(window.__midas.screen.phase), 'fin forcée chez l\'ami', 15000);
  await wait(host, () => ['results', 'podium'].includes(window.__midas.screen.phase), 'fin de manche', 90000);
  await host.waitForTimeout(1500);
  // Même état des deux côtés à une image donnée : on compare les empreintes.
  const hs = await host.evaluate(() => ({ desync: window.__midas.net.desync, frame: window.__midas.net.frame, pts: [...window.__midas.screen.points.values()].join('/') }));
  const gs = await guest.evaluate(() => ({ frame: window.__midas.net.frame, pts: [...window.__midas.screen.points.values()].join('/') }));
  log('fin de manche hôte', JSON.stringify(hs), 'ami', JSON.stringify(gs));
  // Résultats -> podium -> retour au salon (validé par l'ami).
  await wait(guest, () => window.__midas.screen.phase === 'results' && window.__midas.screen.phaseT > 1, 'résultats', 20000).catch(() => {});
  // Égalité forcée en tête entre l'ami et un bot : finale à deux, l'hôte regarde.
  for (const p of [host, guest]) await p.evaluate(() => { const s = window.__midas.screen; [...s.points.keys()].forEach((t, i) => s.points.set(t, [0, 9, 9, 1][i])); });
  await guest.keyboard.press('Space');
  for (const p of [host, guest]) await wait(p, () => window.__midas.screen.sudden && window.__midas.screen.phase === 'intro' && window.__midas.screen.phaseT > 1, 'annonce de la finale', 40000);
  await guest.keyboard.press('Space');
  for (const p of [host, guest]) await wait(p, () => window.__midas.screen.phase === 'results' && window.__midas.screen.phaseT > 1, 'fin de la finale', 120000);
  const fin = (p) => p.evaluate(() => { const s = window.__midas.screen; return [s.game.fighters.map((f) => f.slot + ':' + s.game.rankScore(f)).join(' '), [...s.points.values()].join('/'), window.__midas.net.desync].join(' | '); });
  const [fh, fg] = [await fin(host), await fin(guest)];
  log('finale hôte', fh, 'ami', fg);
  if (fh !== fg) throw new Error('finale désynchronisée');
  for (const p of [host, guest]) await p.evaluate(() => { window.__midas.screen.suddenN = 9; });
  await guest.keyboard.press('Space');
  await wait(guest, () => window.__midas.screen.phase === 'podium' && window.__midas.screen.phaseT > 2, 'podium', 70000);
  await guest.keyboard.press('Space');
  await wait(host, () => window.__midas.net && window.__midas.net.mode === 'lobby' && window.__midas.screen.s, 'retour au salon (hôte)', 20000);
  await wait(guest, () => window.__midas.net && window.__midas.net.mode === 'lobby' && window.__midas.screen.s, 'retour au salon (ami)', 20000);
  log('retour au salon OK');
  // L'ami quitte : sa place se libère chez l'hôte.
  await guest.keyboard.press('Escape');
  await wait(host, () => window.__midas.net.lobby.slots.filter(Boolean).length === 1, 'départ de l\'ami', 20000);
  log('départ de l\'ami OK');
  log('messages via le serveur temps réel :', mock.count());
} catch (e) {
  log('ÉCHEC', e.message);
  for (const p of [host, guest]) log(await p.evaluate(() => { const a = window.__midas; return JSON.stringify({ mode: a.net && a.net.mode, phase: a.screen.phase, t: a.screen.phaseT, frame: a.net && a.net.frame }); }).catch((x) => 'err ' + x.message));
  await host.screenshot({ path: '/tmp/mb-online-host.jpg' });
  await guest.screenshot({ path: '/tmp/mb-online-guest.jpg' });
}
console.log('ERRORS', errors.length ? errors.filter((e) => !e.includes('GPU stall') && !e.includes('ERR_FILE_NOT_FOUND')).slice(0, 12).join('\n') : 'none');
await browser.close();
mock.close();
