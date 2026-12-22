// Gros plans d'animation : node tools/closeup.mjs sortie.jpg ID[:geste@temps[@angle]],...
// geste : idle, run, air, carry, stun, punch, win, lose
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, list] = process.argv.slice(2);
const shots = list.split(',').map((x) => { const [id, g = 'idle@1'] = x.split(':'), [k, t = 1, a = 0.35] = g.split('@'); return [id, k, Number(t), Number(a)]; });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 540, height: 640 } });
await page.addInitScript(() => localStorage.setItem('midas.onboarded', 'true'));
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.goto('file://' + process.cwd() + '/dist/index.html?demo=dalles&bots=0');
await page.waitForFunction(() => window.__midas && window.__midas.screen, null, { timeout: 60000 });
const data = await page.evaluate(async (shots) => {
  const a = window.__midas, r = a.stage.renderer; a.noRender = true;
  const W = 420, H = 500, cols = Math.min(6, shots.length), c = document.createElement('canvas'); c.width = W * cols; c.height = H * Math.ceil(shots.length / cols);
  const g = c.getContext('2d');
  shots.forEach(([id, k, t, ang], i) => {
    const S = { idle: () => ({}), run: () => ({ speed: 1 }), air: () => ({ air: 1 }), carry: () => ({ carry: 1 }), stun: () => ({ stun: 1 }), win: (u) => ({ victory: u }), lose: (u) => ({ defeat: u }), punch: (u) => ({ punch: u < 0.02 }) }[k];
    const n = Math.ceil(t * 60), def = a.dev.ROSTER.find((x) => x.id === id);
    for (let j = 0; j < n; j++) a.dev.renderClip(j === n - 1 ? r : null, a.stage.env, def, S(j / 60), 1 / 60, W, H, ang, j === 0);
    g.drawImage(r.domElement, (i % cols) * W, Math.floor(i / cols) * H, W, H); g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.fillText(`${id} ${k} ${t}`, (i % cols) * W + 8, Math.floor(i / cols) * H + 20);
  });
  return c.toDataURL('image/jpeg', 0.9).split(',')[1];
}, shots);
writeFileSync(out, Buffer.from(data, 'base64'));
await browser.close();
