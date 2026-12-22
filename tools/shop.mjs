// Boutique et tenues : pièces gagnées, achat, choix à la sélection, rendu en jeu.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || '/tmp/mb-shop';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(() => { if (!localStorage.getItem('midas.onboarded')) localStorage.setItem('midas.onboarded', 'true'); });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const url = 'file://' + process.cwd() + '/dist/index.html';
// 1) Une manche de bots + humain : des pièces sont gagnées.
await page.goto(url + '?demo=reflexe&bots=0&human=1');
await page.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
await page.waitForTimeout(500);
await page.evaluate(() => localStorage.clear());
const coins = await page.evaluate(() => { const a = window.__midas; for (let k = 0; k < 40 && a.screen.phase !== 'results'; k++) a.ff(5); return JSON.parse(localStorage.getItem('midas.wallet') || '{}'); });
console.log('pièces après une manche', JSON.stringify(coins));
// 2) Boutique : on se donne de l'or, on achète Jade et on tente Diamant.
await page.goto(url);
await page.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
await page.waitForTimeout(400);
await page.evaluate(() => { localStorage.setItem('midas.wallet', JSON.stringify({ or: 600, gemmes: 0 })); const a = window.__midas; a.go(a.screens.shop()); });
await page.waitForTimeout(300);
for (let i = 0; i < 2; i++) { await page.keyboard.press('KeyS'); await page.waitForTimeout(250); }
await page.keyboard.press('Space'); await page.waitForTimeout(400);
for (let i = 0; i < 4; i++) { await page.keyboard.press('KeyS'); await page.waitForTimeout(250); }
await page.keyboard.press('Space'); await page.waitForTimeout(400);
for (let i = 0; i < 5; i++) { await page.keyboard.press('KeyS'); await page.waitForTimeout(250); }
await page.waitForTimeout(1200);
await page.screenshot({ path: out + '-shop.jpg', type: 'jpeg', quality: 75 });
console.log('après achats', await page.evaluate(() => localStorage.getItem('midas.wallet') + ' ' + localStorage.getItem('midas.skins')), '|', await page.evaluate(() => document.querySelector('.shop-status').textContent));
// 3) Sélection à deux sur le même clavier, tenue choisie avec haut/bas.
await page.evaluate(() => { const a = window.__midas; a.go(a.screens.select({ next: 'versus' })); });
await page.waitForTimeout(1500);
await page.keyboard.press('Space'); await page.waitForTimeout(300);
await page.keyboard.press('Enter'); await page.waitForTimeout(300);
await page.keyboard.press('KeyS'); await page.waitForTimeout(300);
await page.keyboard.press('ArrowDown'); await page.waitForTimeout(300);
await page.keyboard.press('ArrowDown'); await page.waitForTimeout(1200);
await page.screenshot({ path: out + '-select.jpg', type: 'jpeg', quality: 75 });
await page.keyboard.press('Space'); await page.waitForTimeout(300);
await page.keyboard.press('Enter'); await page.waitForTimeout(300);
await page.keyboard.press('Space'); await page.waitForTimeout(600);
console.log('joueurs', JSON.stringify(await page.evaluate(() => window.__midas.session.players.map((p) => p.dev + ':' + p.charId + ':' + p.skin))));
// 4) Lancement : carte d'intro (clavier partagé), puis HUD en jeu.
await page.evaluate(() => { const a = window.__midas; a.session.versus = { game: 5, variant: 0, rounds: 0, teams: 0, bots: 1 }; if (a.screen.launch) a.screen.launch(); });
await page.waitForTimeout(1500);
await page.screenshot({ path: out + '-intro.jpg', type: 'jpeg', quality: 75 });
await page.evaluate(() => window.__midas.ff(6));
await page.waitForTimeout(800);
await page.screenshot({ path: out + '-play.jpg', type: 'jpeg', quality: 75 });
console.log('ERRORS', errors.length ? errors.join('\n') : 'none');
await browser.close();
