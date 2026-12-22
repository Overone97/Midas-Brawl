// Test du premier lancement : titre -> (vidéo absente) -> choix du perso ->
// entraînement en 3 gestes -> première épreuve -> podium spécial -> Jouer.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message + ' ' + e.stack));
await page.goto('file://' + process.cwd() + '/dist/index.html?nomodels=1');
await page.waitForFunction(() => window.__midas && window.__midas.screen, null, { timeout: 60000 });
await page.evaluate(() => localStorage.clear());
await page.waitForTimeout(800);
const name = () => page.evaluate(() => { const s = window.__midas.screen; return (s.el && s.el.className) || (s.game ? 'match:' + s.game.meta.id : '?'); });
await page.mouse.click(640, 360); await page.waitForTimeout(1500);
console.log('après titre :', await name());
await page.waitForFunction(() => /select/.test(window.__midas.screen.el && window.__midas.screen.el.className), null, { timeout: 20000 });
await page.waitForTimeout(600);
// Choix du perso : rejoindre puis valider
for (const k of ['Space', 'Space', 'Space']) { await page.keyboard.press(k); await page.waitForTimeout(500); }
await page.waitForTimeout(800);
console.log('après choix :', await name(), await page.evaluate(() => window.__midas.screen.game && window.__midas.screen.game.meta.id));
const g = () => page.evaluate(() => { const s = window.__midas.screen; const g = s.game; return { phase: s.phase, step: g && g.ex, n: g && g.n, call: g && g.callout && g.callout.text }; });
await page.evaluate(() => window.__midas.ff(8));
console.log('entraînement', JSON.stringify(await g()));
// Exercice 1 : on pose le joueur sur chaque pièce
for (let i = 0; i < 3; i++) await page.evaluate(() => { const g = window.__midas.screen.game; const f = g.fighters[0]; f.x = g.coin.position.x; f.z = g.coin.position.z; window.__midas.ff(0.1); });
console.log('ex1', JSON.stringify(await g()));
// Exercice 2 : pousser le mannequin deux fois
for (let i = 0; i < 2; i++) await page.evaluate(() => { const g = window.__midas.screen.game; const f = g.fighters[0]; window.__midas.ff(2); const d = g.dummy; f.x = d.x - 1; f.z = d.z; f.facing = Math.PI / 2; f.actCd = 0; g.onAction(f); });
console.log('ex2', JSON.stringify(await g()));
// Exercice 3 : sans sauter, la barrière bloque ; en sautant, on passe
const blocked = await page.evaluate(() => { const g = window.__midas.screen.game; const f = g.fighters[0]; f.x = 1.2; f.z = 0; f.y = 0; for (let i = 0; i < 30; i++) { f.x += 0.1; g.constrain(f); } return f.x; });
await page.evaluate(() => { const g = window.__midas.screen.game; const f = g.fighters[0]; f.x = 4.9; f.z = 0; f.y = 0; window.__midas.ff(0.2); });
console.log('barrière bloque à x =', blocked.toFixed(2), JSON.stringify(await g()));
await page.evaluate(() => window.__midas.ff(5));
console.log('après entraînement :', await page.evaluate(() => { const s = window.__midas.screen; return s.game && s.game.meta.id + ' ' + s.game.fighters.length + ' combattants, bots niveau ' + s.opts.botLevel; }));
for (let i = 0; i < 30; i++) { if (await page.evaluate(() => window.__midas.screen.phase === 'podium')) break; await page.evaluate(() => window.__midas.ff(3, 'confirm')); }
await page.waitForTimeout(2500);
console.log('podium :', await page.evaluate(() => document.querySelector('.pod-title span')?.textContent), '| menu :', await page.evaluate(() => [...document.querySelectorAll('.pod-side .menu-item')].map((e) => e.textContent).join(' / ')));
await page.evaluate(() => window.__midas.ff(4));
await page.screenshot({ path: '/tmp/mb-onboard-podium.jpg', type: 'jpeg', quality: 70 });
console.log('onboarded', await page.evaluate(() => localStorage.getItem('midas.onboarded') || Object.keys(localStorage).filter((k) => k.includes('onboard')).join(',')), 'badges', await page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.includes('badges')).map(([, v]) => v).join(',')));
// Le menu principal : Jouer lance tout de suite une partie
await page.evaluate(() => { const a = window.__midas; a.go(a.screens.mainMenu()); });
await page.waitForTimeout(600);
console.log('menu :', await page.evaluate(() => [...document.querySelectorAll('.mm-panel .menu-item .mi-label')].map((e) => e.textContent).join(' / ')));
await page.screenshot({ path: '/tmp/mb-onboard-menu.jpg', type: 'jpeg', quality: 70 });
await page.keyboard.press('Space'); await page.waitForTimeout(1200);
console.log('Jouer ->', await page.evaluate(() => { const s = window.__midas.screen; return s.constructor.name + ' ' + (s.opts && s.opts.quick) + ' ' + (s.fighters || []).map((f) => (f.isBot ? 'bot:' : 'moi:') + f.def.id).join(','); }));
console.log('ERRORS', errors.length ? errors.join('\n') : 'none');
await browser.close();
