// Point d'entrée : crée le moteur, les écrans et la boucle principale.
import { cupOpts } from './modes/cups.js';
import { Stage } from './engine/stage.js';
import { FX } from './engine/fx.js';
import { input } from './input/input.js';
import { unlockAudio, music, audioState, applyVolumes } from './audio/audio.js';
import { settings } from './engine/settings.js';
import { SKINS } from './meta/shop.js';
import { HATS } from './characters/hats.js';
import { masksReady } from './characters/paint.js';
import { ROSTER } from './characters/roster.js';
import { renderPortraits, renderTurnaround, renderPoses, renderClip, renderWardrobe, clipModel } from './characters/model.js';
import { preloadModels } from './characters/assets.js';
import { onboarding, quickPlay, startOnboarding } from './ui/onboarding.js';
import { TitleScreen, MainMenu } from './ui/screens.js';
import { SelectScreen } from './ui/select.js';
import { VersusSetup, TEAM_MODES } from './ui/setup.js';
import { MatchScreen } from './modes/versus.js';
import { GAMES, gameById } from './minigames/index.js';
import { ShopScreen } from './ui/shop.js';
import { RankedScreen } from './ui/ranked.js';
import { PhonePad } from './ui/phonepad.js';
import { phones } from './net/phones.js';
import { ContactsScreen, presence, friends } from './ui/contacts.js';
import { profile } from './meta/profile.js';
import { OnlineMenu, OnlineLobby, JoinScreen, NetOverlay } from './ui/online.js';
import { ProfileScreen } from './ui/profile.js';
import { DailyScreen } from './ui/daily.js';
import { ChallengeScreen } from './ui/challenge.js';
import { DefiScreen } from './ui/defi.js';
import { defi, referral } from './meta/social.js';
import { cloud } from './net/cloud.js';
import { isTouch, isPadPage } from './engine/device.js';
import { touchUI } from './ui/touch.js';
import { InstallScreen, registerWorker } from './ui/install.js';

const canvas = document.getElementById('gl');
const stage = new Stage(canvas);
const fx = new FX(stage);

const app = {
  stage,
  fx,
  ui: document.getElementById('ui'),
  portraits: {},
  session: { players: [] },
  screen: null,
  lobby: null,
  screens: {
    select: (o) => new SelectScreen(o),
    versusSetup: () => new VersusSetup(),
    match: (o) => new MatchScreen(o),
    mainMenu: () => new MainMenu(),
    onlineMenu: (o) => new OnlineMenu(o),
    shop: () => new ShopScreen(),
    ranked: (o) => new RankedScreen(o),
    contacts: () => new ContactsScreen(),
    join: (code) => new JoinScreen(code),
    onlineLobby: (s) => new OnlineLobby(s),
    profile: () => new ProfileScreen(),
    daily: () => new DailyScreen(),
    challenge: (o) => new ChallengeScreen(o),
    install: () => new InstallScreen(),
    defi: (d, o) => new DefiScreen(d, o),
  },
  net: null,
  onboarding,
  quickPlay() { quickPlay(this); },
  startOnboarding() { startOnboarding(this); },
  // Petit message en haut de l'écran (hors combat).
  toast(text) { const t = document.createElement('div'); t.className = 'gtoast'; t.textContent = text; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); },
  go(next) {
    if (this.screen) this.screen.exit();
    this.screen = next;
    this.screenAge = 0;
    next.enter(this);
  },
};
window.__midas = app;
touchUI.start(app);
if (!isPadPage) registerWorker();
// iOS n'accepte de lancer le son qu'à la fin d'un toucher.
if (isTouch) for (const t of ['touchend', 'click']) document.addEventListener(t, unlockAudio, { capture: true, passive: true });
// Outils de test (galerie des personnages).
app.dev = { gameById, GAMES, TEAM_MODES, renderTurnaround, renderPoses, renderClip, clipModel, renderWardrobe, masksReady, ROSTER, SKINS, HATS, music, audioState, applyVolumes, settings };
// Avance rapide sans rendu (tests automatiques).
app.ff = (sec, ev) => {
  for (let i = 0; i < sec * 60; i++) {
    if (ev && i % 30 === 0) app.screen.onEvent({ type: ev, dev: 'kb1' });
    if (app.autoReady !== false && app.screen.readyAll) app.screen.readyAll();
    app.screen.update(1 / 60);
    fx.update(1 / 60);
  }
};

input.onActivity(() => {
  unlockAudio();
  if (app.screen && app.screen.onAnyKey) app.screen.onAnyKey();
});

// Paramètres de démonstration (tests automatiques) : ?demo=dalles&rounds=1
const params = new URLSearchParams(location.search);
const demo = params.get('demo');
function start() {
Object.assign(app.portraits, renderPortraits(ROSTER));
if (demo) {
  const G = gameById(demo);
  app.session.players = [0, 1, 2, 3].map((i) => ({ slot: i, dev: i === 0 && params.get('human') ? input.lastDevice : null, charId: ROSTER[(i * 2 + (Number(params.get('seed')) || 0)) % ROSTER.length].id }));
  app.go(new MatchScreen({
    games: G ? [G] : GAMES,
    variant: Number(params.get('variant') || 0),
    rounds: Number(params.get('rounds') || 1),
    teamMode: TEAM_MODES[Number(params.get('teams') || 0)],
    botLevel: Number(params.get('bots') || 2),
    chaos: Number(params.get('chaos') || 0),
    forceMod: params.get('mod'),
    finale: params.get('finale') !== '0',
    crownFirst: !!params.get('crown'),
    ...(cupOpts(params.get('cup')) || {}),
  }));
} else if (params.get('pad')) {
  // Ce téléphone devient une manette pour l'écran du jeu.
  app.go(new PhonePad(params.get('pad')));
} else if (params.get('defi') && defi.decode(params.get('defi'))) {
  // Lien de défi d'un ami : on arrive directement sur l'épreuve.
  app.go(new DefiScreen(defi.decode(params.get('defi'))));
} else if (params.get('salon')) {
  // Lien d'invitation : on rejoint directement le salon.
  app.go(new JoinScreen(params.get('salon')));
} else {
  app.go(new TitleScreen());
}
document.getElementById('boot')?.remove();
// Lien d'invitation d'un ami (?ami=CODE) : il devient ton ami et ton parrain.
if (params.get('ami') && referral.arrive(params.get('ami'), profile.code)) {
  friends.add(params.get('ami'));
  setTimeout(() => app.toast('Un ami t\'a invité ! Joue 3 parties pour gagner la tenue Or rose, pour toi et pour lui.'), 1500);
}
phones.app = app;
if (!demo && !params.get('pad')) { presence.start(app); cloud.init(app); }
}
app.cloud = cloud;
// Les vrais modèles 3D se chargent d'abord (barre de progression sur l'écran de démarrage).
const bootTxt = document.querySelector('#boot div:last-child');
if (params.get('pad') || params.get('nomodels')) start();
else preloadModels((d, n) => { if (bootTxt) bootTxt.textContent = 'Chargement des aventuriers… ' + Math.round((d / n) * 100) + ' %'; }).then(start);

let last = performance.now();
function frame(now) {
  if (!app.screen) { last = now; requestAnimationFrame(frame); return; }
  const rawMs = now - last;
  const dt = Math.max(0, Math.min(0.05, rawMs / 1000));
  last = now;
  const before = app.screen;
  input.poll(dt);
  const net = app.net;
  if (net && net.mode === 'match' && app.screen.opts && app.screen.opts.net === net) {
    // Partie en ligne : la simulation avance au rythme des images partagées ;
    // les touches locales ne servent qu'au menu « Quitter ? ».
    for (const ev of input.events) {
      if (net.overlay) { net.overlay.onEvent(ev); if (!net.overlay) break; }
      else if (ev.type === 'pause') { net.overlay = new NetOverlay(app, net); break; }
    }
    net.tick(dt);
  } else {
    if (net) net.tick(dt);
    // Un écran tout juste ouvert ignore les appuis pendant un court instant :
    // une même pression ne doit jamais valider deux écrans de suite.
    if (app.screen === before && app.screenAge > 0.15) {
      for (const ev of input.events) {
        app.screen.onEvent(ev);
        if (app.screen !== before) break;
      }
    }
    // Une partie en ligne qui vient d'être lancée n'avance qu'image par image.
    if (!(app.net && app.net.mode === 'match')) app.screen.update(dt);
  }
  app.screenAge += dt;
  if (app.touch) app.touch.update();
  if (app.noRender) { requestAnimationFrame(frame); return; }
  stage.update(dt);
  const k = fx.curK ?? 1;
  fx.update(dt * k);
  fx.curK = 1;
  stage.render();
  stage.trackFrame(rawMs);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
