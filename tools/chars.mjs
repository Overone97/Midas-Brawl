// Galerie des personnages : chaque aventurier vu de face, de trois quarts,
// de profil et de dos, en gros plan (rendu du jeu, lumière du jeu).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || '/tmp/mb-chars';
const only = process.argv[3] ? process.argv[3].split(',') : null;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 400 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('file://' + process.cwd() + '/dist/index.html?demo=dalles&bots=0');
await page.waitForTimeout(800);
const ids = await page.evaluate(() => window.__midas.dev.ROSTER.map((r) => r.id));
for (const id of ids) {
  if (only && !only.includes(id)) continue;
  await page.evaluate((id) => {
    const a = window.__midas;
    a.noRender = true;
    document.getElementById('ui').style.display = 'none';
    a.dev.renderTurnaround(a.stage.renderer, a.stage.env, a.dev.ROSTER.find((r) => r.id === id));
  }, id);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}-${id}.jpg`, type: 'jpeg', quality: 85 });
}
console.log('ERRORS', errors.length ? errors.join('\n') : 'none');
await browser.close();
