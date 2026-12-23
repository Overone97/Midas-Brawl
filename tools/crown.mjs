// Numéro de la couronne au podium, en planche : node tools/crown.mjs sortie.jpg ID[+ID...][:coupe] [temps,...]
// VIDEO=1 : une image par temps (sortie-0000.jpg...), sans légende, pour un film.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out = '/tmp/mb-crown.jpg', who = 'orso', times = '0.8,1.5,1.9,2.8,3.95,5.2,5.9,6.7,7.4,8.1,9.4,12.6'] = process.argv.slice(2);
const ts = times.split(',').map(Number), video = process.env.VIDEO;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 640, height: 640 } });
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.addInitScript(() => localStorage.setItem('midas.onboarded', 'true'));
const tiles = [];
for (const w of who.split(',')) {
  const [names, cup] = w.split(':'), ids = names.split('+');
  await page.goto('file://' + process.cwd() + '/dist/index.html?demo=dalles&bots=1' + (cup ? '&cup=6' : ''));
  await page.waitForFunction(() => window.__midas && window.__midas.screen && window.__midas.screen.game, null, { timeout: 60000 });
  tiles.push(...await page.evaluate(({ ids, ts, size, label }) => {
    const a = window.__midas, st = a.stage, R = a.dev.ROSTER;
    const rest = R.map((r) => r.id).filter((x) => !ids.includes(x));
    a.session.players = [0, 1, 2, 3].map((i) => ({ slot: i, dev: null, charId: ids[i] || rest[i] }));
    const S = a.screen.constructor, o = a.screen.opts; a.go(new S(o));
    const s = a.screen; a.noRender = true; [...s.points.keys()].forEach((t, i) => s.points.set(t, i < ids.length ? 9 : 5 - i)); s.startPodium();
    a.go = () => {}; const real = s.update.bind(s); s.update = () => {}; a.ui.style.display = 'none';
    s.emotes.maybeBot = () => {};
    const V = s.podiumPts[0].constructor, c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), res = [];
    let t = 0; const n = ids.length;
    for (const x of ts) {
      while (t < x) { real(1 / 60); a.fx.update(1 / 60); t += 1 / 60; }
      st.camera.position.set(0, 4.2, n > 1 ? 9 : 6.8); st.camera.lookAt(new V(0, 3.7, 0)); st.render();
      g.drawImage(st.renderer.domElement, 0, 0, size, size); g.fillStyle = '#fff'; g.font = '14px sans-serif'; if (label) g.fillText(ids.join('+') + ' ' + x, 6, 16);
      res.push(c.toDataURL('image/jpeg', 0.88).split(',')[1]);
    }
    return res;
  }, { ids, ts, size: video ? 600 : 300, label: !video }));
}
await browser.close();
if (video) tiles.forEach((d, i) => writeFileSync(`${out}-${String(i).padStart(4, '0')}.jpg`, Buffer.from(d, 'base64')));
else { // planche
  const b2 = await chromium.launch(), p = await b2.newPage({ viewport: { width: 300 * Math.min(ts.length, 6), height: 300 * Math.ceil(tiles.length / Math.min(ts.length, 6)) } });
  await p.setContent('<body style="margin:0;font-size:0">' + tiles.map((d) => `<img src="data:image/jpeg;base64,${d}">`).join(''));
  await p.screenshot({ path: out, type: 'jpeg', quality: 88 }); await b2.close();
}
