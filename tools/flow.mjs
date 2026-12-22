// Test de déroulé : un combat de bots complet (3 manches) jusqu'au podium.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || '/tmp/mb-flow';
const q = process.argv[3] || '?demo=all&rounds=3&bots=1';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(() => { if (!localStorage.getItem('midas.onboarded')) localStorage.setItem('midas.onboarded', 'true'); });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + e.stack));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto('file://' + process.cwd() + '/dist/index.html' + q);
await page.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
await page.waitForTimeout(1500);
for (let i = 0; i < 40; i++) {
  const st = await page.evaluate(() => {
    const a = window.__midas; a.ff(10, 'confirm');
    const s = a.screen; const g = s.game;
    return { phase: s.phase, round: s.roundNo, game: g && g.meta.id, t: g && +g.time.toFixed(1), f: g && g.fighters.map((f) => (f.alive ? 'A' : 'x') + f.hp + '/' + f.score).join(' '), pts: s.points && [...s.points.entries()].join(' ') };
  });
  console.log(JSON.stringify(st));
  if (st.phase === 'podium') break;
}
await page.waitForTimeout(2500);
await page.screenshot({ path: out + '-podium.jpg', type: 'jpeg', quality: 70 });
console.log('ERRORS', errors.length ? errors.join('\n') : 'none');
await browser.close();
