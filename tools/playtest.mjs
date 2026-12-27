// Playtest des bots : chaque mini-jeu × variante × mode d'équipes, avec des persos variés.
// Détecte : erreurs JS, NaN, bots qui tombent sous le monde, manches bloquées, scores nuls,
// bots immobiles, places incohérentes. Usage : node tools/playtest.mjs [jeux] [variantes] [équipes]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const all = 'dalles,ring,banquise,caisses,bombes,balles,coffres,peinture,pluie,course,memoire,reflexe,traineau,pomme,trone,grimpe,cavale,taupes,balai,compte,poules,sculpture,patate,encheres,tondeuse,vole,danse,dragon';
const ids = (process.argv[2] || all).split(',');
const variants = (process.argv[3] || '0,1').split(',').map(Number);
const teams = (process.argv[4] || '0,1,2').split(',').map(Number);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.addInitScript(() => { if (!localStorage.getItem('midas.onboarded')) localStorage.setItem('midas.onboarded', 'true'); });
let errors = [];
page.on('pageerror', (e) => errors.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
const issues = [];
let seed = 0;
for (const id of ids) for (const v of variants) for (const tm of teams) {
  errors = [];
  const bl = seed % 3;
  await page.goto(`file://${process.cwd()}/dist/index.html?demo=${id}&bots=${bl}&variant=${v}&teams=${tm}&seed=${seed++}${process.env.EXTRA || ""}`);
  await page.waitForFunction(() => !window.__midas || window.__midas.screen, null, { timeout: 60000 }).catch(() => {}); // waitForModels
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    const a = window.__midas; const out = { warn: [] };
    const g0 = a.screen.game;
    const dist = g0.fighters.map(() => 0), last = g0.fighters.map((f) => [f.x, f.z]);
    let idle = g0.fighters.map(() => 0);
    for (let k = 0; k < 160; k++) {
      a.ff(2);
      const s = a.screen, g = s.game;
      g.fighters.forEach((f, i) => {
        if (![f.x, f.y, f.z, f.vx, f.vz].every(Number.isFinite)) out.warn.push('NaN J' + (i + 1) + ' t=' + g.time.toFixed(0));
        if (f.alive && f.y < -25) out.warn.push('sous le monde J' + (i + 1) + ' t=' + g.time.toFixed(0));
        const d = Math.hypot(f.x - last[i][0], f.z - last[i][1]);
        dist[i] += d; last[i] = [f.x, f.z];
        idle[i] = f.alive && d < 0.05 ? idle[i] + 2 : 0;
        if (idle[i] === 20 && !['danse', 'dragon'].includes(g0.meta.id)) out.warn.push('J' + (i + 1) + ' immobile 20 s à t=' + g.time.toFixed(0));
      });
      if (s.phase === 'results') break;
    }
    const s = a.screen, g = s.game;
    out.phase = s.phase; out.end = g.endReason; out.t = Math.round(g.time);
    out.dur = g.meta.duration;
    out.scores = g.fighters.map((f) => Math.round(g.rankScore(f) * 10) / 10);
    out.dist = dist.map((d) => Math.round(d));
    out.chars = g.fighters.map((f) => f.def.id).join(',');
    out.places = g.result ? g.result.sides.map((x) => x.place).join('') : '-';
    return out;
  });
  const tag = `${id} v${v} ${['ffa', '2v2', '1v3'][tm]} b${bl}`;
  const w = [...new Set(r.warn)].slice(0, 4);
  if (r.phase !== 'results') w.push('BLOQUÉ (phase ' + r.phase + ', t=' + r.t + ')');
  if (r.dur < 900 && r.t > r.dur + 5) w.push('dépasse la durée ' + r.t + '/' + r.dur);
  if (r.end === 'time' && r.scores.every((x) => x === 0) && !['cavale', 'balai', 'pomme', 'banquise', 'dalles', 'ring'].includes(id)) w.push('scores tous à 0');
  if (errors.length) w.push('ERREUR ' + [...new Set(errors)].slice(0, 2).join(' / '));
  console.log(tag.padEnd(24), `t=${r.t} ${r.end} places=${r.places} scores=${r.scores.join('/')} dist=${r.dist.join('/')}`, w.length ? ' ⚠ ' + w.join(' ; ') : '');
  if (w.length) issues.push(tag + ' : ' + w.join(' ; '));
}
console.log('\n=== PROBLÈMES (' + issues.length + ') ===\n' + issues.join('\n'));
await browser.close();
