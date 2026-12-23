// Premier lancement : vidéo d'accueil (facultative), choix du perso,
// entraînement en trois gestes, première vraie partie, récompense.
// Puis « Jouer » lance directement une partie rapide contre des bots.
import { h } from './dom.js';
import { wallet } from '../meta/shop.js';
import { store } from '../engine/util.js';
import { ROSTER } from '../characters/roster.js';
import { TEAM_MODES } from './setup.js';
import { gameById } from '../minigames/index.js';
import { Tuto } from '../minigames/tuto.js';
import { input } from '../input/input.js';
import { account } from '../meta/account.js';
import { settings } from '../engine/settings.js';
import { music, sfx, vol } from '../audio/audio.js';

export const onboarding = {
  done() { return !!store.get('onboarded', false) || (account.get ? (account.get().matches || 0) > 0 : false); },
  finish() { store.set('onboarded', true); },
};

// Le joueur de cet appareil avec son dernier perso, plus des bots.
function quickPlayers(app, bots = 3) {
  const last = store.get('lastChar', null);
  const me = last && ROSTER.some((r) => r.id === last.charId) ? last : { charId: ROSTER[0].id, skin: 'base' };
  const others = ROSTER.map((r) => r.id).filter((id) => id !== me.charId).sort(() => Math.random() - 0.5);
  app.session.players = [{ slot: 0, dev: input.lastDevice || 'kb1', charId: me.charId, skin: wallet.outfit(me.charId) },
    ...Array.from({ length: bots }, (_, i) => ({ slot: i + 1, dev: null, charId: others[i], skin: 'base' }))];
}

export function quickPlay(app) {
  quickPlayers(app);
  app.go(app.screens.match({ games: null, rounds: 3, teamMode: TEAM_MODES[0], botLevel: settings.botLevel ?? 1, chaos: 3, quick: true }));
}

export function startOnboarding(app) {
  app.go(new IntroVideo(() => app.go(app.screens.select({ then: () => tutorial(app), solo: true }))));
}

function tutorial(app) {
  const me = app.session.players.find((p) => p.dev) || app.session.players[0];
  store.set('lastChar', { charId: me.charId, skin: me.skin });
  app.session.players = [{ ...me, slot: 0 }];
  app.go(app.screens.match({ games: [Tuto], rounds: 1, teamMode: TEAM_MODES[0], botLevel: 0, chaos: 0, tutorial: true, after: () => firstMatch(app) }));
}

function firstMatch(app) {
  quickPlayers(app);
  app.go(app.screens.match({ games: [gameById('dalles')], rounds: 1, teamMode: TEAM_MODES[0], botLevel: 0, chaos: 0, first: true }));
}

// Vidéo d'accueil : docs/intro.mp4 si elle existe, sinon on passe aussitôt.
export class IntroVideo {
  noBack = true;
  constructor(next) { this.next = next; }
  enter(app) {
    this.app = app;
    music.stop?.();
    const v = h('video', { src: 'intro.mp4', playsinline: '', autoplay: '' });
    v.volume = Math.min(1, vol.master() * Math.max(vol.music() / 0.7, 0.0001));
    v.muted = v.volume === 0;
    this.el = h('div', { class: 'intro-video' }, v, h('button', { class: 'iv-skip', onclick: () => this.skip() }, 'Passer ▶'));
    v.addEventListener('ended', () => this.skip());
    v.addEventListener('error', () => this.skip());
    v.play?.().catch(() => { v.muted = true; v.play?.().catch(() => this.skip()); });
    app.ui.appendChild(this.el);
    this.t = 0;
  }
  skip() { if (this.gone) return; this.gone = true; sfx.confirm(); this.next(); }
  update(dt) { this.t += dt; if (this.t > 60) this.skip(); }
  onEvent(ev) { if (this.t > 0.5 && (ev.type === 'confirm' || ev.type === 'back' || ev.type === 'pause')) this.skip(); }
  exit() { this.el.remove(); }
}
