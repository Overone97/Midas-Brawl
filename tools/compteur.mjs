// Compteur anonyme : les bons évènements partent, et rien qui identifie un joueur.
// node tools/compteur.mjs
import { createRequire } from 'node:module';
import { startApiMock } from './api-mock.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const api = startApiMock(4023);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const errors = [];
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => { localStorage.setItem('midas.onboarded', 'true'); localStorage.setItem('midas.name', '"Zorglub"'); });
await page.goto('file://' + process.cwd() + '/dist/index.html?nomodels=1&api=http://127.0.0.1:4023');
await page.waitForFunction(() => window.__midas && window.__midas.screen, null, { timeout: 60000 });
await page.evaluate(() => { window.__midas.noRender = true; });

// Lance un combat, joue le scénario, rend les évènements reçus par le serveur.
const run = async (what, expected, opts, humans, steps) => {
  api.compte.length = 0;
  await page.evaluate(({ opts, humans, steps }) => {
    const a = window.__midas, { gameById, TEAM_MODES, ROSTER } = a.dev;
    const end = () => { for (let k = 0; k < 60 && a.screen.phase !== 'results'; k++) a.ff(5); };
    const toPodium = () => { for (let k = 0; k < 200 && a.screen.phase !== 'podium'; k++) { a.ff(5); if (a.screen.phase === 'results') a.screen.continue(); } };
    const pause = (label) => { a.screen.openPause(); a.screen.pauseMenu.items.find((i) => i && i.label === label).onSelect(); };
    a.session.players = [0, 1, 2, 3].map((i) => ({ slot: i, dev: ['kb1', 'kb2'][i < humans ? i : 9] || null, charId: ROSTER[i].id }));
    a.go(a.screens.match({ rounds: 1, variant: 0, teamMode: TEAM_MODES[0], botLevel: 2, chaos: 0, ...opts, games: opts.games ? opts.games.map(gameById) : null }));
    for (const s of steps) if (s === 'end') end(); else if (s === 'podium') toPodium(); else if (s === 'menu') a.go(a.screens.mainMenu()); else pause(s);
  }, { opts, humans, steps });
  await page.waitForTimeout(500);
  const got = api.compte.map((e) => e.p_evenement + ':' + e.p_jeux.join('+') + ':' + e.p_contexte).sort().join(' ');
  const ok = got === expected.split(' ').filter(Boolean).sort().join(' ');
  console.log((ok ? 'ok   ' : 'RATÉ ') + what + (ok ? '' : '\n  attendu ' + expected + '\n  reçu    ' + got));
  if (!ok) errors.push(what);
  for (const e of api.compte) if (Object.keys(e).sort().join() !== 'p_contexte,p_evenement,p_jeux') errors.push('champ en trop : ' + JSON.stringify(e));
};
const one = { games: ['reflexe'] };
await run('quitter en pleine manche', 'choisie:reflexe:seul lancee:reflexe:seul quittee:reflexe:seul', one, 1, ['Quitter le combat']);
await run('recommencer puis finir la manche', 'choisie:reflexe:amis lancee:reflexe:amis recommencee:reflexe:amis lancee:reflexe:amis passee:reflexe:amis', one, 2, ['Recommencer la manche', 'Finir la manche maintenant', 'end', 'menu']);
await run('coupe jusqu\'au podium', 'lancee:reflexe:seul finie:reflexe:seul lancee:compte:seul finie:compte:seul combat:reflexe+compte:seul', { games: ['reflexe', 'compte'], sequence: true, rounds: 2 }, 1, ['podium']);
await run('combat enchaîné', 'enchaine:reflexe+compte:seul choisie:reflexe:seul lancee:reflexe:seul quittee:reflexe:seul', one, 1, ['menu']);
await run('entraînement : rien', '', { ...one, tutorial: true }, 1, ['menu']);
await run('combat de bots seuls : rien', '', one, 0, ['menu']);
await run('invité en ligne : rien (l\'hôte compte)', '', { ...one, net: { isHost: false } }, 1, ['menu']);
await run('hôte en ligne', 'choisie:reflexe:enligne lancee:reflexe:enligne quittee:reflexe:enligne', { ...one, net: { isHost: true } }, 1, ['menu']);
// Serveur en panne : le jeu continue.
api.close();
await run('serveur coupé : le jeu continue', '', one, 1, ['Quitter le combat']);
console.log('ERREURS', errors.length ? errors.join('\n') : 'aucune');
await browser.close();
process.exit(errors.length ? 1 : 0);
