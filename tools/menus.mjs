// Parcours des menus au clavier (2 joueurs) et captures de chaque écran.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || '/tmp/mb-m';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.addInitScript(() => { if (!localStorage.getItem('midas.onboarded')) localStorage.setItem('midas.onboarded', 'true'); });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto('file://' + process.cwd() + '/dist/index.html' + (process.env.MODELS ? '' : '?nomodels=1'));
await page.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
await page.waitForFunction(() => window.__midas.screen && window.__midas.screen.t > 0.6, null, { timeout: 30000 }).catch(() => {});
const key = async (k, wait = 350) => {
  console.log('key', k, await page.evaluate(() => window.__midas.screen.constructor.name + ' ' + JSON.stringify((window.__midas.screen.slots||[]).map(s=>[s.dev,s.char,s.ready])))); await page.keyboard.down(k); await page.waitForTimeout(120); await page.keyboard.up(k); await page.waitForTimeout(wait); };
const shot = (n) => page.screenshot({ path: `${out}-${n}.jpg`, type: 'jpeg', quality: 72 });
await key('Space', 900);
await shot('1-menu');
// Menu en 3 intentions : « Jouer avec des amis » puis « Sur ce PC ».
await page.waitForFunction(() => window.__midas.screen.setLevel, null, { timeout: 15000 });
await page.evaluate(() => window.__midas.screen.setLevel('friends'));
await page.waitForTimeout(400);
await shot('1b-amis');
await key('Space', 1500);
await key('Space'); // J1 rejoint
await key('KeyD'); await key('KeyD');
await key('Enter'); // J2 rejoint
await key('ArrowRight');
await shot('2-select-choosing');
await key('Space', 600); await key('Enter', 900);
await shot('3-select-ready');
await key('Space', 1500);
await shot('4-setup');
await key('KeyS'); await key('ArrowRight'); await key('KeyS'); await key('KeyS'); await key('KeyS'); await key('KeyD'); // 2v2 (1re ligne : coupe)
await key('KeyS'); await key('KeyS'); await key('KeyS'); await key('KeyS');
await shot('5-setup-2v2');
await key('Space', 1800);
await shot('6-intro');
const st = await page.evaluate(() => { const s = window.__midas.screen; return { phase: s.phase, game: s.game && s.game.meta.id, teams: s.fighters && s.fighters.map((f) => f.label + ':' + f.def.id + ':' + f.team) }; });
console.log(JSON.stringify(st));
console.log('ERRORS', errors.length ? errors.join('\n') : 'none');
await browser.close();
