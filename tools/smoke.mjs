// Test de fumée : ouvre le jeu dans Chromium, lance des parties de bots,
// relève les erreurs de console et prend des captures.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync } from 'node:fs';
const out = process.argv[2] || '/tmp/mb-shots';
mkdirSync(out, { recursive: true });
const url = 'file://' + process.cwd() + '/dist/index.html';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(() => { if (!localStorage.getItem('midas.onboarded')) localStorage.setItem('midas.onboarded', 'true'); });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
const scenarios = (process.argv[3] || 'title,dalles,caisses,coffres').split(',');
for (const sc of scenarios) {
  const q = sc === 'title' ? '' : '?demo=' + sc + '&bots=2';
  await page.goto(url + q);
  await page.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
  const times = sc === 'title' ? [2500] : [2000, 7000, 14000, 24000];
  let prev = 0;
  for (const t of times) {
    await page.waitForTimeout(t - prev);
    prev = t;
    await page.screenshot({ path: `${out}/${sc}-${t}.jpg`, quality: 70, type: 'jpeg' });
  }
  const st = await page.evaluate(() => { const s = window.__midas.screen; const g = s.game; return { phase: s.phase, t: g && g.time.toFixed(1), alive: g && g.fighters.map((f) => f.alive + ':' + f.hp + ':' + f.score) }; }).catch((e) => String(e));
  console.log(sc, JSON.stringify(st));
}
console.log('ERRORS', errors.length ? errors.slice(0, 20).join('\n') : 'none');
await browser.close();
