// Galerie des personnages : chaque aventurier vu de face, de trois quarts,
// de profil et de dos, en gros plan (rendu du jeu, lumière du jeu).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || '/tmp/mb-chars';
const only = process.argv[3] ? process.argv[3].split(',') : null;
// 4e argument facultatif : pose à tester, ex. '{"speed":1}' (course), '{"air":1}', '{"victory":0.5}', '{"gold":1}'.
const state = process.argv[4] ? JSON.parse(process.argv[4]) : null;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 400 } });
await page.addInitScript(() => { if (!localStorage.getItem('midas.onboarded')) localStorage.setItem('midas.onboarded', 'true'); });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('file://' + process.cwd() + '/dist/index.html?demo=dalles&bots=0');
await page.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
await page.waitForFunction(() => window.__midas && window.__midas.screen, null, { timeout: 60000 });
await page.waitForTimeout(500);
const ids = await page.evaluate(() => window.__midas.dev.ROSTER.map((r) => r.id));
for (const id of ids) {
  if (only && !only.includes(id)) continue;
  await page.evaluate(([id, state]) => {
    const a = window.__midas;
    a.noRender = true;
    document.getElementById('ui').style.display = 'none';
    a.dev.renderTurnaround(a.stage.renderer, a.stage.env, a.dev.ROSTER.find((r) => r.id === id), 1200, 400, state);
  }, [id, state]);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}-${id}.jpg`, type: 'jpeg', quality: 85 });
}
console.log('ERRORS', errors.length ? errors.join('\n') : 'none');
await browser.close();
