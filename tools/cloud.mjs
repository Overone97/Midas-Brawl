// Test de la sauvegarde en ligne contre un faux Supabase (auth invité + table
// midas_saves + rpc midas_forget), sans Internet. Deux appareils : A progresse et
// active la sauvegarde ; B reprend la même session et récupère la progression.
// Usage : npm run publish && node tools/cloud.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const SB = 'https://mock.supabase.co';
const users = {}, saves = new Map(); let seq = 1, forgets = 0;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (u) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600, is_anonymous: true })}.sig`;
const uidOf = (req) => { const t = (req.headers()['authorization'] || '').split(' ')[1] || ''; try { return JSON.parse(Buffer.from(t.split('.')[1], 'base64url')).sub; } catch { return null; } };
const now = () => new Date().toISOString();
async function handle(route) {
  const req = route.request(), url = new URL(req.url()), path = url.pathname, m = req.method();
  const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }, body: body === undefined ? '' : JSON.stringify(body) });
  if (m === 'OPTIONS') return json(undefined, 204);
  const body = req.postData() ? JSON.parse(req.postData()) : null;
  if (path === '/auth/v1/signup') {
    const u = { id: `00000000-0000-4000-8000-${String(seq++).padStart(12, '0')}`, aud: 'authenticated', role: 'authenticated', is_anonymous: true, identities: [], app_metadata: {}, user_metadata: {}, created_at: now() };
    users[u.id] = u;
    return json({ access_token: jwt(u), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r-' + u.id, user: u });
  }
  if (path === '/auth/v1/user') { const u = users[uidOf(req)]; return u ? json(u) : json({ msg: 'no' }, 401); }
  if (path === '/auth/v1/logout') return json(undefined, 204);
  if (path.startsWith('/auth/v1/token')) { const u = users[(body.refresh_token || '').slice(2)]; return json({ access_token: jwt(u), token_type: 'bearer', expires_in: 3600, refresh_token: body.refresh_token, user: u }); }
  const uid = uidOf(req);
  if (path === '/rest/v1/rpc/midas_forget') { forgets++; const had = saves.delete(uid); return json({ saves: had ? 1 : 0, ranked: 0 }); }
  if (path === '/rest/v1/midas_saves') {
    if (m === 'GET') {
      const want = (url.searchParams.get('user_id') || '').replace('eq.', '');
      const r = want === uid && saves.get(uid);
      const single = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
      return single ? (r ? json({ data: r.data }) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(r ? [{ data: r.data }] : []);
    }
    if (m === 'POST') { const rows = Array.isArray(body) ? body : [body]; for (const r of rows) { if (r.user_id !== uid) return json({ message: 'rls' }, 403); saves.set(uid, r); } return json(undefined, 201); }
  }
  return json({ message: 'inconnu ' + path }, 404);
}
const errs = [];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route(SB + '/**', handle);
  const p = await ctx.newPage();
  await p.addInitScript(() => { if (!localStorage.getItem('midas.onboarded')) localStorage.setItem('midas.onboarded', 'true'); });
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'warning' && /Midas/.test(m.text())) errs.push(m.text()); });
  await p.goto(`file://${process.cwd()}/docs/index.html?api=${SB}&google=1`);
  await p.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
  await p.waitForTimeout(5000);
  return { ctx, p };
};
const log = (...a) => console.log(...a);
const A = await page();
// A joue : 300 XP, quelques pièces, puis ouvre le profil et active la sauvegarde.
log('A avant', await A.p.evaluate(() => { localStorage.setItem('midas.account', JSON.stringify({ xp: 300, matches: 4, wins: 2, rounds: 12, roundWins: 5 })); localStorage.setItem('midas.wallet', JSON.stringify({ or: 420, gemmes: 0 })); const a = window.__midas; a.go(a.screens.profile()); return a.screen.menu.items.map((i) => i.label).join(' | '); }));
await A.p.waitForTimeout(800);
await A.p.screenshot({ path: '/tmp/cloud-off.jpg', type: 'jpeg', quality: 80 });
await A.p.keyboard.press('Space');
for (let i = 0; i < 20 && (await A.p.evaluate(() => window.__midas.cloud.state)) === 'connecting'; i++) await A.p.waitForTimeout(500);
log('A après activation', await A.p.evaluate(() => { const { cloud } = window.__midas; return (cloud && cloud.state) + ' / ' + window.__midas.screen.menu.items.map((i) => i.label).join(' | '); }));
await A.p.screenshot({ path: '/tmp/cloud-on.jpg', type: 'jpeg', quality: 80 });
const uidA = [...saves.keys()][0];
log('base :', saves.size, 'sauvegarde(s), xp', uidA && saves.get(uidA).xp, 'niveau', uidA && saves.get(uidA).level, 'or', uidA && saves.get(uidA).data.wallet.or);
// Une dépense dans la boutique part en ligne quelques secondes plus tard.
await A.p.evaluate(() => { localStorage.setItem('midas.cloud', '1'); });
await A.p.evaluate(async () => { const { wallet } = await import('data:text/javascript,export const x=1').then(() => ({})).catch(() => ({})); void wallet; });
await A.p.evaluate(() => window.__midas.screen && 0);
// B : nouvel appareil, peu de progression, même session (comme après une connexion Google).
const B = await page();
const auth = await A.p.evaluate(() => localStorage.getItem('midas.auth'));
await B.p.evaluate((t) => { localStorage.setItem('midas.auth', t); localStorage.setItem('midas.cloud', '1'); localStorage.setItem('midas.account', JSON.stringify({ xp: 20 })); }, auth);
await B.p.reload(); await B.p.waitForTimeout(6000);
log('B récupère :', await B.p.evaluate(() => JSON.parse(localStorage.getItem('midas.account')).xp + ' XP, ' + JSON.parse(localStorage.getItem('midas.wallet')).or + ' or'));
await B.p.evaluate(() => { const a = window.__midas; a.go(a.screens.mainMenu()); });
await B.p.waitForTimeout(3000);
await B.p.screenshot({ path: '/tmp/cloud-menu.jpg', type: 'jpeg', quality: 80 });
// Effacement depuis B.
await B.p.evaluate(() => { const a = window.__midas; a.go(a.screens.profile()); });
await B.p.waitForTimeout(800);
const forget = await B.p.evaluate(async () => { const s = window.__midas.screen; const i = s.menu.items.findIndex((x) => /Supprimer/.test(x.label)); await s.forget(); await s.forget(); return i; });
await B.p.waitForTimeout(500);
log('effacement : bouton', forget, 'appels', forgets, 'sauvegardes restantes', saves.size, '| état', await B.p.evaluate(() => window.__midas.screen.status.textContent));
log('ERREURS', errs.length ? errs : 'aucune');
await browser.close();
