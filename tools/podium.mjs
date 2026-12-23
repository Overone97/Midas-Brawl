// Cadrage du podium : égalités, équipes et tailles d'écran.
// node tools/podium.mjs [sortie] ; vérifie que tout tient à l'écran, vainqueur au centre.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || '/tmp/mb-podium';
const CASES = [ // nom, taille, points par camp, paramètres
  ['egalite3', 1914, 944, [9, 4, 6, 4], '&human=1'], ['normal', 1280, 720, [9, 4, 6, 2], '&human=1'], ['sommet', 1366, 768, [7, 7, 7, 2], ''],
  ['equipes', 1920, 1080, [6, 3], '&teams=1'], ['coupe', 1280, 720, [9, 4, 6, 4], '&cup=6'], ['large', 844, 390, [9, 4, 6, 4], '&human=1'], ['hauteur', 390, 844, [9, 4, 6, 4], '&human=1'],
];
const only = process.argv[3] ? process.argv[3].split(',') : null;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
let bad = 0;
for (const [name, w, hh, pts, q] of CASES) {
  if (only && !only.includes(name)) continue;
  const page = await browser.newPage({ viewport: { width: w, height: hh } });
  page.on('pageerror', (e) => { bad++; console.log('ERREUR', name, e.message); });
  await page.addInitScript(() => localStorage.setItem('midas.onboarded', 'true'));
  await page.goto('file://' + process.cwd() + '/dist/index.html?demo=dalles&bots=1' + q);
  await page.waitForFunction(() => window.__midas && window.__midas.screen && window.__midas.screen.game, null, { timeout: 60000 });
  await page.evaluate((pts) => { const s = window.__midas.screen; [...s.points.keys()].forEach((t, i) => s.points.set(t, pts[i])); s.startPodium(); }, pts);
  await page.waitForTimeout(2500);
  const r = await page.evaluate(() => {
    const a = window.__midas, s = a.screen, st = a.stage;
    for (let i = 0; i < 600; i++) st.update(1 / 60);
    st.camera.updateMatrixWorld();
    const W = innerWidth, H = innerHeight, o = {};
    const P = s.podiumPts.map((p) => ({ ...st.project(p, o) }));
    const side = s.podiumEl.querySelector('.pod-side'), t = s.podiumEl.querySelector('.pod-title');
    const x0 = Math.min(...P.map((p) => p.x)), x1 = Math.max(...P.map((p) => p.x)), y0 = Math.min(...P.map((p) => p.y)), y1 = Math.max(...P.map((p) => p.y));
    const c = st.project(s.podiumPts[0].clone().set(0, 2, 0), o).x / W;
    const free = x1 <= side.offsetLeft || y1 <= side.offsetTop;
    return { ok: x0 >= 0 && x1 <= W && y1 <= H && y0 >= t.offsetTop + t.offsetHeight - 3 && free && Math.abs(c - 0.5) < 0.01, vainqueur: Math.round(c * 100) + ' %', scene: [x0, y0, x1, y1].map(Math.round).join(' '), ecran: W + 'x' + H };
  });
  if (!r.ok) bad++;
  console.log(name.padEnd(9), JSON.stringify(r));
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}-${name}.jpg`, type: 'jpeg', quality: 82 });
  await page.close();
}
console.log('PROBLÈMES', bad);
await browser.close();
