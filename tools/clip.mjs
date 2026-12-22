// Film des animations d'un perso. node tools/clip.mjs ID dossier [autre.bin]
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [id, dir, alt] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 540, height: 640 } });
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.addInitScript((b) => {
  localStorage.setItem('midas.onboarded', 'true');
  if (b) { const f = window.fetch; window.fetch = (u, o) => (String(u).includes(b.id + '.bin') ? Promise.resolve(new Response(Uint8Array.from(atob(b.data), (c) => c.charCodeAt(0)))) : f(u, o)); }
}, alt ? { id, data: readFileSync(alt).toString('base64') } : null);
await page.goto('file://' + process.cwd() + '/dist/index.html?demo=dalles&bots=0');
await page.waitForFunction(() => window.__midas && window.__midas.screen, null, { timeout: 60000 });
await page.evaluate(() => { window.__midas.noRender = true; });
const F = 25, N = 13 * F;
for (let i = 0; i < N; i += 25) {
  const imgs = await page.evaluate(([id, i, F, N]) => {
    const a = window.__midas, r = a.stage.renderer, def = a.dev.ROSTER.find((x) => x.id === id), out = [];
    for (let k = i; k < Math.min(N, i + 25); k++) {
      const t = k / F; let s = {};
      if (t >= 2.5 && t < 5) s = { speed: 1 };
      else if (t >= 5 && t < 6) s = { air: 1, y: Math.sin((t - 5) * Math.PI) * 0.35 };
      else if (t >= 6.2 && t < 7.4) s = { punch: k === Math.round(6.3 * F) || k === Math.round(6.8 * F) };
      else if (t >= 7.4 && t < 10.6) s = { victory: t - 7.4 };
      else if (t >= 10.6) s = { defeat: t - 10.6 };
      a.dev.renderClip(r, a.stage.env, def, s, 1 / F, 540, 640);
      out.push(r.domElement.toDataURL('image/jpeg', 0.9).split(',')[1]);
    }
    return out;
  }, [id, i, F, N]);
  imgs.forEach((b, k) => writeFileSync(`${dir}/${String(i + k).padStart(4, '0')}.jpg`, Buffer.from(b, 'base64')));
}
await browser.close();
