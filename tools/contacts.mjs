// Amis : deux joueurs s'ajoutent par code, se voient en ligne, l'un crée un
// salon et invite l'autre, qui rejoint depuis l'invitation.
import { createRequire } from 'node:module';
import { startMock } from './rt-mock.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || '/tmp/mb-contacts';
const mock = startMock(4011);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
const errors = [];
const mk = async (name, w = 480, hgt = 270) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: hgt } });
  const page = await ctx.newPage();
  await page.addInitScript(() => { if (!localStorage.getItem('midas.onboarded')) localStorage.setItem('midas.onboarded', 'true'); });
  page.on('pageerror', (e) => errors.push(name + ': ' + e.message));
  return page;
};
const base = 'file://' + process.cwd() + '/dist/index.html?rt=ws://127.0.0.1:4011';
const wait = async (page, fn, what, ms = 30000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await page.evaluate(fn)) return true; await page.waitForTimeout(250); }
  throw new Error('attente trop longue : ' + what);
};
const a = await mk('A', 1280, 720), b = await mk('B');
try {
  for (const [p, n] of [[a, 'Alan'], [b, 'Léo']]) {
    await p.goto(base);
    await p.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
    await p.waitForTimeout(800);
    await p.evaluate((n) => { localStorage.setItem('midas.profile', JSON.stringify({ name: n, code: n === 'Alan' ? 'AAAAAA' : 'BBBBBB' })); }, n);
    await p.reload();
    await p.waitForTimeout(800);
  }
  await a.evaluate(() => { const x = window.__midas; x.go(x.screens.contacts()); });
  await a.waitForTimeout(800);
  await a.fill('.ct-input.code', 'bbbbbb');
  await a.press('.ct-input.code', 'Enter');
  await b.evaluate(() => { const x = window.__midas; x.go(x.screens.contacts()); });
  await b.waitForTimeout(500);
  await b.fill('.ct-input.code', 'AAAAAA');
  await b.click('button:has-text("Ajouter")');
  await wait(a, () => document.querySelector('.ct-list')?.textContent.includes('Léo'), 'A voit Léo en ligne');
  await wait(b, () => document.querySelector('.ct-list')?.textContent.includes('Alan'), 'B voit Alan');
  console.log('A voit :', await a.evaluate(() => document.querySelector('.ct-list').textContent));
  await a.screenshot({ path: out + '-list.jpg', type: 'jpeg', quality: 75 });
  // A crée un salon et invite ses amis.
  await a.evaluate(() => { const x = window.__midas; x.go(x.screens.onlineMenu()); });
  await a.waitForTimeout(500);
  await a.evaluate(() => window.__midas.screen.create());
  await wait(a, () => window.__midas.net && window.__midas.net.code, 'salon créé');
  const code = await a.evaluate(() => window.__midas.net.code);
  await wait(b, () => document.querySelector('.ct-list')?.textContent.includes('En salon'), 'B voit Alan en salon');
  const n = await a.evaluate(() => { const s = window.__midas.screen; const it = s.menu.items.find((i) => i.label === 'Inviter mes amis'); it.onSelect(); return s.toastEl.textContent; });
  console.log('salon', code, '| A :', n);
  await wait(b, () => !!document.querySelector('.inv-toast'), 'B reçoit l\'invitation');
  await b.screenshot({ path: out + '-invite.jpg', type: 'jpeg', quality: 75 });
  await b.click('.inv-toast');
  await wait(b, () => window.__midas.net && window.__midas.net.myIdx > 0, 'B rejoint le salon', 20000);
  console.log('B a rejoint le salon', await b.evaluate(() => window.__midas.net.code));
  // Un inconnu ne peut pas inviter.
  await b.evaluate(() => window.__midas.net.leave());
  console.log('OK');
} catch (e) {
  console.log('ÉCHEC', e.message);
}
console.log('erreurs', errors.length ? errors : 'aucune');
await browser.close();
mock.close();
