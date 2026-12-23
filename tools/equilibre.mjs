// Équilibrage des jeux de mémoire et du dragon : beaucoup de manches simulées
// avec le vrai code, sans image. Usage : node tools/equilibre.mjs [manches] [vole,danse,dragon]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const N = Number(process.argv[2] || 40), ids = (process.argv[3] || 'vole,danse,dragon').split(',');
const run = async (id, variant) => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
  page.on('pageerror', (e) => console.log('ERREUR', e.message));
  await page.addInitScript(() => localStorage.setItem('midas.onboarded', 'true'));
  await page.goto(`file://${process.cwd()}/dist/index.html?demo=${id}&nomodels=1&variant=${variant}&seed=${process.env.SEED || 0}`);
  await page.waitForFunction(() => window.__midas?.screen, null, { timeout: 60000 });
  const lines = await page.evaluate(([id, variant, N]) => {
    const a = window.__midas; a.noRender = true;
    const out = [], pc = (x, n) => (n ? Math.round((x / n) * 100) + ' %' : '-');
    // setup(g) règle les joueurs, watch(g) relève à chaque pas ; renvoie les manches.
    const play = (setup, watch, end) => {
      let time = 0, first = 0; const wins = [0, 0, 0, 0];
      for (let n = 0; n < N; n++) {
        const s = a.screen; s.paused = true; s.roundNo = 0; s.nextRound(); s.paused = true;
        const g = s.game; setup(g); g.spawn(); g.start();
        for (let k = 0; k < 60 * 200 && g.state === 'play'; k++) { g.step(1 / 60); watch?.(g); }
        time += g.time; first += Math.min(g.time, ...g.fighters.map((f) => f.elimTime));
        const top = g.result.sides.filter((x) => x.place === 1);
        for (const x of top) wins[x.fighters[0].slot] += 1 / top.length;
        end?.(g);
      }
      return { t: Math.round(time / N) + ' s (1re sortie ' + Math.round(first / N) + ' s)', wins };
    };
    const NAMES = ['débutant', 'moyen', 'fort'];
    if (id === 'dragon') {
      // Profils : [nom, remplissage visé, imprécision, appuis par seconde]
      const prof = [['prudent', 0.72, 0.05, 5], ['équilibré', 0.88, 0.06, 5], ['tête brûlée', 0.97, 0.06, 6], ['spam sans arrêt', 9, 0, 11]];
      const slow = [['lent 3,5/s', 0.88, 0.06, 3.5], ['moyen 5/s', 0.88, 0.06, 5], ['rapide 7/s', 0.88, 0.06, 7], ['très rapide 10/s', 0.88, 0.06, 10]];
      for (const P of [prof, slow]) {
        const cm = [0, 0, 0, 0], boom = [0, 0, 0, 0];
        const r = play((g) => { g.botBlow = (f) => {
          const [, aim, no, rate] = P[f.slot];
          if (f.aim == null) f.aim = aim + (Math.random() + Math.random() - 1) * no * 1.6;
          if (g.time < f.nextT) return;
          if (f.air / g.limit < f.aim) { g.onAction(f); f.nextT = g.time + (0.85 + Math.random() * 0.3) / rate; } else f.nextT = g.time + 0.2;
        }; }, null, (g) => g.fighters.forEach((f, i) => { cm[i] += g.size(f); boom[i] += f.bursts; }));
        P.forEach((p, i) => out.push(`  ${p[0].padEnd(18)} victoires ${pc(r.wins[i], N).padStart(5)} · taille ${Math.round(cm[i] / N)} cm · éclatements ${(boom[i] / N).toFixed(1)}`));
      }
      return out;
    }
    const mix = play((g) => g.fighters.forEach((f, i) => { f.botLevel = [0, 1, 1, 2][i]; }));
    out.push(`  mélange débutant/moyen/moyen/fort : ${mix.t} · victoires ${mix.wins.map((w) => pc(w, N)).join(' / ')}`);
    for (const lv of [0, 1, 2]) {
      const ok = {}, all = {}; let last = 0;
      const r = play((g) => { last = 0; g.fighters.forEach((f) => { f.botLevel = lv; }); }, (g) => {
        const ph = id === 'vole' ? 'reveal' : 'judge', n = id === 'vole' ? g.cfg.n : g.len;
        if (g.phase === ph && last !== n) { last = n; for (const f of g.fighters) if (f.alive) { all[n] = (all[n] || 0) + 1; if (id === 'vole' ? f.pad === g.good : !f.out) ok[n] = (ok[n] || 0) + 1; } }
      });
      out.push(`  4 joueurs ${NAMES[lv].padEnd(9)} : ${r.t} · réussite par longueur ${Object.keys(all).map((n) => n + ' = ' + pc(ok[n] || 0, all[n])).join(', ')}`);
    }
    return out;
  }, [id, variant, N]);
  await browser.close();
  return `${id}${variant ? ' (corsée)' : ''}\n${lines.join('\n')}`;
};
const jobs = ids.flatMap((id) => [0, 1].map((v) => () => run(id, v)));
const res = [];
await Promise.all([0, 1, 2].map(async () => { while (jobs.length) res.push(await jobs.shift()()); }));
console.log(res.sort().join('\n'));
