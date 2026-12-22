// Lien de défi, parrainage et musiques de secours (sans serveur).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(() => { localStorage.setItem('midas.onboarded', 'true'); });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const d = Buffer.from(JSON.stringify({ g: 'dalles', m: 'lune', r: ['orso', 'nanou', 'krokus'], c: 'bambou', s: 900, n: 'Alan' })).toString('base64url');
const url = 'file://' + process.cwd() + '/dist/index.html?nomodels=1&ami=ABC123&defi=' + d;
await page.goto(url);
await page.waitForFunction(() => window.__midas && window.__midas.screen && window.__midas.screen.el, null, { timeout: 60000 });
await page.waitForTimeout(800);
const txt = () => page.evaluate(() => window.__midas.screen.el.querySelector('h2')?.textContent + ' | ' + [...window.__midas.screen.el.querySelectorAll('.menu-item')].map((e) => e.textContent).join(' / '));
console.log('écran défi :', await txt());
await page.screenshot({ path: '/tmp/mb-defi.jpg', type: 'jpeg', quality: 75 });
console.log('parrain :', await page.evaluate(() => localStorage.getItem('midas.parrain')), 'amis :', await page.evaluate(() => localStorage.getItem('midas.friends')));
await page.keyboard.press('KeyS'); await page.waitForTimeout(300);
await page.keyboard.press('Space'); await page.waitForTimeout(1500);
console.log('match :', await page.evaluate(() => { const s = window.__midas.screen; return s.game && s.game.meta.id + ' chaos=' + (s.chaos && s.chaos.mods && Object.keys(s.chaos.mods).join(',')) + ' defi=' + !!s.opts.defi + ' moi=' + s.fighters.filter((f) => !f.isBot).map((f) => f.def.id) + ' last=' + localStorage.getItem('midas.lastChar'); }));
for (let i = 0; i < 40; i++) { if (await page.evaluate(() => window.__midas.screen.phase === 'podium')) break; await page.evaluate(() => window.__midas.ff(3, 'confirm')); }
console.log('résultat :', await page.evaluate(() => window.__midas.screen.challengeScore), await page.evaluate(() => [...document.querySelectorAll('.pod-side .menu-item')].map((e) => e.textContent).join(' / ')));
for (let i = 0; i < 25; i++) { if (await page.evaluate(() => /defi/.test(window.__midas.screen.el && window.__midas.screen.el.className))) break; await page.evaluate(() => window.__midas.ff(1, 'confirm')); await page.waitForTimeout(300); }
console.log('écran :', await page.evaluate(() => { const s = window.__midas.screen; return s.constructor.name + ' ' + s.phase + ' ' + (s.el && s.el.className); }));
console.log('retour :', await txt(), await page.evaluate(() => window.__midas.screen.el.querySelector('.df-verdict')?.textContent));
await page.screenshot({ path: '/tmp/mb-defi-retour.jpg', type: 'jpeg', quality: 75 });
console.log('parrain après 1 partie :', await page.evaluate(() => localStorage.getItem('midas.parrain')));
console.log('musique :', await page.evaluate(() => window.__midas.dev && window.__midas.dev.music ? window.__midas.dev.music.current + ' manquants=' + [...window.__midas.dev.music.missing].join(',') : 'n/a'));
console.log('ERRORS', errors.length ? errors.join('\n') : 'none');
await browser.close();
