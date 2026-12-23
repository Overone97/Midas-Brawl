// Mode classé : écran, partie contre des bots de niveau, points au podium,
// classement (rivaux marqués BOT), menu principal.
import { createRequire } from 'node:module';
import { startApiMock } from './api-mock.mjs';
const api = startApiMock(4020);
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || '/tmp/mb-ranked';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(() => { if (!localStorage.getItem('midas.onboarded')) localStorage.setItem('midas.onboarded', 'true'); });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const url = 'file://' + process.cwd() + '/dist/index.html?api=http://127.0.0.1:4020';
await page.goto(url);
await page.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
await page.waitForTimeout(1500);
await page.evaluate(() => { localStorage.clear(); localStorage.setItem('midas.ranked', JSON.stringify({ pts: 640, played: 12, wins: 5 })); const a = window.__midas; a.go(a.screens.mainMenu()); });
await page.waitForTimeout(1200);
await page.screenshot({ path: out + '-menu.jpg', type: 'jpeg', quality: 75 });
await page.evaluate(() => { const a = window.__midas; a.go(a.screens.ranked()); });
await page.waitForTimeout(1200);
await page.screenshot({ path: out + '-screen.jpg', type: 'jpeg', quality: 75 });
// Lancer : 3 manches (sous Personnage, Couleur et Chapeau).
for (let i = 0; i < 3; i++) { await page.keyboard.press('KeyS'); await page.waitForTimeout(200); }
await page.keyboard.press('Space'); await page.waitForFunction(() => window.__midas.screen.fighters, null, { timeout: 20000 });
const info = await page.evaluate(() => { const s = window.__midas.screen; return { ranked: s.opts.ranked, rounds: s.opts.rounds, labels: s.fighters.map((f) => f.label + ':' + f.botLevel) }; });
console.log('partie', JSON.stringify(info));
const res = await page.evaluate(() => {
  const a = window.__midas;
  for (let k = 0; k < 200 && a.screen.phase !== 'podium'; k++) { a.ff(5); if (a.screen.phase === 'results' && a.screen.phaseT > 1.5) a.screen.onEvent({ type: 'confirm', dev: 'kb1' }); }
  return { phase: a.screen.phase, r: a.screen.rankedResult && { delta: a.screen.rankedResult.delta, after: a.screen.rankedResult.after.label }, store: localStorage.getItem('midas.ranked') };
});
console.log('podium', JSON.stringify(res));
await page.evaluate(() => window.__midas.ff(2.5));
await page.waitForTimeout(800);
await page.screenshot({ path: out + '-podium.jpg', type: 'jpeg', quality: 75 });
await page.keyboard.press('Space'); await page.waitForTimeout(1200);
await page.screenshot({ path: out + '-after.jpg', type: 'jpeg', quality: 75 });
console.log('écran après', await page.evaluate(() => window.__midas.screen.constructor.name + ' | ' + (document.querySelector('.rk-last')?.textContent || '')));
await page.evaluate(() => { const a = window.__midas; a.go(a.screens.ranked()); });
await page.waitForTimeout(300);
await page.waitForTimeout(1500);
await page.click('text=Classement'); await page.waitForTimeout(1500);
await page.screenshot({ path: out + '-board.jpg', type: 'jpeg', quality: 75 });
console.log('vrais joueurs', await page.evaluate(() => ({ rows: [...document.querySelectorAll('.lb-row')].map((r) => r.textContent), foot: document.querySelectorAll('.lb-note')[1]?.textContent })));
await page.screenshot({ path: out + '-board-real.jpg', type: 'jpeg', quality: 75 });
await page.click('text=Rivaux bots'); await page.waitForTimeout(800);
console.log('rivaux', await page.evaluate(() => ({ rows: document.querySelectorAll('.lb-row').length, bots: document.querySelectorAll('.lb-row .bot-tag').length, me: document.querySelector('.lb-row.me')?.textContent })));
console.log('erreurs', errors.length ? errors : 'aucune');
await browser.close();
api.close();
