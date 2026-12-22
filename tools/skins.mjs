// Galerie des tenues : la Boutique habille les 8 aventuriers de la tenue survolée.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || '/tmp/mb-skin';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.addInitScript(() => { if (!localStorage.getItem('midas.onboarded')) localStorage.setItem('midas.onboarded', 'true'); });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('file://' + process.cwd() + '/dist/index.html');
await page.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
await page.waitForTimeout(400);
await page.evaluate(() => { const a = window.__midas; a.go(a.screens.shop()); document.querySelector('.shop .mm-left').style.display = 'none'; });
for (let i = 0; i < 8; i++) {
  await page.evaluate((i) => { const s = window.__midas.screen; s.menu.index = i; s.menu.render(); for (const m of window.__midas.lobby.models) m.vt = 0; }, i);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}-${i}.jpg`, type: 'jpeg', quality: 80, clip: { x: 130, y: 120, width: 700, height: 330 } });
}
console.log('ERRORS', errors.length ? errors.join('\n') : 'none');
await browser.close();
