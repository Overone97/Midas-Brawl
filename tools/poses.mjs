// Planche d'animation d'un perso : une ligne par geste, une image tous les N ms.
// node tools/poses.mjs ID sortie.jpg [angle]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [id, out, ang = '0.5'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1265 } });
await page.addInitScript(() => localStorage.setItem('midas.onboarded', 'true'));
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.goto('file://' + process.cwd() + '/dist/index.html?demo=dalles&bots=0');
await page.waitForFunction(() => window.__midas && window.__midas.screen, null, { timeout: 60000 });
await page.evaluate(([id, ang]) => {
  const a = window.__midas; a.noRender = true; document.getElementById('ui').style.display = 'none';
  a.dev.renderPoses(a.stage.renderer, a.stage.env, a.dev.ROSTER.find((r) => r.id === id), Number(ang));
}, [id, ang]);
await page.waitForTimeout(150);
await page.screenshot({ path: out, type: 'jpeg', quality: 88 });
await browser.close();
