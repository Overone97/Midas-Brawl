// Les trois jeux de mémoire et de souffle, joués avec de vrais appuis clavier.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
let bad = 0;
const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok ' : 'KO ', n, x); };
// Horloge pilotée : une image = 1/60 s, sans rendu, pour ne pas dépendre de la machine.
const open = async (id, variant = 0) => {
  const p = await browser.newPage({ viewport: { width: 640, height: 360 } });
  p.on('pageerror', (e) => ok('erreur ' + e.message, false));
  await p.addInitScript(() => { localStorage.setItem('midas.onboarded', 'true'); let q = [], t = 0; window.requestAnimationFrame = (f) => q.push(f); window.__tick = (n) => { for (let i = 0; i < n; i++) { t += 1000 / 60; const l = q; q = []; l.forEach((f) => f(t)); } }; });
  await p.goto(`file://${process.cwd()}/dist/index.html?demo=${id}&human=1&nomodels=1&bots=1&variant=${variant}`);
  await p.waitForFunction(() => window.__midas?.screen?.game, null, { timeout: 60000 });
  p.tick = (n) => p.evaluate((n) => window.__tick(n), n);
  p.g = (f) => p.evaluate('((g, f) => (' + f + '))(window.__midas.screen.game, window.__midas.screen.fighters[0])');
  p.until = async (c, max = 1500) => { for (let i = 0; i < max; i++) { if (await p.g(c)) return true; await p.tick(2); } return false; };
  p.tap = async (k, hold = 4) => { await p.keyboard.down(k); await p.tick(hold); await p.keyboard.up(k); await p.tick(hold); };
  await p.evaluate(() => { window.__midas.noRender = true; });
  await p.tick(70); await p.tap('Space');
  ok(id + ' : la manche démarre', await p.until("g.state === 'play'"));
  return p;
};
const danse = async (variant) => {
  const p = await open('danse', variant), K = ['KeyA', 'KeyG', 'KeyD', 'Space'], tag = variant ? 'danse corsée' : 'danse';
  for (let t = 0; t < 3; t++) {
    await p.until(`g.turn === ${t} && g.phase === 'copy'`);
    for (const k of await p.g('g.seq.slice(0, g.len)')) await p.tap(K[k]);
    ok(`${tag} : tour ${t + 1} réussi`, await p.g(`f.score === ${t + 1} && f.lives === 2`));
  }
  await p.until("g.turn === 3 && g.phase === 'copy'");
  await p.tap(K[(await p.g('g.seq[0]')) === 0 ? 2 : 0]);
  ok(tag + ' : erreur = en or, une vie de moins', await p.g('f.out && f.lives === 1 && f.alive'));
  await p.until("g.turn === 4 && g.phase === 'copy'");
  ok(tag + ' : de retour au tour suivant', await p.g('!f.out && f.alive'));
  ok(tag + ' : ne rien faire élimine', (await p.until('!f.alive')) );
};
const vole = async () => {
  const p = await open('vole');
  for (let r = 0; r < 2; r++) {
    await p.until(`g.roundN === ${r} && g.phase === 'answer'`);
    ok('vole : la bonne image n\'est plus sur l\'étagère, les pièges non plus', await p.g('g.shelfItems.length === g.cfg.n - 1 && g.choices.every((c, i) => i === g.good || !g.items.some((q) => q.shape === c.shape && q.color === c.color))'));
    const go = await p.g('[g.pads[g.good].x - f.x, 0.9 - f.z]');
    const kx = go[0] < 0 ? 'KeyA' : 'KeyD', kz = go[1] < 0 ? 'KeyW' : 'KeyS';
    await p.keyboard.down(kz); await p.until('Math.abs(f.z - 0.9) < 0.3', 60); await p.keyboard.up(kz);
    await p.keyboard.down(kx); await p.until('Math.abs(f.x - g.pads[g.good].x) < 0.5', 90); await p.keyboard.up(kx);
    await p.until("g.phase === 'reveal'");
    ok(`vole : tour ${r + 1} gagné au clavier`, await p.g(`f.score >= ${2 * (r + 1)}`), await p.g('f.score'));
  }
};
const dragon = async () => {
  const p = await open('dragon');
  for (let i = 0; i < 30; i++) await p.tap('Space', 6);
  const air = await p.g('f.air');
  ok('dragon : 30 appuis à 5 par seconde gonflent', air > 24 && air <= 30.5, air.toFixed(1));
  await p.until('f.burstT > 0', 1); for (let i = 0; i < 40 && !(await p.g('f.bursts')); i++) await p.tap('Space', 6);
  ok('dragon : trop gonflé, il éclate', await p.g('f.bursts === 1 && f.air === 0'));
  ok('dragon : la manche finit au temps', await p.until("g.state === 'end'"), await p.g('g.time.toFixed(1)'));
};
await Promise.all([danse(0), danse(1), vole(), dragon()]);
await browser.close();
console.log('KO :', bad);
process.exit(bad ? 1 : 0);
