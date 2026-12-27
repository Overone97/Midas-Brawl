// Réglages du Combat libre : mini-jeu, variante, manches, équipes, bots.
import { h } from './dom.js';
import { MenuList } from './menu.js';
import { GAMES, FAMILIES } from '../minigames/index.js';
import { CUP_NAMES, cupOpts, cupWins } from '../modes/cups.js';
import { ROSTER, SLOT_COLORS, TEAM_INFO } from '../characters/roster.js';
import { settings, saveSettings } from '../engine/settings.js';
import { BOT_LEVELS } from '../characters/fighter.js';
import { store } from '../engine/util.js';
import { buildLobby } from './lobby3d.js';
import { hints } from './screens.js';

export const TEAM_MODES = [
  { id: 'ffa', name: 'Chacun pour soi', teams: [0, 1, 2, 3] },
  { id: '2v2', name: '2 contre 2', teams: [0, 0, 1, 1] },
  { id: '1v3', name: '1 contre 3', teams: [0, 1, 1, 1] },
];
export const ROUNDS = [1, 3, 5, 7];
// Roue du chaos : toutes les 3 manches, à chaque manche, ou jamais.
// Carte d'une coupe : ses 4 manches dans l'ordre et les victoires déjà obtenues.
export function cupCard(cup) {
  const won = cupWins.get()[cup.id] || 0;
  return h('div', { class: 'game-card cup-card', style: { '--cc': cup.color } },
    h('span', { class: 'fam', style: { background: cup.color } }, 'Coupe de Midas · 4 manches'),
    h('h3', {}, cup.name),
    h('p', {}, cup.desc),
    h('ol', { class: 'cup-games' }, cup.games.map((id) => h('li', {}, (GAMES.find((g) => g.meta.id === id) || { meta: { name: id } }).meta.name))),
    h('p', { class: 'cup-won' }, won ? 'Remportée ' + won + ' fois' : 'Jamais remportée : le trophée t\'attend !'));
}

export const CHAOS_EVERY = [3, 1, 0];
export const CHAOS_NAMES = ['Toutes les 3 manches', 'À chaque manche', 'Désactivée'];
// Finale entre ex æquo après la dernière manche (cfg.finale : 0 = oui, 1 = non).
export const FINALE_NAMES = ['Oui', 'Non'];

export function isVariantUnlocked(gameId) {
  return !!store.get('unlocks', {})[gameId + ':hard'];
}

export class VersusSetup {
  enter(app) {
    this.app = app;
    app.lobby = buildLobby(app);
    const cfg = (app.session.versus = Object.assign({ game: 0, variant: 0, rounds: 1, teams: 0, bots: settings.botLevel }, app.session.versus || {}));
    const gameNames = ['Au hasard', ...GAMES.map((g) => g.meta.name)];
    this.menu = new MenuList([
      { label: 'Coupe de Midas', options: CUP_NAMES, value: cfg.cup | 0, onChange: (v) => { cfg.cup = v; this.cupRows(); this.refresh(); } },
      { label: 'Mini-jeu', options: gameNames, value: cfg.game, onChange: (v) => { cfg.game = v; this.refresh(); } },
      { label: 'Variante', options: ['Normale', 'Corsée'], value: cfg.variant, isLocked: (v) => v === 1 && !this.variantOk(), onChange: (v) => { cfg.variant = v; this.refresh(); } },
      { label: 'Manches', options: ROUNDS.map(String), value: cfg.rounds, onChange: (v) => { cfg.rounds = v; } },
      { label: 'Équipes', options: TEAM_MODES.map((t) => t.name), value: cfg.teams, onChange: (v) => { cfg.teams = v; this.refresh(); } },
      { label: 'Roue du chaos', options: CHAOS_NAMES, value: cfg.chaos | 0, onChange: (v) => { cfg.chaos = v; } },
      { label: 'Finale si égalité', options: FINALE_NAMES, value: cfg.finale | 0, onChange: (v) => { cfg.finale = v; } },
      { label: 'Niveau des bots', options: BOT_LEVELS.map((b) => b.name), value: cfg.bots, onChange: (v) => { cfg.bots = v; settings.botLevel = v; saveSettings(); } },
      { label: 'Lancer le combat !', big: true, onSelect: () => this.launch() },
    ], { onBack: () => app.go(app.screens.select({})) });
    this.info = h('div', { class: 'setup-info' });
    this.el = h('div', { class: 'screen setup' },
      h('div', { class: 'panel' }, h('h2', {}, 'Combat libre'), this.menu.el),
      this.info,
      hints([['◀ ▶', 'Modifier'], ['Valider', 'Choisir'], ['Retour', 'Persos']]));
    app.ui.appendChild(this.el);
    this.refresh();
  }

  // En coupe, le mini-jeu et le nombre de manches sont imposés : lignes grisées.
  cupRows() {
    if (!this.menu) return;
    const on = !!this.menu.items[0].value;
    let ch = false;
    for (const it of this.menu.items) if ((it.label === 'Mini-jeu' || it.label === 'Manches') && !!it.disabled !== on) { it.disabled = on; ch = true; }
    if (ch) this.menu.render();
  }

  variantOk() {
    const cfg = this.app.session.versus;
    const co = cupOpts(cfg.cup);
    if (co) return co.games.every((g) => isVariantUnlocked(g.meta.id));
    if (cfg.game === 0) return GAMES.every((g) => isVariantUnlocked(g.meta.id));
    return isVariantUnlocked(GAMES[cfg.game - 1].meta.id);
  }

  refresh() {
    this.cupRows();
    const cfg = this.app.session.versus;
    const info = this.info;
    info.innerHTML = '';
    const co = cupOpts(cfg.cup);
    const g = cfg.game > 0 ? GAMES[cfg.game - 1].meta : null;
    if (co) info.appendChild(cupCard(co.cup));
    else if (g) {
      const fam = FAMILIES[g.family];
      info.appendChild(h('div', { class: 'game-card' },
        h('span', { class: 'fam', style: { background: fam.color } }, fam.name),
        h('h3', {}, g.name),
        h('p', {}, g.rule),
        h('div', { class: 'gc-controls' }, h('span', {}, h('kbd', {}, 'Action'), g.controls.action), h('span', {}, h('kbd', {}, 'Saut'), g.controls.jump))));
    } else {
      info.appendChild(h('div', { class: 'game-card' }, h('span', { class: 'fam', style: { background: '#c77dff' } }, 'Surprise'), h('h3', {}, 'Au hasard'), h('p', {}, 'Un mini-jeu différent à chaque manche, tiré parmi les ' + GAMES.length + ' disponibles.')));
    }
    if (cfg.variant === 1 && !this.variantOk()) {
      info.appendChild(h('p', { class: 'lock-note' }, '🔒 La variante corsée se débloque en gagnant une fois ce mini-jeu en Normale.'));
    }
    const mode = TEAM_MODES[cfg.teams];
    const teamsRow = h('div', { class: 'teams-row' });
    this.app.session.players.forEach((p, i) => {
      const c = ROSTER.find((r) => r.id === p.charId);
      const team = mode.teams[i];
      teamsRow.appendChild(h('div', { class: 'tm', style: { '--pc': SLOT_COLORS[i], '--tc': cfg.teams ? TEAM_INFO[team].color : SLOT_COLORS[i] } },
        h('img', { src: this.app.portraits[c.id] || '' }),
        h('b', {}, p.dev ? 'J' + (i + 1) : 'CPU'),
        h('span', {}, c.name),
        cfg.teams ? h('em', {}, TEAM_INFO[team].name) : null));
    });
    info.appendChild(teamsRow);
  }

  launch() {
    const cfg = this.app.session.versus;
    if (cfg.variant === 1 && !this.variantOk()) cfg.variant = 0;
    this.app.go(this.app.screens.match({
      games: cfg.game === 0 ? null : [GAMES[cfg.game - 1]],
      variant: cfg.variant,
      rounds: ROUNDS[cfg.rounds],
      ...(cupOpts(cfg.cup) || {}),
      teamMode: TEAM_MODES[cfg.teams],
      botLevel: cfg.bots,
      chaos: CHAOS_EVERY[cfg.chaos | 0],
      finale: !cfg.finale,
    }));
  }

  update(dt) { this.app.lobby.update(dt); }
  onEvent(ev) { this.menu.handle(ev); }
  exit() { this.el.remove(); }
}
