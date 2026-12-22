// Captures de chaque mini-jeu à quelques moments clés (avance rapide sans rendu).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || '/tmp/mb-g';
const games = (process.argv[3] || 'dalles,caisses,coffres').split(',');
const steps = (process.argv[4] || '6,14').split(',').map(Number);
const vp = (process.argv[5] || '1280x720').split('x').map(Number);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: vp[0], height: vp[1] } });
await page.addInitScript(() => { if (!localStorage.getItem('midas.onboarded')) localStorage.setItem('midas.onboarded', 'true'); });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
for (const g of games) {
  await page.goto('file://' + process.cwd() + '/dist/index.html?demo=' + g + '&bots=2');
  await page.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
  await page.waitForTimeout(800);
  let prev = 0;
  for (const t of steps) {
    await page.evaluate((d) => window.__midas.ff(d), t - prev);
    prev = t;
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}-${g}-${t}.jpg`, type: 'jpeg', quality: 72 });
  }
}
console.log('ERRORS', errors.length ? errors.join('\n') : 'none');
await browser.close();
