// Lisibilité sur iPhone Pro Max : la scène remplit l'écran même si la largeur
// change sans prévenir, et aucun texte ne descend au milieu de l'arène.
//   node tools/mobile-lisible.mjs [préfixe des captures] [jeux séparés par des virgules]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || '/tmp/mb-lisible';
const only = process.argv[3] ? process.argv[3].split(',') : null;
const W = 956, H = 440;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1' });
await ctx.addInitScript(() => { localStorage.setItem('midas.onboarded', 'true'); localStorage.setItem('midas.settings', JSON.stringify({ quality: 'basse' })); });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, left: 62, right: 62, bottom: 21 } });
const bad = []; page.on('pageerror', (e) => bad.push(e.message));
const check = (ok, what) => { console.log(ok ? 'ok ' : 'KO ', what); if (!ok) bad.push(what); };
const shot = (n) => page.screenshot({ path: `${out}-${n}.jpg`, type: 'jpeg', quality: 85 });
await page.goto(new URL('../dist/index.html', import.meta.url).href + (process.env.MODELS ? '' : '?nomodels=1'));
await page.waitForFunction(() => window.__midas?.screen?.t > 0.5, null, { timeout: 90000 });
// Largeur corrigée après coup, sans événement « resize » (appli installée sur iPhone).
const size = await page.evaluate(async () => {
  const c = document.getElementById('gl'), two = () => new Promise((r) => setTimeout(r, 600));
  c.style.width = '832px'; await two(); const a = window.__midas.stage.w;
  c.style.width = ''; await two(); return [a, window.__midas.stage.w, c.clientWidth];
});
check(size[0] === 832 && size[1] === W && size[2] === W, 'la scène suit la largeur réelle ' + size);
const menu = async (level, n) => { await page.evaluate((l) => { const a = window.__midas; if (!a.screen.setLevel) a.go(a.screens.mainMenu()); a.screen.setLevel(l); }, level); await page.waitForTimeout(1500); await shot(n); };
if (!only || only.includes('menu')) for (const l of ['root', 'friends', 'progress']) await menu(l, 'menu-' + l);
const games = only ? only.filter((x) => x !== 'menu') : ['tuto', ...await page.evaluate(() => window.__midas.dev.GAMES.map((g) => g.meta.id))];
const ready = () => page.waitForFunction(() => window.__midas.screen.game, null, { timeout: 20000 });
for (const id of games) {
  if (id === 'tuto') {
    await page.evaluate(() => window.__midas.startOnboarding());
    await page.waitForFunction(() => /select/.test(window.__midas.screen.el?.className), null, { timeout: 20000 });
    await page.waitForTimeout(900); await page.locator('.rs-item').first().tap(); await page.waitForTimeout(400); await page.locator('.tb-go').tap();
  } else {
    await page.evaluate((g) => {
      const a = window.__midas, R = a.dev.ROSTER;
      a.session.players = [0, 1, 2, 3].map((i) => ({ slot: i, dev: i ? null : 'touch', charId: R[i * 2].id }));
      a.go(a.screens.match({ games: [a.dev.gameById(g)], rounds: 1, teamMode: a.dev.TEAM_MODES[0], botLevel: 1, chaos: 0 }));
    }, id);
  }
  await ready();
  // On avance la manche en relevant jusqu'où descendent les textes.
  const r = await page.evaluate(async () => {
    const a = window.__midas, s = a.screen; let low = 0, cut = 0, seen = 0;
    a.ff(5);
    for (let i = 0; i < 24 && s.phase === 'play'; i++) {
      a.ff(0.5);
      for (const e of document.querySelectorAll('.callout.on, .toast')) { const b = e.getBoundingClientRect(); if (!b.height) continue; seen++; low = Math.max(low, b.bottom); if (b.left < 0 || b.right > innerWidth) cut++; }
      if (i % 6 === 0) await new Promise((ok) => setTimeout(ok, 30));
    }
    return { low: Math.round(low), cut, seen, phase: s.phase };
  });
  await shot('jeu-' + id);
  check(r.low <= H * 0.31 && !r.cut, `${id} : textes en haut (${r.low} px sur ${H}, ${r.seen} relevés, ${r.phase})`);
}
console.log('KO :', bad.length, bad.join(' | '));
await browser.close();
process.exit(bad.length ? 1 : 0);
