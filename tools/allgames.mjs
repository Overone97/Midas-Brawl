// Joue une manche de bots de chaque mini-jeu en avance rapide et résume.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const ids = (process.argv[2] || 'dalles,ring,banquise,caisses,bombes,balles,coffres,peinture,pluie,course,memoire,reflexe').split(',');
const bots = process.argv[3] || '1';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.addInitScript(() => { if (!localStorage.getItem('midas.onboarded')) localStorage.setItem('midas.onboarded', 'true'); });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
for (const id of ids) {
  await page.goto('file://' + process.cwd() + '/dist/index.html?demo=' + id + '&bots=' + bots);
  await page.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => {
    const a = window.__midas; const log = [];
    for (let k = 0; k < 30; k++) {
      a.ff(5);
      const s = a.screen, g = s.game;
      log.push(Math.round(g.time) + ':' + g.fighters.map((f) => (f.alive ? '' : 'x') + Math.round(g.rankScore(f))).join('/'));
      if (s.phase === 'results') break;
    }
    const s = a.screen;
    return { phase: s.phase, end: s.game.endReason, t: s.game.time.toFixed(0), places: s.game.result && s.game.result.sides.map((x) => x.place).join(''), log: log.join(' ') };
  });
  console.log(id.padEnd(9), JSON.stringify(r));
}
console.log('ERRORS', errors.length ? errors.slice(0, 10).join('\n') : 'none');
await browser.close();
