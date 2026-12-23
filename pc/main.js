// Midas Brawl pour Windows : petit lanceur (mise à jour), puis le jeu dans sa fenêtre.
const { app, BrowserWindow, Menu, ipcMain, net, powerSaveBlocker, protocol, screen, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { Contenu } = require('./contenu.js');

const SITE = 'https://overone97.github.io/Midas-Brawl/docs/';
const JEU = 'midas://jeu/';
const SCHEMA = 'midasbrawl';
// --essai=<dossier> : contrôle automatique (capture + rapport, puis fermeture).
const essai = (process.argv.find((a) => a.startsWith('--essai=')) || '').slice(8);

protocol.registerSchemesAsPrivileged([{ scheme: 'midas', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
app.commandLine.appendSwitch('force_high_performance_gpu');
if (essai) {
  app.commandLine.appendSwitch('enable-unsafe-swiftshader');
  app.setPath('userData', path.join(essai, 'profil'));
}

let jeu = null, lanceur = null, connexion = null, connexionPrete = false;

// --- Réglages de la fenêtre (plein écran ou non, taille) ---
const fichierReglages = () => path.join(app.getPath('userData'), 'fenetre.json');
function lireReglages() { try { return JSON.parse(fs.readFileSync(fichierReglages(), 'utf8')) || {}; } catch { return {}; } }
function garderReglages() {
  if (!jeu || jeu.isDestroyed()) return;
  try { fs.writeFileSync(fichierReglages(), JSON.stringify({ plein: jeu.isFullScreen(), agrandie: jeu.isMaximized(), zone: jeu.getNormalBounds() })); } catch { /* disque plein : tant pis */ }
}

const ouvrirDehors = (url) => { try { if (new URL(url).protocol === 'https:') shell.openExternal(url); } catch { /* adresse invalide */ } };

// --- Retour de la connexion Google : midasbrawl://connexion?code=… ---
function recevoirLien(argv) {
  const lien = argv.find((a) => a.startsWith(SCHEMA + '://'));
  if (!lien) return;
  let u;
  try { u = new URL(lien); } catch { return; }
  if (u.hostname !== 'connexion') return;
  const code = u.searchParams.get('code'), error = u.searchParams.get('error');
  if (code && /^[\w-]{8,256}$/.test(code)) connexion = { code };
  else if (error && /^[\w-]{1,64}$/.test(error)) connexion = { error };
  transmettreConnexion();
}
function transmettreConnexion() {
  if (!connexion || !connexionPrete || !jeu) return;
  jeu.webContents.send('connexion', connexion);
  connexion = null;
}

function ouvrirLanceur() {
  lanceur = new BrowserWindow({
    width: 560, height: 340, frame: false, resizable: false, center: true, show: false, backgroundColor: '#1a0e3a',
    title: 'Midas Brawl', icon: path.join(__dirname, 'ressources/icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  lanceur.once('ready-to-show', () => lanceur && lanceur.show());
  lanceur.on('closed', () => { lanceur = null; });
  return lanceur.loadFile(path.join(__dirname, 'lanceur.html'));
}
const etat = (texte, part = null) => { if (lanceur) lanceur.webContents.send('etat', { texte, part }); };

function ouvrirJeu() {
  const r = lireReglages();
  const zone = r.zone && screen.getAllDisplays().some(({ workArea: w }) => r.zone.x < w.x + w.width - 80 && r.zone.x + r.zone.width > w.x + 80 && r.zone.y >= w.y - 10 && r.zone.y < w.y + w.height - 80) ? r.zone : { width: 1280, height: 720 };
  jeu = new BrowserWindow({
    ...zone, minWidth: 960, minHeight: 540, show: false, backgroundColor: '#1a0e3a',
    title: 'Midas Brawl', icon: path.join(__dirname, 'ressources/icon.png'), fullscreen: !essai && r.plein !== false,
    // backgroundThrottling : l'hôte d'une partie en ligne ne fige pas ses amis en changeant de fenêtre.
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required', spellcheck: false },
  });
  if (r.agrandie && r.plein === false) jeu.maximize();
  const wc = jeu.webContents;
  wc.setWindowOpenHandler(({ url }) => { ouvrirDehors(url.startsWith(JEU) ? SITE + url.slice(JEU.length) : url); return { action: 'deny' }; });
  wc.on('will-navigate', (e) => { if (!e.url.startsWith(JEU)) { e.preventDefault(); ouvrirDehors(e.url); } });
  wc.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) connexionPrete = false; });
  wc.on('before-input-event', (e, k) => {
    if (k.type === 'keyDown' && !k.isAutoRepeat && (k.key === 'F11' || (k.alt && k.key === 'Enter'))) { e.preventDefault(); basculerPleinEcran(); }
  });
  // Carte graphique ou page en panne : on relance le jeu au lieu d'un écran noir.
  wc.on('render-process-gone', (_e, d) => { if (d.reason !== 'clean-exit' && jeu) wc.reload(); });
  jeu.on('close', garderReglages);
  jeu.on('closed', () => { jeu = null; });
  jeu.once('ready-to-show', () => { jeu.show(); jeu.focus(); if (lanceur) lanceur.close(); });
  // À la manette, Windows croit le joueur absent : l'écran ne doit pas s'éteindre.
  powerSaveBlocker.start('prevent-display-sleep');
  return jeu.loadURL(JEU);
}
function basculerPleinEcran() { if (jeu) { jeu.setFullScreen(!jeu.isFullScreen()); garderReglages(); } }

const duJeu = (f) => (e, ...a) => { if (jeu && e.sender === jeu.webContents && e.senderFrame === jeu.webContents.mainFrame) f(...a); };
ipcMain.on('quitter', duJeu(() => jeu.close()));
ipcMain.on('plein-ecran', duJeu(basculerPleinEcran));
ipcMain.on('ouvrir', duJeu(ouvrirDehors));
ipcMain.on('pret-connexion', duJeu(() => { connexionPrete = true; transmettreConnexion(); }));

async function demarrer() {
  Menu.setApplicationMenu(null);
  if (app.isPackaged && !essai) app.setAsDefaultProtocolClient(SCHEMA);
  const permis = new Set(['clipboard-sanitized-write', 'fullscreen', 'pointerLock']);
  session.defaultSession.setPermissionRequestHandler((_wc, p, ok) => ok(permis.has(p)));
  session.defaultSession.setPermissionCheckHandler((_wc, p) => permis.has(p));

  const contenu = new Contenu({
    livre: app.isPackaged ? path.join(process.resourcesPath, 'jeu') : path.join(__dirname, '../docs'),
    dossier: path.join(app.getPath('userData'), 'jeu'),
    site: SITE,
    fetch: (url, o) => net.fetch(url, o),
  });
  protocol.handle('midas', (req) => (new URL(req.url).host === 'jeu' ? contenu.servir(req) : new Response(null, { status: 404 })));

  await ouvrirLanceur();
  const mini = new Promise((ok) => setTimeout(ok, 900));
  let maj = 'à jour';
  etat('Recherche de nouveautés…');
  try {
    if (await contenu.mettreAJour((p) => etat('Téléchargement des nouveautés… ' + Math.round(p * 100) + ' %', p))) maj = 'mise à jour';
  } catch (e) { maj = 'hors ligne : ' + e.message; console.warn('Mise à jour du jeu :', e.message); }
  etat('Ouverture des portes du temple…', 1);
  await mini;
  // Lanceur fermé par le joueur pendant l'attente : on ne lui impose pas le jeu.
  if (!lanceur) { app.quit(); return; }
  const erreurs = [];
  if (essai) app.on('web-contents-created', (_e, wc) => wc.on('console-message', (m) => { if (m.level === 'error') erreurs.push(m.message); }));
  await ouvrirJeu();
  if (essai) return controler(erreurs, maj, contenu.actuel.date);

  // Le programme lui-même change rarement : téléchargé en silence, posé à la fermeture.
  if (app.isPackaged) {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.on('error', (e) => console.warn('Mise à jour du programme :', e && e.message));
    autoUpdater.checkForUpdates().catch(() => {});
  }
}

async function controler(erreurs, maj, date) {
  const js = (c) => jeu.webContents.executeJavaScript(c);
  let pret = false;
  for (let i = 0; i < 120 && !pret; i++) { await new Promise((ok) => setTimeout(ok, 1000)); pret = await js('!!(window.__midas && window.__midas.screen)'); }
  await new Promise((ok) => setTimeout(ok, 4000));
  const rapport = pret ? await js(`(async () => {
    const r = await fetch('music/accueil.mp3', { headers: { range: 'bytes=100-199' } });
    // Le vrai serveur accepte-t-il l'application ? (lecture seule, aucun compte créé)
    const c = window.__midas.cloud.cfg;
    const serveur = c ? await fetch(c.url + '/auth/v1/settings', { headers: { apikey: c.key } }).then(async (x) => x.status + ' google=' + (await x.json()).external?.google).catch((e) => String(e)) : 'sans';
    window.__midas.go(window.__midas.screens.mainMenu());
    await new Promise((ok) => setTimeout(ok, 3000));
    return { adresse: location.href, serveur, sauvegarde: window.__midas.cloud.state, config: !!window.__midas.cloud.cfg, pont: Object.keys(window.midasPC), menu: window.__midas.screen.menu.items.map((i) => i.label), manettes: navigator.getGamepads().length, son: r.status + ' ' + (await r.arrayBuffer()).byteLength, stockage: (localStorage.setItem('x', '1'), localStorage.getItem('x')), node: typeof require };
  })()`) : {};
  fs.writeFileSync(path.join(essai, 'capture.png'), (await jeu.webContents.capturePage()).toPNG());
  fs.writeFileSync(path.join(essai, 'rapport.json'), JSON.stringify({ pret, version: app.getVersion(), maj, date, ...rapport, erreurs }, null, 1));
  app.exit(pret && !erreurs.length ? 0 : 1);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  recevoirLien(process.argv);
  app.on('second-instance', (_e, argv) => {
    const f = jeu || lanceur;
    if (f) { if (f.isMinimized()) f.restore(); f.focus(); }
    recevoirLien(argv);
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(demarrer).catch((e) => { console.error(e); require('electron').dialog.showErrorBox('Midas Brawl', 'Le jeu n\'a pas pu démarrer. Réinstalle-le, puis réessaie.\n\n' + e.message); app.exit(1); });
}
