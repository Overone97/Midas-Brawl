// Version mobile : téléphone simulé (doigts, encoches, iPhone et Android),
// parcours des écrans, combat au joystick, puis hors connexion.
//   node tools/mobile.mjs [préfixe des captures] [iphone|petit|android|ipad] [menus|combat]
import { createRequire } from 'node:module';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || '/tmp/mb-mobile';
const kind = process.argv[3] || 'iphone';
const part = process.argv[4] || 'tout';
const UA = {
  ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
};
const P = {
  iphone: { width: 844, height: 390, ua: UA.ios, safe: { left: 47, right: 47, bottom: 21 } },
  petit: { width: 667, height: 320, ua: UA.ios, safe: {} },
  android: { width: 915, height: 412, ua: UA.android, safe: { left: 30 } },
  ipad: { width: 1180, height: 820, ua: UA.ios, safe: { bottom: 20 } },
}[kind];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const server = http.createServer(async (q, r) => {
  let p = new URL(q.url, 'http://x').pathname; if (p === '/') p = '/index.html';
  try { const b = await readFile(join('dist', p)); r.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); }
}).listen(0);
await new Promise((ok) => server.once('listening', ok));
const base = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: P.width, height: P.height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, userAgent: P.ua });
await ctx.addInitScript(() => { if (!localStorage.getItem('midas.onboarded')) localStorage.setItem('midas.onboarded', 'true'); localStorage.setItem('midas.settings', JSON.stringify({ quality: 'basse' })); });
const page = await ctx.newPage();
page.setDefaultTimeout(8000);
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, left: 0, right: 0, bottom: 0, ...P.safe } }).catch((e) => console.log('encoches non simulées', e.message));
const errors = [], bad = [];
page.on('pageerror', (e) => errors.push(e.message));
const check = (ok, what) => { console.log(ok ? 'ok ' : 'KO ', what); if (!ok) bad.push(what); };
const ev = (f, a) => page.evaluate(f, a);
const shot = (n) => page.screenshot({ path: `${out}-${kind}-${n}.jpg`, type: 'jpeg', quality: 80 });
const wait = (f, a) => page.waitForFunction(f, a, { timeout: 20000 });
const go = async (name, js) => { await ev(js); await page.waitForTimeout(700); await shot(name); await fits(name); };
// Aucun bouton visible hors de l'écran, sauf dans une zone qui défile.
const fits = async (name) => {
  const l = await ev(() => [...document.querySelectorAll('#ui button, .tc-back.on, .tc-game.on button')].filter((b) => {
    for (let p = b.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) { const s = p.getBoundingClientRect(); return s.width && (s.right > innerWidth + 1 || s.bottom > innerHeight + 1 || s.top < -1 || s.left < -1); }
    const r = b.getBoundingClientRect();
    return r.width && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1);
  }).map((b) => b.className + ':' + b.textContent.slice(0, 20)));
  check(!l.length, name + ' tient dans l\'écran ' + l.join(' | '));
};
await page.goto(base + (process.env.MODELS ? '' : '?nomodels=1'));
await wait(() => window.__midas && window.__midas.screen && window.__midas.screen.t > 0.5);
await shot('01-titre');
const cx = P.width / 2, cy = P.height / 2;
await page.touchscreen.tap(cx, cy);
await wait(() => window.__midas.screen.setLevel);
await page.waitForTimeout(900);
check(await ev(() => window.__midas.screen.level === 'root'), 'un seul toucher ouvre le menu, sans valider un bouton');
await shot('02-menu'); await fits('menu');
if (part !== 'combat') {
await go('03-amis', () => window.__midas.screen.setLevel('friends'));
await page.locator('.tc-back').tap(); await page.waitForTimeout(300);
check(await ev(() => window.__midas.screen.level === 'root'), 'bouton retour');
await go('04-progression', () => window.__midas.screen.setLevel('progress'));
for (const [n, s] of [['05-installer', 'install'], ['06-boutique', 'shop'], ['07-classe', 'ranked'], ['08-defi', 'challenge'], ['09-coffre', 'daily'], ['10-profil', 'profile'], ['11-contacts', 'contacts'], ['12-enligne', 'onlineMenu']]) {
  await ev((k) => window.__midas.go(window.__midas.screens[k]()), s); await page.waitForTimeout(600); await shot(n); await fits(n);
}
// Options : premier toucher pris en compte
await ev(() => window.__midas.go(window.__midas.screens.mainMenu())); await page.waitForTimeout(400);
await page.locator('.menu-item', { hasText: 'Options' }).tap(); await page.waitForTimeout(600);
check(await page.locator('.screen.options').count() === 1, 'premier toucher sur un bouton de menu'); await shot('13-options'); await fits('options');
}
if (part !== 'menus') {
// Sélection puis réglages
await ev(() => window.__midas.go(window.__midas.screens.select({ next: 'versus' }))); await page.waitForTimeout(900);
await page.locator('.rs-item').nth(6).tap(); await page.waitForTimeout(900);
check(await ev(() => window.__midas.screen.slots[0].dev === 'touch' && window.__midas.screen.slots[0].char === 6), 'choix du perso au doigt'); await shot('14-persos'); await fits('persos');
await page.locator('.tb-go').tap();
await wait(() => window.__midas.screen.launch);
await page.waitForTimeout(700); await shot('15-reglages'); await fits('réglages');
// Combat
await ev(() => { const a = window.__midas; a.session.versus.game = 1; a.screen.launch(); });
await wait(() => window.__midas.screen.phase === 'intro' && window.__midas.screen.phaseT > 0.9);
await shot('16-regles'); await fits('règles');
await page.locator('.intro-card').tap();
await wait(() => window.__midas.screen.phase === 'play');
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) });
const L = [P.width * 0.17, P.height * 0.7], A = await page.locator('.tc-right .a').boundingBox(), B = await page.locator('.tc-right .b').boundingBox();
const mid = (b) => [b.x + b.width / 2, b.y + b.height / 2];
const x0 = await ev(() => window.__midas.screen.fighters[0].x);
await touch('touchStart', [[1, ...L]]);
await touch('touchMove', [[1, L[0] + 50, L[1]]]);
await wait(() => window.__midas.screen.fighters[0].x !== undefined && window.__midas.dev && true);
await page.waitForTimeout(500);
const st1 = await ev(() => ({ x: window.__midas.screen.fighters[0].x, st: { ...window.__midas.touch.st } }));
check(st1.st.x > 0.8 && st1.x > x0, `joystick : le perso va à droite (${x0.toFixed(2)} vers ${st1.x.toFixed(2)})`);
await touch('touchStart', [[1, L[0] + 50, L[1]], [2, ...mid(A)]]);
check(await ev(() => window.__midas.touch.st.a === 1 && window.__midas.touch.st.x > 0.8), 'joystick et A en même temps');
await shot('17-combat'); await fits('combat');
await touch('touchEnd', []);
await touch('touchStart', [[1, L[0] + 50, L[1]], [3, ...mid(B)]]);
check(await ev(() => window.__midas.touch.st.j === 1 && window.__midas.touch.st.a === 0), 'bouton B');
await touch('touchEnd', []);
check(await ev(() => window.__midas.touch.st.x === 0 && window.__midas.touch.st.j === 0), 'tout est relâché');
// Martèlement : aucun appui perdu, aucun zoom
const n0 = await ev(() => window.__midas.touch.st.ac);
for (let i = 0; i < 12; i++) { await touch('touchStart', [[4, mid(A)[0] + (i % 3) * 14 - 14, mid(A)[1]]]); await touch('touchEnd', []); }
check(await ev((n) => window.__midas.touch.st.ac - n, n0) === 12, '12 appuis rapides comptés');
check(await ev(() => window.visualViewport.scale) === 1, 'aucun zoom');
// Pause, puis téléphone redressé
await page.locator('.tc-pause').tap();
await wait(() => window.__midas.screen.paused); await page.waitForTimeout(300); await shot('18-pause'); await fits('pause');
await page.locator('.pause .menu-item').first().tap(); await page.waitForTimeout(500);
check(await ev(() => !window.__midas.screen.paused), 'reprise');
if (P.width < 1000) {
  await ev(() => document.fullscreenElement && document.exitFullscreen()); await page.waitForTimeout(400);
  await page.setViewportSize({ width: P.height, height: P.width }); await page.waitForTimeout(600); await shot('19-debout');
  check(await page.locator('.tc-rotate').isVisible() && await ev(() => window.__midas.screen.paused), 'téléphone debout : consigne et pause');
  await page.setViewportSize({ width: P.width, height: P.height }); await page.waitForTimeout(500); await ev(() => window.__midas.screen.closePause());
}
await ev(() => window.__midas.screen.forceEnd(true)); await wait(() => window.__midas.screen.phase === 'results'); await page.waitForTimeout(1500); await shot('20-resultats'); await fits('résultats');
await ev(() => window.__midas.screen.points.set(0, 99)); await page.locator('.results').tap();
await wait(() => window.__midas.screen.phase !== 'results');
await wait(() => window.__midas.screen.phase === 'podium' || window.__midas.screen.sudden);
if (await ev(() => window.__midas.screen.phase === 'podium')) { await page.waitForTimeout(3000); await shot('21-podium'); await fits('podium'); }
// Hors connexion
const sw = await ev(() => navigator.serviceWorker.ready.then((r) => !!r.active)); check(sw, 'service worker actif');
await page.waitForTimeout(500); await ctx.setOffline(true); server.closeAllConnections(); server.close();
await page.goto(base + (process.env.MODELS ? '' : '?nomodels=1')).catch((e) => errors.push('hors ligne : ' + e.message));
await wait(() => window.__midas && window.__midas.screen).then(() => check(true, 'le jeu s\'ouvre sans connexion'), () => check(false, 'le jeu s\'ouvre sans connexion'));
}
console.log('ERREURS', errors.length ? errors.join('\n') : 'aucune', '| KO :', bad.length);
await browser.close();
process.exit(bad.length || errors.length ? 1 : 0);
