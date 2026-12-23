// Connexion Google de la version PC contre un faux Supabase : le navigateur du
// joueur est ouvert, puis l'application échange le code reçu (PKCE).
// Usage : npm run publish && node tools/cloud-pc.mjs
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
const { chromium } = createRequire(import.meta.url)('playwright');
const SB = 'https://mock.supabase.co', JEU = 'https://jeu.test/';
const now = () => new Date().toISOString();
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (u) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
const compte = (n, google) => ({ id: `00000000-0000-4000-8000-00000000000${n}`, aud: 'authenticated', role: 'authenticated', is_anonymous: !google, email: google ? 'joueur@exemple.test' : '', identities: google ? [{ provider: 'google', id: 'g' }] : [], app_metadata: {}, user_metadata: {}, created_at: now() });
const session = (u) => ({ access_token: jwt(u), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user: u });
const saves = new Map([[compte(2, true).id, { account: { xp: 9000 } }]]);
let defi = null;
async function faux(route) {
  const req = route.request(), url = new URL(req.url()), m = req.method();
  const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: body === undefined ? '' : JSON.stringify(body) });
  if (m === 'OPTIONS') return json(undefined, 204);
  if (url.pathname === '/auth/v1/signup') return json(session(compte(1, false)));
  if (url.pathname === '/auth/v1/user/identities/authorize') { defi = url.searchParams.get('code_challenge'); return json({ url: SB + '/google?lien=1&retour=' + encodeURIComponent(url.searchParams.get('redirect_to')) }); }
  if (url.pathname === '/auth/v1/token') {
    const b = req.postDataJSON();
    if (createHash('sha256').update(b.code_verifier || '').digest('base64url') !== defi) return json({ message: 'verifier' }, 400);
    return json(session(compte(b.auth_code === 'code-du-compte-deux' ? 2 : 1, true)));
  }
  if (url.pathname === '/rest/v1/midas_saves') {
    if (m === 'GET') { const d = saves.get(url.searchParams.get('user_id').slice(3)); return json(d ? [{ data: d }] : []); }
    return json(undefined, 201);
  }
  return json({}, 404);
}
let rates = 0;
const ok = (nom, v, vu = '') => { console.log(v ? 'ok ' : 'RATÉ', nom, v ? '' : vu); if (!v) rates++; };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext();
await ctx.route(SB + '/**', faux);
await ctx.route(JEU + '**', (r) => { const f = 'docs/' + (new URL(r.request().url()).pathname.slice(1) || 'index.html'); return existsSync(f) ? r.fulfill({ body: readFileSync(f), contentType: f.endsWith('html') ? 'text/html' : 'text/javascript' }) : r.fulfill({ status: 404 }); });
const p = await ctx.newPage();
await p.addInitScript(() => {
  localStorage.setItem('midas.onboarded', 'true');
  window.ouverts = [];
  window.midasPC = { site: 'https://overone97.github.io/Midas-Brawl/docs/', ouvrir: (u) => window.ouverts.push(u), surConnexion: (f) => { window.retour = f; }, quitter() {}, pleinEcran() {} };
});
await p.goto(JEU + `?api=${SB}&google=1&nomodels=1`);
await p.waitForFunction(() => window.__midas?.cloud.cfg);
const cloud = (f, a) => p.evaluate(`(${f})(window.__midas.cloud, ${JSON.stringify(a ?? null)})`);
await cloud('(c) => c.enable()');
ok('compte invité', await cloud('(c) => c.state === "on" && c.isGuest()'));
await cloud('(c) => c.linkGoogle()');
const o1 = await p.evaluate(() => window.ouverts);
ok('le navigateur s\'ouvre, retour vers connexion-pc.html', o1.length === 1 && decodeURIComponent(o1[0]).endsWith('/Midas-Brawl/docs/connexion-pc.html'), o1);
await p.evaluate(() => window.retour({ code: 'code-du-compte-un' }));
ok('compte relié', await cloud('(c) => !c.isGuest() && c.email() === "joueur@exemple.test"'));
await p.evaluate(() => window.retour({ error: 'identity_already_exists' }));
const o2 = await p.evaluate(() => window.ouverts);
ok('compte Google déjà connu : seconde ouverture', o2.length === 2 && o2[1].includes('/authorize?provider=google') && o2[1].includes('code_challenge='), o2);
defi = new URL(o2[1]).searchParams.get('code_challenge');
await p.evaluate(() => window.retour({ code: 'code-du-compte-deux' }));
await p.waitForFunction(() => localStorage.getItem('midas.account'), null, { timeout: 15000 }).catch(() => {});
ok('progression du compte reprise', await p.evaluate(() => JSON.parse(localStorage.getItem('midas.account') || '{}').xp === 9000));
// La page de retour rend la main avec le code, sans rien d'autre dans le lien.
await p.close();
const q = await ctx.newPage();
for (const [suite, attendu] of [['?code=abc-12345678', 'midasbrawl://connexion?code=abc-12345678'], ['#error=server_error&error_code=identity_already_exists', 'midasbrawl://connexion?error=identity_already_exists']]) {
  await q.goto('about:blank'); await q.goto(JEU + 'connexion-pc.html' + suite, { waitUntil: 'commit' });
  await q.waitForFunction(() => document.getElementById('a')?.href.startsWith('midasbrawl:'), null, { timeout: 10000 }).catch(() => {});
  const h = await q.getAttribute('#a', 'href');
  ok('page de retour ' + suite.slice(0, 6), h === attendu, h);
}
await browser.close();
process.exit(rates ? 1 : 0);
