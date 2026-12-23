// Cabine d'essayage : node tools/wardrobe.mjs sortie.jpg id:tenue[+chapeau][@angle],... [colonnes] [options JSON]
// Raccourcis : couleurs:ID (toutes ses couleurs), chapeaux:ID (tous les chapeaux), chapeau:NOM (sur tous les persos).
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, list, cols = '5', opts = '{}'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 540, height: 640 } });
await page.addInitScript(() => localStorage.setItem('midas.onboarded', 'true'));
page.on('pageerror', (e) => console.log('ERR', e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.text().slice(0, 1500)); });
await page.goto('file://' + process.cwd() + '/dist/index.html?demo=dalles&bots=0');
await page.waitForFunction(() => window.__midas && window.__midas.screen, null, { timeout: 60000 });
const data = await page.evaluate(async ([list, cols, opts]) => {
  const a = window.__midas, r = a.stage.renderer, D = a.dev; a.noRender = true;
  const items = list.split(',').flatMap((x) => {
    const [k, v = 'base'] = x.split(':');
    if (k === 'couleurs') return D.SKINS.filter((s) => !s.char || s.char === v).map((s) => [v, s.id]);
    if (k === 'propres') return ['base', ...D.SKINS.filter((s) => s.char === v).map((s) => s.id)].map((s) => [v, s]);
    if (k === 'chapeaux') return D.HATS.map((h) => [v, 'base+' + h.id]);
    if (k === 'chapeau') return D.ROSTER.map((c) => [c.id, 'base+' + v]);
    if (k === 'tenue') return D.ROSTER.map((c) => [c.id, v]);
    const [o, ang = '0.35'] = v.split('@');
    return [[k, o, Number(ang)]];
  });
  const draw = () => D.renderWardrobe(r, a.stage.env, D.ROSTER, items, { cols, ...opts });
  draw();
  while (!D.masksReady()) await new Promise((f) => setTimeout(f, 50));
  await new Promise((f) => setTimeout(f, 50));
  draw();
  return r.domElement.toDataURL('image/jpeg', 0.9).split(',')[1];
}, [list, Number(cols), JSON.parse(opts)]);
writeFileSync(out, Buffer.from(data, 'base64'));
await browser.close();
