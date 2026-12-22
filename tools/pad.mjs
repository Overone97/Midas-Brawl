// Manette simulée : vérifie qu'une manette peut rejoindre, choisir et jouer.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(() => { if (!localStorage.getItem('midas.onboarded')) localStorage.setItem('midas.onboarded', 'true'); });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  const pad = { index: 0, id: 'Fake pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  window.__pad = pad;
  navigator.getGamepads = () => [pad, null, null, null];
});
await page.goto('file://' + process.cwd() + '/dist/index.html');
await page.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
await page.waitForTimeout(1200);
const who = () => page.evaluate(() => window.__midas.screen.constructor.name);
const press = async (b, wait = 300) => {
  console.log('before', b, await who(), await page.evaluate(() => JSON.stringify((window.__midas.screen.slots||[]).map(s=>[s.dev,s.char,s.ready]))));
  await page.evaluate((b) => { window.__pad.buttons[b] = { pressed: true, value: 1 }; }, b);
  await page.waitForTimeout(450);
  await page.evaluate((b) => { window.__pad.buttons[b] = { pressed: false, value: 0 }; }, b);
  await page.waitForTimeout(wait);
};
await press(0, 900); // titre
await press(0, 1200); // Combat libre
await press(0, 400); // rejoindre
await press(15); // droite
await press(0, 400); // prêt
await press(0, 1200); // continuer
await press(12); // haut -> "Lancer"
await press(0, 1500);
const st = await page.evaluate(() => { const s = window.__midas.screen; return { phase: s.phase, f: s.fighters && s.fighters.map((f) => f.label + ':' + f.def.id + ':' + f.dev) }; });
console.log(JSON.stringify(st));
// Joue : stick vers la droite pendant la manche
await page.evaluate(() => { window.__midas.ff(4.5); window.__pad.axes[0] = 1; });
await page.waitForTimeout(300);
const pos = await page.evaluate(() => { const a = window.__midas; const f = a.screen.fighters[0]; const x0 = f.x; a.ff(0.5); return [x0, f.x]; });
console.log('J1 x', pos);
console.log('ERRORS', errors.length ? errors.join('\n') : 'none');
await browser.close();
