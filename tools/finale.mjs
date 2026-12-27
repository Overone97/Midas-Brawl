// Test de la finale entre ex æquo : 2, 3 et 4 camps à égalité, finale nulle,
// joueur éliminé de la finale, équipes, option coupée, « Terminer le combat ».
// node tools/finale.mjs [préfixe des captures]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
let bad = 0;
const CASES = [
  { name: '2 à égalité', pts: [5, 5, 2, 1], finalists: 2 },
  { name: 'mêmes points, manches gagnées différentes', pts: [5, 5, 2, 1], wins: [2, 1, 0, 0], finalists: 2 },
  { name: '3 à égalité', pts: [5, 5, 5, 1], finalists: 3 },
  { name: '4 à égalité', pts: [3, 3, 3, 3], finalists: 4 },
  { name: 'joueur qualifié', q: '&human=1', pts: [5, 5, 2, 1], finalists: 2, shot: true },
  { name: 'joueur spectateur', q: '&human=1', pts: [1, 5, 5, 2], finalists: 2 },
  { name: '2 contre 2', q: '&teams=1', pts: [3, 3], finalists: 4 },
  { name: '3 à égalité puis 2', pts: [5, 5, 5, 1], finalists: 3, draw: 2, then: 2 },
  { name: 'finales toujours nulles', pts: [5, 5, 2, 1], finalists: 2, draw: 9, shared: true, rounds: 3 },
  { name: 'pas d\'égalité', pts: [6, 5, 2, 1], finalists: 0 },
  { name: 'option coupée', q: '&finale=0', pts: [5, 5, 2, 1], finalists: 0, shared: true },
  { name: 'Terminer le combat', pts: [5, 5, 2, 1], finalists: 0, stop: true, shared: true },
];
for (const c of CASES) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message + ' ' + e.stack));
  await page.addInitScript(() => localStorage.setItem('midas.onboarded', 'true'));
  await page.goto('file://' + process.cwd() + '/dist/index.html?demo=peinture&nomodels=1&rounds=1&bots=1' + (c.q || ''));
  await page.waitForFunction(() => window.__midas && window.__midas.screen && window.__midas.screen.game, null, { timeout: 60000 });
  // Écran de résultats de la dernière manche, avec le score voulu.
  const r = await page.evaluate((c) => {
    const a = window.__midas, s = a.screen;
    a.noRender = true;
    const until = (ok, max = 90) => { for (let i = 0; i < max * 10 && !ok(); i++) a.ff(0.1); };
    until(() => s.phase === 'end');
    [...s.points.keys()].forEach((t, i) => { s.points.set(t, c.pts[i]); s.wins.set(t, c.wins ? c.wins[i] : 0); });
    if (c.stop) { s.forceEnd(true); }
    until(() => s.phase === 'results');
    const hint = document.querySelector('.rr-next').textContent;
    s.continue();
    return { hint, phase: s.phase, finalists: s.sudden ? s.game.fighters.length : 0 };
  }, c);
  if (c.shot && out) {
    await page.evaluate(() => { window.__midas.noRender = false; });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: out + '-annonce.jpg', type: 'jpeg', quality: 80 });
    await page.evaluate(() => { window.__midas.noRender = true; });
  }
  const e = await page.evaluate((c) => {
    const a = window.__midas, s = a.screen;
    const until = (ok, max = 90) => { for (let i = 0; i < max * 10 && !ok(); i++) a.ff(0.1); };
    const sizes = [];
    let waited = null;
    while (s.phase !== 'podium' && sizes.length < 6) {
      const g = s.game, n = sizes.length;
      sizes.push(g.fighters.length);
      // Égalité forcée dans la finale entre les c.draw premiers.
      if (c.draw && (n === 0 || c.draw > 8)) g.rankScore = (f) => (g.fighters.indexOf(f) < c.draw ? 50 : 1);
      until(() => s.phase === 'results');
      waited = s.phase;
      if (waited !== 'results') break;
      s.continue();
    }
    until(() => s.phase === 'podium', 1);
    return { sizes, phase: s.phase, winners: new Set(s.podiumFighters.filter((f) => f.podiumStep === 0).map((f) => f.team)).size, pts: [...s.points.values()].join('/') };
  }, c);
  const shared = !!c.shared;
  const ok = !errors.length && r.finalists === c.finalists && e.phase === 'podium' && (e.winners > 1) === shared
    && (!c.then || e.sizes[1] === c.then) && (!c.rounds || e.sizes.length === c.rounds) && /finale/.test(r.hint) === !!c.finalists;
  if (!ok) bad++;
  console.log(ok ? 'OK   ' : 'ÉCHEC', c.name, JSON.stringify({ ...r, ...e }), errors.join('\n'));
  if (c.shot && out) {
    await page.evaluate(() => { window.__midas.noRender = false; });
    await page.waitForTimeout(3000);
    await page.screenshot({ path: out + '-podium.jpg', type: 'jpeg', quality: 80 });
  }
  await page.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
