// Joueur 1 au clavier (kb1) contre 3 bots : vérifie que les appuis réels
// comptent bien (mât de cocagne, traîneau, comptage).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.addInitScript(() => { if (!localStorage.getItem('midas.onboarded')) localStorage.setItem('midas.onboarded', 'true'); });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const open = async (id) => {
  await page.goto('file://' + process.cwd() + '/dist/index.html?demo=' + id + '&bots=1&human=1');
  await page.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__midas.ff(5.5));
};
const game = () => page.evaluate(() => { const g = window.__midas.screen.game; const f = g.fighters[0]; return { state: g.state, phase: g.phase, h: f.h, score: f.score, guess: f.guess, locked: f.locked, last: f.last, x: f.x }; });

await open('grimpe');
for (let i = 0; i < 2; i++) await page.waitForTimeout(700);
for (let i = 0; i < 40; i++) { await page.keyboard.press(i % 2 ? 'ShiftLeft' : 'Space'); await page.waitForTimeout(40); }
console.log('grimpe après 40 appuis alternés', JSON.stringify(await game()));

await open('traineau');
await page.waitForTimeout(1600);
console.log('traineau avant frein', JSON.stringify(await game()));
await page.keyboard.press('Space');
await page.waitForTimeout(3500);
console.log('traineau après frein', JSON.stringify(await game()));

await open('compte');
for (let k = 0; k < 40; k++) { const s = await game(); if (s.phase === 'answer') break; await page.evaluate(() => window.__midas.ff(0.5)); }
for (let i = 0; i < 5; i++) { await page.keyboard.press('KeyD'); await page.waitForTimeout(60); }
await page.keyboard.press('KeyA');
await page.waitForTimeout(100);
await page.keyboard.press('Space');
await page.waitForTimeout(200);
console.log('compte (attendu 4, validé)', JSON.stringify(await game()));
console.log('ERRORS', errors.length ? errors.join('\n') : 'none');
await browser.close();
