// Téléphone-manette : l'écran du jeu affiche un QR code, un « téléphone »
// (navigateur tactile) s'y connecte, rejoint la sélection et choisit son perso.
import { createRequire } from 'node:module';
import { startMock } from './rt-mock.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const out = process.argv.slice(2).find((a) => !a.startsWith('--')) || '/tmp/mb-phone';
const relay = process.argv.includes('--relay');
const mock = startMock(4012);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
const errors = [];
const base = 'file://' + process.cwd() + '/dist/index.html?rt=ws://127.0.0.1:4012';
const wait = async (page, fn, what, ms = 30000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await page.evaluate(fn)) return true; await page.waitForTimeout(250); }
  throw new Error('attente trop longue : ' + what);
};
const tv = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
tv.on('pageerror', (e) => errors.push('écran: ' + e.message));
const phoneCtx = await browser.newContext({ ...devices['Pixel 7 landscape'] });
const phone = await phoneCtx.newPage();
await phone.addInitScript(() => { if (!localStorage.getItem('midas.onboarded')) localStorage.setItem('midas.onboarded', 'true'); });
phone.on('pageerror', (e) => errors.push('téléphone: ' + e.message));
if (relay) await phone.addInitScript(() => { delete window.RTCPeerConnection; });
try {
  await tv.goto(base);
  await tv.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
  await tv.waitForTimeout(1200);
  await tv.evaluate(() => { const a = window.__midas; a.go(a.screens.select({ next: 'versus' })); });
  await wait(tv, () => !!document.querySelector('.phone-card svg'), 'QR affiché');
  const padCode = await tv.evaluate(() => window.__midas.phonesCode);
  console.log('code manette', padCode);
  await phone.goto(base + '&pad=' + padCode);
  await phone.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
  await wait(phone, () => document.querySelector('.pp-status')?.textContent.startsWith('Connecté'), 'téléphone connecté', 20000);
  await wait(tv, () => document.querySelector('.phone-card em')?.textContent.includes('1 téléphone'), 'écran voit le téléphone');
  // Appui sur A : rejoindre.
  const tapA = async () => { await phone.locator('.pp-btn.a').dispatchEvent('pointerdown', { pointerId: 5 }); await phone.waitForTimeout(120); await phone.locator('.pp-btn.a').dispatchEvent('pointerup', { pointerId: 5 }); await phone.waitForTimeout(500); };
  await tapA();
  await wait(tv, () => window.__midas.screen.slots.some((s) => s.dev === 'ph0'), 'le téléphone a rejoint');
  const before = await tv.evaluate(() => window.__midas.screen.slots.find((s) => s.dev === 'ph0').char);
  // Joystick vers la droite : perso suivant.
  const box = await phone.locator('.pp-stick').boundingBox();
  const sx = box.x + box.width * 0.4, sy = box.y + box.height * 0.5;
  await phone.locator('.pp-stick').dispatchEvent('pointerdown', { pointerId: 7, clientX: sx, clientY: sy });
  await phone.locator('.pp-stick').dispatchEvent('pointermove', { pointerId: 7, clientX: sx + 80, clientY: sy });
  await phone.waitForTimeout(250);
  await phone.locator('.pp-stick').dispatchEvent('pointerup', { pointerId: 7, clientX: sx + 80, clientY: sy });
  await phone.waitForTimeout(600);
  const after = await tv.evaluate(() => window.__midas.screen.slots.find((s) => s.dev === 'ph0').char);
  console.log('perso avant/après joystick', before, after);
  await tapA();
  await wait(tv, () => window.__midas.screen.slots.find((s) => s.dev === 'ph0').ready, 'prêt');
  await wait(phone, () => document.querySelector('.pp-who')?.textContent.startsWith('J'), 'le téléphone affiche son joueur');
  console.log('téléphone affiche', await phone.evaluate(() => document.querySelector('.pp-who').textContent + ' | ' + document.querySelector('.pp-status').textContent));
  await tv.screenshot({ path: out + '-tv.jpg', type: 'jpeg', quality: 75 });
  await phone.screenshot({ path: out + '-phone.jpg', type: 'jpeg', quality: 75 });
  console.log('mode', await tv.evaluate(() => [...window.__midas.phonesLink.peers.values()].map((p) => (p.relay ? 'relais' : 'direct')).join(',')));
  console.log('OK');
} catch (e) { console.log('ÉCHEC', e.message); await tv.screenshot({ path: out + '-fail.jpg' }); }
console.log('erreurs', errors.length ? errors : 'aucune');
await browser.close();
mock.close();
