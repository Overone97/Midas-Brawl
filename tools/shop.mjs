// Boutique : anciennes tenues gardées, achats en pièces et en couronnes, tenue
// par perso, choix à la sélection, couronnes gagnées au podium. Captures.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || '/tmp/mb-shop';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const errors = [];
const url = 'file://' + process.cwd() + '/dist/index.html';
const open = async (viewport, save, opts = {}) => {
  const ctx = await browser.newContext({ viewport, ...opts }), page = await ctx.newPage();
  await page.addInitScript((s) => { if (!localStorage.getItem('midas.onboarded')) { localStorage.setItem('midas.onboarded', 'true'); for (const k in s) localStorage.setItem('midas.' + k, JSON.stringify(s[k])); } }, save);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /THREE/.test(m.text())) errors.push(m.text().slice(0, 600)); });
  await page.goto(url);
  await page.waitForFunction(() => window.__midas && window.__midas.screen, null, { timeout: 60000 });
  return page;
};
const get = (page, k) => page.evaluate((k) => JSON.parse(localStorage.getItem('midas.' + k)), k);
const key = async (page, ...ks) => { for (const k of ks) { await page.keyboard.press(k); await page.waitForTimeout(220); } };
const shot = (page, n) => page.screenshot({ path: `${out}-${n}.jpg`, type: 'jpeg', quality: 82 });

// Deuxième argument : ordi ou telephone, pour ne lancer qu'une moitié.
const part = process.argv[3] || 'tout';
// Un joueur d'avant la mise à jour : pièces, « Jade » déjà achetée, 9 victoires.
const old = { wallet: { or: 600, gemmes: 0 }, skins: ['jade'], account: { xp: 900, matches: 20, wins: 9 }, lastChar: { charId: 'orso', skin: 'jade' } };
if (part !== 'telephone') {
const page = await open({ width: 1280, height: 720 }, old);
await page.evaluate(() => { const a = window.__midas; a.go(a.screens.shop()); });
await page.waitForTimeout(700);
const sel = (id) => page.evaluate((id) => { const s = window.__midas.screen; s.focus(s.list.findIndex((x) => x.id === id)); }, id);
assert.match(await page.textContent('.shop-purse .cr'), /9/); // victoires passées
await sel('jade'); await key(page, 'Space');
assert.equal((await get(page, 'outfits')).orso, 'jade');
await sel('orso-tigre'); await key(page, 'Space'); // 350 pièces
assert.equal((await get(page, 'wallet')).or, 250);
await page.waitForTimeout(500); await shot(page, 'couleurs');
await sel('orso-polaire'); await key(page, 'Space'); // 180
await sel('orso-myrtille'); await key(page, 'Space'); // trop cher
assert.equal((await get(page, 'wallet')).or, 70);
assert.ok(!(await get(page, 'skins')).includes('orso-myrtille'));
await sel('lave'); await key(page, 'Space'); // premium : jamais achetable
assert.ok(!(await get(page, 'skins')).includes('lave'));
assert.ok(!/null|undefined/.test(await page.textContent('.sh-panel')));
// Légendaires : 99 victoires en coupe, sans rien dépenser ; jamais payables.
await sel('galaxie'); await page.waitForTimeout(900); await shot(page, 'legendaire');
await key(page, 'Space');
assert.ok(!(await get(page, 'skins')).includes('galaxie'));
await page.evaluate(() => { localStorage.setItem('midas.cups', JSON.stringify({ pousse: 60, royale: 38 })); }); await key(page, 'Space');
assert.ok(!(await get(page, 'skins')).includes('galaxie')); // 98 : pas encore
await page.evaluate(() => { localStorage.setItem('midas.cups', JSON.stringify({ pousse: 60, royale: 39 })); }); await key(page, 'Space');
assert.ok((await get(page, 'skins')).includes('galaxie')); assert.equal((await get(page, 'wallet')).cr ?? 9, 9); assert.equal((await get(page, 'wallet')).or, 70);
await page.evaluate(() => { localStorage.setItem('midas.cups', JSON.stringify({ pousse: 12 })); });
await sel('orso-polaire'); await key(page, 'Space');
console.log('légendaires ok');
await page.evaluate(() => window.__midas.screen.setTab(1));
await sel('dragon'); await page.waitForTimeout(900); await shot(page, 'legendaire-chapeau'); await key(page, 'Space');
assert.ok(!(await get(page, 'skins')).includes('h:dragon'));
await sel('spartiate'); await key(page, 'Space'); // 8 couronnes
assert.equal((await get(page, 'wallet')).cr, 1);
assert.equal((await get(page, 'outfits')).orso, 'orso-polaire+spartiate');
await page.waitForTimeout(1200); await shot(page, 'chapeaux');
console.log('achats ok', JSON.stringify(await get(page, 'skins')));
// Navigation au clavier : grille, onglets, perso.
await key(page, ...Array(8).fill('KeyW'), 'KeyD');
assert.equal(await page.evaluate(() => window.__midas.screen.id), 'nixie');
await key(page, 'KeyS', 'KeyA', 'KeyS', 'KeyD');
assert.equal(await page.evaluate(() => window.__midas.screen.row + ':' + window.__midas.screen.tab), '2:0');
// Sélection : la tenue du perso est déjà mise ; haut = couleur, bas = chapeau.
await page.evaluate(() => { const a = window.__midas; a.session.players = []; a.go(a.screens.select({ next: 'versus' })); });
await page.waitForTimeout(1500);
await key(page, 'Space');
assert.equal(await page.evaluate(() => window.__midas.screen.slots[0].dev + ' ' + window.__midas.screen.slots[0].skin), 'kb1 orso-polaire+spartiate');
await page.waitForTimeout(500); await key(page, 'KeyW'); await page.waitForTimeout(400); const c1 = await page.evaluate(() => window.__midas.screen.slots[0].skin);
await key(page, 'KeyS'); await page.waitForTimeout(400); const c2 = await page.evaluate(() => window.__midas.screen.slots[0].skin);
assert.notEqual(c1, 'orso-polaire+spartiate'); assert.equal(c1.split('+')[0], c2.split('+')[0]); assert.notEqual(c1, c2);
await page.waitForTimeout(500); await shot(page, 'selection');
console.log('sélection ok', c1, c2);
// Combat gagné : couronnes au podium.
await page.evaluate(() => { const a = window.__midas; a.session.players = [{ slot: 0, dev: 'kb1', charId: 'orso', skin: 'orso-tigre+viking' }, { slot: 1, dev: null, charId: 'nixie', skin: 'nuit+canard' }, { slot: 2, dev: null, charId: 'krokus', skin: 'krokus-maudit+volcan' }, { slot: 3, dev: null, charId: 'seraphin', skin: 'seraphin-arcenciel+hautforme' }]; a.go(a.screens.match({ games: null, variant: 0, rounds: 3, teamMode: a.dev.TEAM_MODES ? a.dev.TEAM_MODES[0] : { id: 'ffa', name: 'x', teams: [0, 1, 2, 3] }, botLevel: 1 })); });
await page.waitForTimeout(400); await page.evaluate(() => window.__midas.ff(7)); await page.waitForTimeout(500); await shot(page, 'partie');
const before = (await get(page, 'wallet')).cr;
await page.evaluate(() => { const s = window.__midas.screen; s.points.set(0, 99); s.roundNo = 3; s.startPodium(); });
await page.waitForTimeout(300); await page.evaluate(() => window.__midas.ff(9)); await page.waitForTimeout(500);
assert.equal((await get(page, 'wallet')).cr, before + 2);
await shot(page, 'podium');
console.log('couronnes ok', before, '->', before + 2);
}
// Téléphones.
if (part !== 'ordi') for (const [n, vp] of [['tel-paysage', { width: 844, height: 390 }], ['tel-petit', { width: 667, height: 320 }]]) {
  const p = await open(vp, { ...old, outfits: { orso: 'jade+cowboy' } }, { hasTouch: true, isMobile: true });
  await p.evaluate(() => { const a = window.__midas; a.go(a.screens.shop()); });
  await p.waitForTimeout(600);
  await p.locator('.sh-tile').nth(2).tap(); await p.waitForTimeout(700); // un premier appui essaie sans acheter
  assert.equal((await get(p, 'wallet')).or, 600);
  await shot(p, n);
}
console.log('ERRORS', errors.length ? errors.join('\n') : 'none');
await browser.close();
