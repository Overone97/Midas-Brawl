// Parcours des menus au clavier (2 joueurs) et captures de chaque écran.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || '/tmp/mb-m';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto('file://' + process.cwd() + '/dist/index.html');
await page.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
await page.waitForTimeout(1500);
const key = async (k, wait = 350) => {
  console.log('key', k, await page.evaluate(() => window.__midas.screen.constructor.name + ' ' + JSON.stringify((window.__midas.screen.slots||[]).map(s=>[s.dev,s.char,s.ready])))); await page.keyboard.down(k); await page.waitForTimeout(120); await page.keyboard.up(k); await page.waitForTimeout(wait); };
const shot = (n) => page.screenshot({ path: `${out}-${n}.jpg`, type: 'jpeg', quality: 72 });
await key('Space', 900);
await shot('1-menu');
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
await key('ArrowRight'); await key('KeyS'); await key('KeyS'); await key('KeyS'); await key('KeyD'); // 2v2
await key('KeyS'); await key('KeyS');
await shot('5-setup-2v2');
await key('Space', 1800);
await shot('6-intro');
const st = await page.evaluate(() => { const s = window.__midas.screen; return { phase: s.phase, game: s.game && s.game.meta.id, teams: s.fighters && s.fighters.map((f) => f.label + ':' + f.def.id + ':' + f.team) }; });
console.log(JSON.stringify(st));
console.log('ERRORS', errors.length ? errors.join('\n') : 'none');
await browser.close();
