// Mode Combat libre : enchaîne les manches, compte les points par camp,
// affiche les résultats et termine sur un podium animé.
import * as THREE from 'three';
import { h, crownIcon } from '../ui/dom.js';
import { MenuList } from '../ui/menu.js';
import { Hud, introCard, countdown } from '../ui/hud.js';
import { Fighter } from '../characters/fighter.js';
import { input } from '../input/input.js';
import { byId, TEAM_INFO } from '../characters/roster.js';
import { GAMES } from '../minigames/index.js';
import { buildBackdrop } from '../engine/backdrop.js';
import { decorCrown } from '../minigames/decor.js';
import { music, sfx, cry, trackFor } from '../audio/audio.js';
import { isTouch } from '../engine/device.js';
import { store, pick } from '../engine/util.js';
import { wallet, LEGEND, ROUND_COINS, PODIUM_BONUS, crownsFor } from '../meta/shop.js';
import { ranked, rankOf } from '../meta/ranked.js';
import { rankOnline } from '../net/rankonline.js';
import { Compteur } from '../net/compteur.js';
import { LOOT_VALUE } from '../minigames/base.js';
import { pickChaos, chaosWheel, WHEEL_TIME, CHAOS_MODS } from './chaos.js';
import { Emotes } from '../ui/emotes.js';
import { trophy, cupWins } from './cups.js';
import { badges } from '../meta/badges.js';
import { challenge, challengeScore, todayChallenge } from '../meta/challenge.js';
import { referral } from '../meta/social.js';
import { sendDefi } from '../ui/defi.js';
import { profile } from '../meta/profile.js';
import { presence } from '../ui/contacts.js';
import { CrownPlay } from '../characters/crownplay.js';
import { phones } from '../net/phones.js';
import { account, levelOf, ROUND_XP, MATCH_XP, MATCH_WIN_XP } from '../meta/account.js';

const STEP = 1 / 60;
const READY_MIN = 0.7, READY_WAIT = 20, READY_WAIT_ABSENT = 4, READY_WAIT_NET = 45;
const PLACE_POINTS = [4, 2, 1, 0];
const ORD = ['1er', '2e', '3e', '4e'];
const SUDDEN_GAME = 'peinture';
const FINALES_MAX = 3; // au-delà, la première place est partagée
const CUP_BONUS = 100;

export class MatchScreen {
  noBack = true;
  constructor(opts) {
    this.opts = opts;
    this.teamMode = opts.teamMode;
  }

  enter(app) {
    this.app = app;
    app.lobby = null;
    input.claimed = new Set(app.session.players.filter((p) => p.dev).map((p) => input.real(p.dev)));
    this.fighters = app.session.players.map((p) => new Fighter({
      slot: p.slot, def: byId(p.charId), dev: p.dev, botLevel: this.opts.botLevel, team: this.teamMode.teams[p.slot], skin: p.skin, rankLevel: !p.dev && this.opts.ranked ? p.rankLevel : 0,
    }));
    this.points = new Map();
    this.wins = new Map();
    for (const f of this.fighters) { this.points.set(f.team, 0); this.wins.set(f.team, 0); }
    this.roundNo = 0;
    this.lastGame = null;
    this.paused = false;
    this.absent = new Set();
    this.emotes = new Emotes();
    this.compteur = new Compteur(this.opts, this.fighters);
    // Statistiques du combat pour les badges (joueurs de cet appareil).
    this.mstats = { kos: 0, elims: 0, steals: 0, loot: 0, rounds: 0, roundWins: 0, chaosWins: 0, won: false, first: !!this.opts.first };
    this.nextRound();
  }

  sideName(team) {
    if (this.teamMode.id === 'ffa') {
      const f = this.fighters.find((x) => x.team === team);
      return f.def.name + (this.opts.ranked ? (f.isBot ? ' · ' + f.label : ' · Toi') : '');
    }
    return TEAM_INFO[team].name;
  }

  sideColor(team) {
    if (this.teamMode.id === 'ffa') return this.fighters.find((f) => f.team === team).color;
    return TEAM_INFO[team].color;
  }

  cleanupRound() {
    if (this.hud) { this.hud.dispose(); this.hud = null; }
    if (this.card) { this.card.el.remove(); this.card = null; }
    if (this.resultsEl) { this.resultsEl.remove(); this.resultsEl = null; }
    if (this.wheel) { this.wheel.remove(); this.wheel = null; }
    if (this.game) { this.game.dispose(); this.game = null; }
    this.app.stage.clearWorld();
    this.app.fx.clear();
  }

  nextRound() {
    this.cleanupRound();
    this.roundNo++;
    const pool = this.opts.games || GAMES;
    let G = pick(pool);
    if (pool.length > 1) while (G === this.lastGame) G = pick(pool);
    if (this.opts.sequence) G = pool[(this.roundNo - 1) % pool.length];
    // Finale : manche courte et nerveuse, jouée seulement par les ex æquo.
    if (this.sudden) G = GAMES.find((x) => x.meta.id === SUDDEN_GAME) || G;
    this.lastGame = G;
    if (!this.sudden) this.compteur.start(G.meta.id); // la finale est imposée : pas comptée
    // Roue du chaos toutes les N manches (jamais en classé).
    const every = this.opts.ranked || this.sudden ? 0 : this.opts.chaos ?? 3;
    this.chaos = every && this.roundNo % every === 0 ? (this.opts.forceMod && CHAOS_MODS.find((m) => m.id === this.opts.forceMod)) || pickChaos(G) : null;
    this.crowned = this.sudden ? null : this.crownFighter();
    const game = (this.game = new G({ stage: this.app.stage, fx: this.app.fx, fighters: this.sudden ? this.fighters.filter((f) => this.sudden.includes(f.team)) : this.fighters, variant: this.opts.variant, teamMode: this.teamMode, mods: this.chaos ? this.chaos.mods : null, crown: this.crowned }));
    game.setup();
    music.play(G.meta.world, trackFor(G.meta.family, !!this.sudden));
    this.hud = new Hud(this.app, game, this);
    this.acc = 0;
    if (this.chaos) {
      this.phase = 'wheel';
      this.phaseT = 0;
      this.wheel = chaosWheel(this.app, this.chaos);
    } else this.beginIntro();
  }

  // Le meneur seul en tête (à partir de la 2e manche) porte la couronne.
  crownFighter() {
    if (this.opts.crownFirst && this.roundNo === 1) return this.fighters[0];
    if (this.roundNo <= 1) return null;
    const pts = [...this.points.entries()].sort((a, b) => b[1] - a[1]);
    if (!pts.length || pts[0][1] <= 0 || (pts[1] && pts[1][1] === pts[0][1])) return null;
    return this.fighters.find((f) => f.team === pts[0][0]) || null;
  }

  beginIntro() {
    const game = this.game;
    this.card = introCard(this.app, game, this, game.fighters.filter((f) => !f.isBot));
    const extra = [];
    const cup = this.opts.cup;
    if (cup && !this.sudden) extra.push(h('div', { class: 'ic-chaos', style: { '--mc': cup.color } }, cup.name + ' · manche ' + this.roundNo + ' sur ' + cup.games.length, h('small', {}, this.roundNo === 1 ? 'Le meilleur au total des 4 manches gagne le trophée.' : 'Prochaine : ' + (cup.games[this.roundNo] ? (GAMES.find((g) => g.meta.id === cup.games[this.roundNo]) || { meta: { name: '' } }).meta.name : 'le podium et le trophée !'))));
    if (this.sudden) extra.push(h('div', { class: 'ic-chaos', style: { '--mc': '#ff5a5a' } }, 'Finale !', h('small', {}, 'Égalité entre ' + this.sudden.map((t) => this.sideName(t)).join(', ').replace(/, ([^,]*)$/, ' et $1') + ' : le vainqueur de cette manche remporte le combat.')));
    if (this.chaos) extra.push(h('div', { class: 'ic-chaos', style: { '--mc': this.chaos.color } }, 'Chaos : ' + this.chaos.name, h('small', {}, this.chaos.desc)));
    if (this.crowned) extra.push(h('div', { class: 'ic-crown' }, this.crowned.label + ' (' + this.crowned.def.name + ') porte la couronne de Midas', h('small', {}, 'Frappe-le pour la voler : +1 point !')));
    const bar = this.card.el.querySelector('.ic-bar');
    for (const e of extra) this.card.el.insertBefore(e, bar);
    this.phase = 'intro';
    this.phaseT = 0;
    this.ready = new Set();
    this.readyT = 0;
    phones.sendInfo();
  }

  // La manche démarre quand tous les humains ont validé avec Action. Dès que
  // l'un est prêt, les autres ont 20 s. Tout vient des commandes partagées :
  // en ligne, chacun démarre à la même image.
  introDone(dt) {
    const humans = this.game.fighters.filter((f) => !f.isBot);
    if (!humans.length) {
      this.card.bar.style.width = Math.min(100, (this.phaseT / 3) * 100) + '%';
      return this.phaseT >= 3;
    }
    if (this.phaseT < READY_MIN) return false;
    for (const f of humans) {
      const gone = !this.opts.net && !input.devices().includes(f.dev); // manette ou téléphone débranché
      if (gone || input.state(f.dev).actionPressed) this.setReady(f);
    }
    if (this.ready.size >= humans.length) return true;
    if (this.ready.size || this.opts.net) {
      this.readyT += dt;
      // Un joueur déjà absent à la manche d'avant ne fait plus attendre tout le monde.
      const late = humans.filter((f) => !this.ready.has(f));
      const max = this.ready.size ? (late.every((f) => this.absent.has(f)) ? READY_WAIT_ABSENT : READY_WAIT) : READY_WAIT_NET;
      this.card.bar.parentNode.classList.remove('off');
      this.card.bar.style.width = Math.min(100, (this.readyT / max) * 100) + '%';
      if (this.readyT < max) return false;
      for (const f of late) this.absent.add(f);
      return true;
    }
    return false;
  }

  setReady(f) {
    if (this.phase !== 'intro' || this.ready.has(f)) return;
    if (!this.ready.size) this.readyT = 0;
    this.ready.add(f);
    this.absent.delete(f);
    const row = this.card.rows.get(f);
    if (row) { row.classList.add('ok'); row.querySelector('.ic-ok').textContent = 'Prêt !'; }
    sfx.point();
    phones.sendInfo();
  }

  // Tests automatiques (avance rapide) : tout le monde est prêt.
  readyAll() { if (this.phase === 'intro' && this.phaseT >= READY_MIN) for (const f of this.game.fighters) if (!f.isBot) this.setReady(f); }

  update(dt) {
    this.pauseFresh = false;
    if (this.paused) return;
    const game = this.game;
    this.phaseT += dt;
    // Emotes des joueurs humains (à toute phase du combat).
    for (const f of this.fighters) if (!f.isBot) { const e = input.state(f.dev).emote; if (e) this.emotes.play(f, e); }
    this.emotes.update(dt);
    switch (this.phase) {
      case 'wheel':
        game.render(dt);
        this.hud.update();
        if (this.phaseT >= WHEEL_TIME) { this.wheel.remove(); this.wheel = null; this.beginIntro(); }
        break;
      case 'intro':
        game.render(dt);
        this.hud.update();
        if (this.introDone(dt)) {
          this.card.el.classList.add('leave');
          const el = this.card.el;
          setTimeout(() => el.remove(), 350);
          this.card = null;
          this.phase = 'count';
          phones.sendInfo();
          this.count = 3;
          this.phaseT = 0;
          countdown(this.app, 3);
          sfx.count();
        }
        break;
      case 'count':
        game.render(dt);
        this.hud.update();
        if (this.phaseT >= 0.62) {
          this.phaseT = 0;
          this.count--;
          countdown(this.app, this.count);
          if (this.count === 0) { sfx.go(); game.start(); this.phase = 'play'; } else sfx.count();
        }
        break;
      case 'play':
      case 'end': {
        const k = this.app.fx.timeFactor(dt);
        this.acc += dt * k;
        let n = 0;
        // Les appuis sont mémorisés jusqu'au prochain pas de simulation.
        for (const f of game.fighters) if (!f.isBot) { const s = input.state(f.dev); f.latchA = f.latchA || s.actionPressed; f.latchJ = f.latchJ || s.jumpPressed; }
        while (this.acc >= STEP && n < 5) { game.step(STEP); this.acc -= STEP; n++; }
        if (n === 5) this.acc = 0;
        game.render(dt * k);
        this.hud.update();
        if (this.phase === 'play' && game.state === 'end' && this.opts.tutorial) {
          this.phase = 'done';
          this.cleanupRound();
          this.opts.after();
          return;
        }
        if (this.phase === 'play' && game.state === 'end') {
          this.phase = 'end';
          this.phaseT = 0;
          this.scoreRound(game.result);
        }
        if (this.phase === 'end' && this.phaseT > (game.endReason === 'ko' ? 3.6 : 3.0)) this.showResults();
        break;
      }
      case 'results':
        game.render(dt);
        if (this.phaseT > 12) this.continue();
        break;
      case 'podium':
        this.updatePodium(dt);
        break;
      default:
    }
  }

  isLocalHuman(f) { return !f.isBot && (!this.opts.net || !!(input.alias || {})[f.dev]); }

  scoreRound(result) {
    this.compteur.end('finie');
    const sides = result.sides;
    const n = sides.length;
    this.lastGains = new Map();
    if (this.sudden) {
      // Le vainqueur marque 1 point. Si plusieurs camps restent à égalité devant
      // un autre, ils marquent tous : la finale suivante se joue entre eux.
      const top = sides.filter((s) => s.place === 1);
      for (const s of sides) this.lastGains.set(s.team, 0);
      if (top.length < sides.length) for (const s of top) { this.points.set(s.team, this.points.get(s.team) + 1); this.lastGains.set(s.team, 1); }
    } else for (const s of sides) {
      const pts = n === 2 ? (s.place === 1 ? 3 : 0) : PLACE_POINTS[s.place - 1] || 0;
      this.points.set(s.team, this.points.get(s.team) + pts);
      this.lastGains.set(s.team, pts);
      if (s.place === 1) this.wins.set(s.team, this.wins.get(s.team) + 1);
    }
    // Couronne volée : +1 point pour chaque camp voleur.
    this.lastCrown = new Set(this.game.crownThieves);
    for (const t of this.lastCrown) {
      this.points.set(t, this.points.get(t) + 1);
      this.lastGains.set(t, (this.lastGains.get(t) || 0) + 1);
    }
    const top = sides.filter((s) => s.place === 1);
    this.roundWinners = top;
    for (const s of top) for (const f of s.fighters) if (f.isBot) this.emotes.maybeBot(f, 0.45);
    // Pièces d'or pour les joueurs humains de cet appareil.
    this.lastCoins = 0;
    for (const sd of sides) {
      const gain = n === 2 ? (sd.place === 1 ? ROUND_COINS[0] : ROUND_COINS[3]) : ROUND_COINS[sd.place - 1] || 0;
      for (const f of sd.fighters) if (this.isLocalHuman(f)) this.lastCoins += gain;
    }
    // Pièces ramassées sur l'arène, et règle « Pièces doubles ».
    this.lastLoot = 0;
    for (const f of this.game.fighters) if (this.isLocalHuman(f)) this.lastLoot += (f.loot || 0) * LOOT_VALUE;
    this.lastCoins += this.lastLoot;
    // Niveau de compte : XP selon la meilleure place des joueurs de cet appareil.
    this.lastXp = null;
    const mine = sides.filter((sd) => sd.fighters.some((f) => this.isLocalHuman(f)));
    if (mine.length) {
      const best = Math.min(...mine.map((sd) => sd.place));
      const xp = n === 2 ? (best === 1 ? ROUND_XP[0] : ROUND_XP[3]) : ROUND_XP[best - 1] || ROUND_XP[3];
      this.lastXp = account.add(xp, { rounds: 1, roundWins: best === 1 ? 1 : 0 });
      const ms = this.mstats;
      ms.rounds++;
      if (best === 1) { ms.roundWins++; if (this.chaos) ms.chaosWins++; }
      for (const f of this.game.fighters) if (this.isLocalHuman(f)) { ms.kos += f.rkos || 0; ms.elims += f.relim || 0; ms.steals += f.rsteal || 0; ms.loot += f.loot || 0; }
      badges.played(this.game.meta.id);
      this.levelUp(this.lastXp);
    }
    // Défi du jour : score de l'essai, enregistré ici et envoyé au classement.
    if ((this.opts.challenge || this.opts.defi) && !this.challengeScore) {
      const me = this.fighters.find((f) => !f.isBot);
      const sd = sides.find((x) => x.fighters.includes(me));
      const score = (this.challengeScore = challengeScore(sd ? sd.place : 4, me.alive, me.elimTime, this.game.rankScore(me)));
    }
    if (this.opts.challenge && this.challengeScore && this.challengeBest == null) {
      const score = this.challengeScore;
      const d = challenge.record(score);
      this.challengeBest = d.best;
      rankOnline.dailySubmit(score, ranked.pts).then((r) => { this.challengeOnline = r; if (this.chEl && r && r.me) this.chEl.lastChild.textContent = 'Record du jour : ' + r.me.best + ' · ' + r.me.pos + 'e sur ' + r.total + ' joueurs'; }, () => {});
    }
    // Entre amis (au moins 2 humains, sur ce PC ou en ligne) : pièces doublées.
    this.duo = this.fighters.filter((f) => !f.isBot).length >= 2;
    const cm = ((this.chaos && this.chaos.mods.coins) || 1) * (this.duo ? 2 : 1);
    this.lastCoins *= cm;
    this.lastLoot *= cm;
    if (this.lastCoins) wallet.add('or', this.lastCoins);
    const name = top.length > 1 ? 'Égalité !' : (this.teamMode.id === 'ffa' ? 'Victoire de ' : 'Victoire de l\'') + this.sideName(top[0].team) + ' !';
    const banner = h('div', { class: 'round-banner', style: { '--tc': top.length > 1 ? '#ffd23f' : this.sideColor(top[0].team) } }, h('span', {}, game_over_word(this.game.endReason)), h('b', {}, name));
    this.app.ui.appendChild(banner);
    this.bannerEl = banner;
    sfx.fanfare();
    // Déblocage de la variante corsée
    if (!this.opts.variant) {
      const humanWon = top.some((s) => s.fighters.some((f) => !f.isBot));
      if (humanWon) {
        const u = store.get('unlocks', {});
        const key = this.game.meta.id + ':hard';
        if (!u[key]) {
          u[key] = true;
          store.set('unlocks', u);
          setTimeout(() => this.hud && this.hud.toast('Variante corsée débloquée : ' + this.game.meta.name + ' !', '#ff8a3d'), 1200);
        }
      }
    }
  }

  showResults() {
    if (this.bannerEl) { this.bannerEl.remove(); this.bannerEl = null; }
    this.phase = 'results';
    this.phaseT = 0;
    const order = [...this.points.keys()].sort((a, b) => this.points.get(b) - this.points.get(a));
    const max = Math.max(1, ...this.points.values());
    const last = this.roundNo >= this.opts.rounds;
    const finale = !!this.finaleTie();
    const rows = order.map((team) => {
      const fs = this.fighters.filter((f) => f.team === team);
      const res = this.game.result.sides.find((s) => s.team === team);
      const gain = this.lastGains.get(team);
      return h('div', { class: 'rr-row' + (res && res.place === 1 ? ' win' : ''), style: { '--tc': this.sideColor(team) } },
        h('span', { class: 'rr-place' }, res ? ORD[res.place - 1] : '–'),
        h('span', { class: 'rr-faces' }, fs.map((f) => h('img', { src: this.app.portraits[f.def.id] || '' }))),
        h('span', { class: 'rr-name' }, this.sideName(team), h('small', {}, fs.map((f) => f.label).join(' + '))),
        h('span', { class: 'rr-bar' }, h('i', { style: { width: (this.points.get(team) / max) * 100 + '%' } })),
        h('span', { class: 'rr-gain' }, gain ? '+' + gain : '', this.lastCrown && this.lastCrown.has(team) ? h('i', { class: 'rr-crown', title: 'Couronne volée : +1' }) : null),
        h('span', { class: 'rr-total' }, this.points.get(team)));
    });
    this.resultsEl = h('div', { class: 'results' },
      h('h2', {}, this.sudden ? 'Finale' : 'Manche ' + this.roundNo + ' / ' + this.opts.rounds),
      h('div', { class: 'rr-list' }, rows),
      this.lastCoins ? h('div', { class: 'rr-coins' }, '+' + this.lastCoins + ' pièces d\'or', h('small', {}, (this.lastLoot ? 'Dont ' + this.lastLoot + ' ramassées sur l\'arène · ' : '') + (this.chaos && this.chaos.mods.coins ? 'Pièces doubles ! · ' : '') + (this.duo ? 'Entre amis : ×2 · ' : '') + 'Total : ' + wallet.or + ' · à dépenser dans la Boutique')) : null,
      this.challengeScore ? (this.chEl = h('div', { class: 'rr-challenge' }, 'Score du défi : ' + this.challengeScore, h('small', {}, this.opts.defi ? (this.challengeScore > this.opts.defi.score ? 'Tu bats ' + this.opts.defi.name + ' (' + this.opts.defi.score + ') !' : 'À battre : ' + this.opts.defi.score) : 'Record du jour : ' + this.challengeBest))) : null,
      this.lastXp ? h('div', { class: 'rr-xp' }, '+' + this.lastXp.xp + ' XP · Niveau ' + this.lastXp.after + ' (' + Math.round(levelOf(account.xp).k * 100) + ' %)') : null,
      h('div', { class: 'rr-next' }, (isTouch ? 'Touche' : 'Valider') + (finale ? ' pour la finale entre ex æquo' : last ? ' pour voir le podium' : ' pour la manche suivante')),
      this.emoteHint());
    if (this.app.touch) this.resultsEl.addEventListener('click', () => this.app.touch.tap());
    this.app.ui.appendChild(this.resultsEl);
    rows.forEach((r, i) => setTimeout(() => { r.classList.add('in'); sfx.point(); }, 150 + i * 140));
  }

  // Passage de niveau : bandeau, fanfare et pièces d'or.
  levelUp(r) {
    if (!r || r.after <= r.before) return;
    setTimeout(() => {
      sfx.fanfare();
      this.app.toast('Niveau ' + r.after + ' atteint ! +' + r.coins + ' pièces d\'or');
    }, 1400);
  }

  emoteHint() {
    const hs = this.fighters.filter((f) => this.isLocalHuman(f));
    if (!hs.length) return null;
    return h('div', { class: 'rr-emotes' }, 'Emotes : ' + [...new Set(hs.map((f) => input.label(f.dev, 'emote')))].join(' · '));
  }

  continue() {
    if (this.phase !== 'results') return;
    sfx.confirm();
    if (this.roundNo >= this.opts.rounds) {
      const tie = this.finaleTie();
      this.sudden = null;
      if (tie) { this.suddenN = (this.suddenN || 0) + 1; this.sudden = tie; this.nextRound(); } else this.startPodium();
    } else this.nextRound();
  }

  // Camps à départager par une finale (mêmes points en tête après la dernière
  // manche), sinon null. Option « Finale si égalité » : active par défaut.
  finaleTie() {
    if (this.roundNo < this.opts.rounds || this.noFinale || this.opts.finale === false || this.opts.challenge || (this.suddenN || 0) >= FINALES_MAX) return null;
    const best = Math.max(...this.points.values());
    const top = [...this.points.keys()].filter((t) => this.points.get(t) === best);
    return top.length > 1 ? top : null;
  }

  // ---------- Podium ----------
  sendChallengeDefi() {
    const me = this.fighters.find((f) => !f.isBot);
    const ch = todayChallenge();
    sendDefi(this.app, { g: ch.G.meta.id, m: ch.mod.id, r: ch.rivals, c: me.def.id, s: this.challengeScore, n: profile.name, G: ch.G });
  }

  startPodium() {
    this.compteur.podium();
    this.cleanupRound();
    this.phase = 'podium';
    this.phaseT = 0;
    const { stage } = this.app;
    buildBackdrop(stage, 'menu', { islands: [[-12, -3, -10], [13, -4, -8]] });
    const g = new THREE.Group();
    stage.root.add(g);
    this.podiumGroup = g;
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 1, roughness: 0.2 });
    const silver = new THREE.MeshStandardMaterial({ color: 0xdde6f0, metalness: 1, roughness: 0.25 });
    const bronze = new THREE.MeshStandardMaterial({ color: 0xd08a4a, metalness: 1, roughness: 0.3 });
    const stone = new THREE.MeshStandardMaterial({ color: 0xf6e8d6, roughness: 0.5 });
    const ground = new THREE.Mesh(new THREE.CylinderGeometry(8, 7.5, 0.8, 48), stone);
    ground.position.y = -0.4;
    ground.receiveShadow = true;
    g.add(ground);
    const crown = this.opts.cup ? trophy(this.opts.cup.color) : decorCrown(0.42);
    // Le trophée trône au bord de la marche du vainqueur, sous le titre.
    if (this.opts.cup) crown.scale.setScalar(0.62);
    this.crownY = this.opts.cup ? 1.75 : 5.35;
    crown.position.set(0, this.crownY, this.opts.cup ? 0.62 : 0);
    g.add(crown);
    this.crown = crown;
    // Classement final par camp
    const teams = [...this.points.keys()].sort((a, b) => this.points.get(b) - this.points.get(a) || this.wins.get(b) - this.wins.get(a));
    let place = 0;
    const placeOf = new Map();
    teams.forEach((t, i) => {
      if (i === 0 || this.points.get(t) !== this.points.get(teams[i - 1]) || this.wins.get(t) !== this.wins.get(teams[i - 1])) place = i;
      placeOf.set(t, place);
    });
    // Rang compact (1, 2, 3...) pour les marches
    const distinct = [...new Set(teams.map((t) => placeOf.get(t)))];
    const step = (t) => distinct.indexOf(placeOf.get(t));
    this.podiumFighters = [];
    const byStep = new Map();
    for (const f of this.fighters) {
      const s = step(f.team);
      if (!byStep.has(s)) byStep.set(s, []);
      byStep.get(s).push(f);
    }
    // Marches : la largeur suit le nombre de personnages posés dessus.
    const n0 = (byStep.get(0) || []).length;
    const sc0 = n0 > 2 ? 1 : 1.25;
    const gap = (s) => (s === 0 ? 1.15 * sc0 : 1.15);
    const wOf = (s) => Math.max(2.3, ((byStep.get(s) || []).length) * gap(s) + 0.5);
    const w0 = wOf(0), w1 = wOf(1), w2 = wOf(2);
    const blocks = [[0, 1.7, gold, w0], [-(w0 + w1) / 2 - 0.1, 1.15, silver, w1], [(w0 + w2) / 2 + 0.1, 0.7, bronze, w2]];
    // Tout ce qui doit rester à l'écran : marches, persos, couronne.
    this.podiumPts = [];
    const champs = byStep.get(0) || [];
    this.crownPlay = champs.length && champs.every(CrownPlay.can) ? new CrownPlay({ crown, winners: champs, cup: !!this.opts.cup, group: g, fx: this.app.fx }) : null;
    const box = (x0, x1, y0, y1, z) => { for (const x of [x0, x1]) for (const y of [y0, y1]) this.podiumPts.push(new THREE.Vector3(x, y, z)); };
    box(-0.6, 0.6, 5.35, 6.1, 0); // couronne en l'air, ou coupe brandie
    blocks.forEach(([x, hgt, mat, w], i) => {
      if (i > 0 && !byStep.get(i)) return;
      box(x - w / 2, x + w / 2, 0, hgt, 1);
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, 2.0), mat);
      b.position.set(x, hgt / 2, 0);
      b.castShadow = b.receiveShadow = true;
      g.add(b);
    });
    for (const [s, fs] of byStep) {
      fs.forEach((f, i) => {
        const off = (i - (fs.length - 1) / 2) * (s < 3 ? gap(s) : 0.9);
        let x, y, z;
        if (s < 3) { x = blocks[s][0] + off; y = blocks[s][1]; z = 0; } else { x = off - 4.4; y = 0; z = 0.9; }
        f.reset(x, z, 0);
        f.y = y;
        f.model.root.position.set(x, y, z);
        f.model.root.rotation.y = 0;
        const sc = s === 0 ? sc0 : 1;
        f.model.root.scale.setScalar(sc);
        f.model.clearPlayer();
        box(x - 0.9 * sc, x + 0.9 * sc, y, y + 2.4 * sc, z);
        if (s >= 3) f.model.setGold(1, true);
        f.podiumStep = s;
        f.victory = s === 0 ? 0 : null; f.defeat = null;
        g.add(f.model.root);
        this.podiumFighters.push(f);
      });
    }
    stage.setView(new THREE.Vector3(0, 8, 16), new THREE.Vector3(0, 2, 0), true);
    music.play('podium');
    sfx.fanfare();
    const winners = byStep.get(0) || [];
    const bonus = winners.filter((f) => this.isLocalHuman(f)).length * PODIUM_BONUS;
    if (this.fighters.some((f) => this.isLocalHuman(f)) && !this.xpDone) {
      this.xpDone = true;
      const won = winners.some((f) => this.isLocalHuman(f));
      this.levelUp(account.add(MATCH_XP + (won ? MATCH_WIN_XP : 0), { matches: 1, wins: won ? 1 : 0 }));
      this.mstats.won = won;
      this.newBadges = badges.check(this.mstats);
      this.newBadges.forEach((b, i) => setTimeout(() => { sfx.crown(); this.app.toast('Badge débloqué : ' + b.name + (b.coins ? ' (+' + b.coins + ' pièces d\'or)' : '')); }, 2600 + i * 2700));
      // Parrainage : 3 parties après être arrivé par le lien d'un ami.
      if (!this.opts.tutorial && referral.played()) { setTimeout(() => { sfx.crown(); this.app.toast('Parrainage réussi : tenue Or rose débloquée, pour toi et ton parrain !'); }, 2000 + this.newBadges.length * 2700); presence.beat(); }
    }
    if (bonus) { wallet.add('or', bonus); setTimeout(() => sfx.coin(3), 1200); }
    // Couronnes : la monnaie des vainqueurs, pour les plus belles tenues.
    const crowns = bonus ? crownsFor({ rounds: this.opts.rounds, ranked: this.opts.ranked, cup: !!this.opts.cup, tutorial: this.opts.tutorial }) : 0;
    if (crowns) wallet.add('cr', crowns);
    setTimeout(() => winners.forEach((f, i) => setTimeout(() => cry(f.def.cry), i * 500)), 900);
    for (const f of this.fighters) if (f.isBot) setTimeout(() => this.emotes && this.emotes.maybeBot(f, f.podiumStep === 0 ? 0.9 : 0.35), 2200);
    const topTeam = winners[0] ? winners[0].team : teams[0];
    const tie = winners.length > 1 && this.teamMode.id === 'ffa';
    const prize = this.opts.cup ? 'la ' + this.opts.cup.name : 'la couronne';
    const title = this.opts.first ? 'Tu as survécu à ta première épreuve !' : tie ? 'Égalité au sommet !' : (this.teamMode.id === 'ffa' ? winners[0].def.name : TEAM_INFO[topTeam].name) + ' remporte ' + prize + ' !';
    // Coupe gagnée par un joueur de cet appareil : trophée enregistré + 100 pièces.
    let cupBonus = 0;
    if (this.opts.cup && !tie && !this.cupDone && winners.some((f) => this.isLocalHuman(f))) {
      this.cupDone = true;
      cupWins.add(this.opts.cup.id);
      cupBonus = CUP_BONUS;
      wallet.add('or', cupBonus);
      setTimeout(() => { sfx.crown(); this.app.toast('Trophée gagné : ' + this.opts.cup.name + ' ! +' + CUP_BONUS + ' pièces d\'or'); }, 1600);
      // Les objets légendaires de la boutique demandent 99 victoires en coupe.
      const n = wallet.coupes;
      if (n <= LEGEND) setTimeout(() => this.app.toast(n === LEGEND ? '99 coupes ! Les objets légendaires t\'attendent en boutique.' : 'Objets légendaires : ' + n + ' / ' + LEGEND + ' coupes gagnées'), 7000);
      const nb = badges.check({});
      nb.forEach((b, i) => setTimeout(() => { sfx.crown(); this.app.toast('Badge débloqué : ' + b.name + (b.coins ? ' (+' + b.coins + ' pièces d\'or)' : '')); }, 4200 + i * 2700));
    }
    // Classé : points selon la place du joueur (égalités partagées).
    let rk = null;
    if (this.opts.ranked && !this.rankedDone) {
      const me = this.fighters.find((f) => !f.isBot);
      this.rankedDone = true;
      if (me) {
        const place = placeOf.get(me.team) + 1;
        rk = this.rankedResult = ranked.apply(place);
        // Version en ligne : le serveur recalcule les points et fait foi.
        rankOnline.result(place).then((r) => {
          if (!r || typeof r.pts !== 'number') return;
          ranked.sync(r.pts);
          const before = rk.before;
          rk.after = rankOf(r.pts);
          rk.delta = typeof r.delta === 'number' ? r.delta : rk.delta;
          rk.promoted = rk.after.floor > before.floor;
          rk.demoted = rk.after.floor < before.floor;
          rk.online = r;
          if (this.rkEl) this.rkEl.textContent = this.rkText(rk);
        }, () => {});
      }
    }
    rk = this.rankedResult;
    if (this.opts.first) this.app.onboarding.finish();
    const app = this.app;
    this.podiumMenu = new MenuList(this.opts.first || this.opts.quick ? [
      { label: 'Rejouer', onSelect: () => app.quickPlay() },
      this.opts.first ? { label: 'Inviter un ami', onSelect: () => app.go(app.screens.onlineMenu()) } : { label: 'Changer de perso', onSelect: () => app.go(app.screens.select({ then: () => app.quickPlay() })) },
      { label: 'Menu principal', onSelect: () => app.go(app.screens.mainMenu()) },
    ] : this.opts.defi ? [
      { label: 'Continuer', onSelect: () => app.go(app.screens.defi(this.opts.defi, { last: this.challengeScore, best: this.opts.defi.best })) },
      { label: 'Menu principal', onSelect: () => app.go(app.screens.mainMenu()) },
    ] : this.opts.challenge ? [
      { label: 'Retour au défi', onSelect: () => this.app.go(this.app.screens.challenge({ last: this.challengeScore })) },
      { label: 'Défier un ami', sub: 'Envoie ce score à battre', onSelect: () => this.sendChallengeDefi() },
      { label: 'Menu principal', onSelect: () => this.app.go(this.app.screens.mainMenu()) },
    ] : this.opts.ranked ? [
      { label: 'Continuer', onSelect: () => this.app.go(this.app.screens.ranked({ last: rk })) },
      { label: 'Menu principal', onSelect: () => this.app.go(this.app.screens.mainMenu()) },
    ] : this.opts.net ? [
      { label: 'Retour au salon', onSelect: () => this.opts.net.backToLobby() },
    ] : [
      { label: 'Rejouer', onSelect: () => this.app.go(new MatchScreen(this.opts)) },
      { label: 'Changer de réglages', onSelect: () => this.app.go(this.app.screens.versusSetup()) },
      { label: 'Changer de personnages', onSelect: () => this.app.go(this.app.screens.select({})) },
      { label: 'Menu principal', onSelect: () => this.app.go(this.app.screens.mainMenu()) },
    ]);
    const list = h('div', { class: 'pod-list' }, teams.map((t) => h('div', { class: 'pod-row', style: { '--tc': this.sideColor(t) } },
      h('span', { class: 'rr-place' }, ORD[placeOf.get(t)]),
      h('span', {}, this.sideName(t)),
      h('b', {}, this.points.get(t) + ' pts'))));
    this.podiumEl = h('div', { class: 'podium-ui' },
      h('div', { class: 'pod-title' + (title.length > 34 ? ' long' : '') }, h('small', {}, 'Fin du combat'), h('span', {}, title), bonus ? h('em', { class: 'pod-bonus' }, 'Victoire : +' + bonus + ' pièces d\'or', crowns ? ' et +' + crowns : null, crowns ? crownIcon() : null) : null,
        rk ? (this.rkEl = h('em', { class: 'rk-pod' }, this.rkText(rk))) : null),
      h('div', { class: 'pod-side' }, list, this.podiumMenu.el, this.emoteHint()));
    this.app.ui.appendChild(this.podiumEl);
    this.framePodium();
    this.podiumEl.style.pointerEvents = 'none';
    setTimeout(() => { if (this.podiumEl) { this.podiumEl.classList.add('ready'); this.podiumEl.style.pointerEvents = ''; } }, 1800);
  }

  // Cadrage : le vainqueur au centre de l'écran, et la scène entière dans la
  // zone libre, sous le titre et sans passer derrière le classement. Mesuré sur
  // l'affichage réel, donc valable pour toute taille d'écran et toute égalité.
  framePodium() {
    const { w: W, h: H } = this.app.stage;
    this.podiumSize = W + 'x' + H;
    const title = this.podiumEl.querySelector('.pod-title'), side = this.podiumEl.querySelector('.pod-side');
    const top = title.offsetTop + title.offsetHeight + H * 0.015;
    const m = Math.min(W, H) * 0.03;
    const cam = new THREE.PerspectiveCamera(this.app.stage.camera.fov, W / H, 0.1, 200);
    const dir = new THREE.Vector3(0, 0.16, 1).normalize();
    const look = new THREE.Vector3(), v = new THREE.Vector3();
    const solve = (right, bottom) => {
      const mid = 1 - (top + bottom) / H; // centre de la zone, en coordonnées écran (-1 à 1)
      let y = 2.5;
      for (let d = 6; d < 80; d *= 1.02) {
        let l, r, lo, hi;
        for (let k = 0; k < 4; k++) {
          look.set(0, y, 0);
          cam.position.copy(look).addScaledVector(dir, d);
          cam.lookAt(look);
          cam.updateMatrixWorld();
          l = lo = Infinity; r = hi = -Infinity;
          for (const p of this.podiumPts) { v.copy(p).project(cam); l = Math.min(l, v.x); r = Math.max(r, v.x); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); }
          y += ((lo + hi) / 2 - mid) * d * Math.tan((cam.fov * Math.PI) / 360);
        }
        if ((l + 1) * W / 2 >= m && (r + 1) * W / 2 <= right && (1 - hi) * H / 2 >= top - 2 && (1 - lo) * H / 2 <= bottom + 2) return { d, y };
      }
      return { d: 80, y };
    };
    // À gauche du classement, ou au-dessus sur un écran en hauteur : le plus grand des deux.
    const a = solve(side.offsetLeft - m, H - m), b = solve(W - m, side.offsetTop - m);
    const { d, y } = a.d <= b.d ? a : b;
    look.set(0, y, 0);
    this.app.stage.setView(look.clone().addScaledVector(dir, d / (this.app.stage.aspectFit || 1)), look, false, 1.2);
  }

  updatePodium(dt) {
    if (this.podiumSize !== this.app.stage.w + 'x' + this.app.stage.h) this.framePodium();
    const fx = this.app.fx;
    const play = this.crownPlay;
    if (!play) this.crown.rotation.y += dt;
    if (!play && !this.opts.cup) this.crown.position.y = this.crownY + Math.sin(this.phaseT * 2) * 0.15;
    for (const f of this.podiumFighters) {
      if (f.podiumStep === 0) f.victory += dt;
      else if (f.podiumStep === 1 && this.phaseT > 2.5) f.victory = f.victory == null ? 0 : f.victory + dt * 0.6;
      // Le 3e (quand il y a 4 joueurs) fait une tête de perdant ; le dernier est changé en or.
      const sore = f.podiumStep === 2 && this.podiumFighters.length > 3;
      if (f.podiumStep === 2 && !sore && this.phaseT > 2.5) f.victory = f.victory == null ? 0 : f.victory + dt * 0.6;
      if (sore && this.phaseT > 1.8) f.defeat = (f.defeat || 0) + dt;
      f.model.update(dt, { victory: f.victory, play: play && play.poses.get(f), defeat: sore ? f.defeat : null, statue: f.podiumStep >= 3 });
      if (f.podiumStep === 0 && f.victory > 0.5) podiumFx(fx, f, 0);
    }
    if (play) play.update(dt);
    if (Math.random() < 0.25) fx.coinBurst((Math.random() - 0.5) * 9, 9, (Math.random() - 0.5) * 3, 1, 0.5, 0);
    if (Math.random() < 0.3) fx.glitter((Math.random() - 0.5) * 2, 1.8, 0, 2, 0.8);
  }

  rkText(rk) {
    return 'Classé : ' + (rk.delta >= 0 ? '+' : '') + rk.delta + ' PC · ' + rk.after.label + (rk.promoted ? ' · Promotion !' : rk.demoted ? ' · Rétrogradé' : '') + (rk.online ? ' · ' + rk.online.pos + 'e en ligne' : '');
  }

  // ---------- Pause ----------
  openPause() {
    if (this.opts.net) return; // en ligne, le jeu ne se met pas en pause
    if (this.paused || !['wheel', 'play', 'intro', 'count', 'end', 'results'].includes(this.phase)) return;
    this.paused = true;
    // Échap envoie « pause » et « retour » pour chaque clavier : on ignore le reste de l'image.
    this.pauseFresh = true;
    sfx.back();
    const free = !this.opts.ranked;
    this.pauseMenu = new MenuList([
      { label: 'Reprendre', onSelect: () => this.closePause() },
      free && this.phase !== 'results' && { label: 'Finir la manche maintenant', sub: 'Classement selon les scores actuels', onSelect: () => { this.closePause(); this.forceEnd(false); } },
      free && { label: 'Terminer le combat', sub: 'Dernière manche : on passe au podium', onSelect: () => { this.closePause(); this.forceEnd(true); } },
      { label: 'Recommencer la manche', onSelect: () => { this.closePause(); this.compteur.end('recommencee'); this.roundNo--; this.nextRound(); } },
      { label: 'Quitter le combat', sub: this.opts.ranked ? 'En classé, abandonner compte comme une 4e place' : undefined, onSelect: () => {
        this.closePause();
        if (this.opts.ranked && !this.rankedDone) { this.rankedDone = true; const last = ranked.apply(4); rankOnline.result(4).then((r) => r && ranked.sync(r.pts), () => {}); this.app.go(this.app.screens.ranked({ last })); return; }
        this.app.go(this.app.screens.mainMenu());
      } },
    ], { onBack: () => this.closePause() });
    this.pauseEl = h('div', { class: 'pause' }, h('div', { class: 'panel' }, h('h2', {}, 'Pause'), this.pauseMenu.el));
    this.app.ui.appendChild(this.pauseEl);
  }

  // Fin de manche forcée (pause locale, ou commande de l'hôte en ligne,
  // appliquée à la même image chez tout le monde). last : c'est la dernière.
  forceEnd(last) {
    this.compteur.end('passee');
    if (last) { this.opts.rounds = this.roundNo; this.noFinale = true; } // « Terminer le combat » mène droit au podium
    if (this.phase === 'results') { if (last) this.continue(); return; }
    if (this.phase === 'wheel') { if (this.wheel) this.wheel.remove(); this.wheel = null; this.phase = 'intro'; }
    if (this.phase === 'intro' || this.phase === 'count') {
      if (this.card) { this.card.el.remove(); this.card = null; }
      this.game.start();
      this.phase = 'play';
    }
    if (this.phase === 'play' && this.game.state === 'play') this.game.finish('time');
  }

  netCommand(c) {
    if (c === 'end') this.forceEnd(false);
    else if (c === 'finish') this.forceEnd(true);
    else if (c === 'lobby' && this.opts.net) this.opts.net.backToLobby();
  }

  closePause() {
    if (this.paused) this.pauseFresh = true;
    this.paused = false;
    if (this.pauseEl) this.pauseEl.remove();
    this.pauseEl = null;
  }

  onEvent(ev) {
    if (this.pauseFresh) return;
    if (this.paused) {
      if (ev.type === 'pause') this.closePause();
      else this.pauseMenu.handle(ev);
      return;
    }
    if (ev.type === 'pause') { this.openPause(); return; }
    if (this.phase === 'results' && ev.type === 'confirm' && this.phaseT > 0.8) this.continue();
    if (this.phase === 'podium' && this.phaseT > 1.8 && this.podiumMenu) this.podiumMenu.handle(ev);
  }

  exit() {
    this.compteur.end('quittee');
    input.claimed = null;
    this.closePause();
    if (this.emotes) this.emotes.clear();
    if (this.bannerEl) this.bannerEl.remove();
    if (this.podiumEl) this.podiumEl.remove();
    this.cleanupRound();
    for (const f of this.fighters) f.model.dispose();
  }
}

function game_over_word(reason) {
  return reason === 'time' ? 'Temps écoulé' : 'K.-O. doré';
}

// Petite touche propre à chaque vainqueur sur le podium (purement visuelle).
const FX_OF = {
  rouage: (fx, x, y, z) => fx.sparkBurst(x, y + 1.6, z, 3, [1, 0.8, 0.3], 5, 0.4, 0.25),
  moutardo: (fx, x, y, z) => fx.sparkBurst(x + 0.3, y + 2.1, z, 2, [1, 0.85, 0.1], 3, 0.8, 0.35, -9),
  ombrax: (fx, x, y, z) => fx.sparkBurst(x, y + 0.6, z, 2, [1, 0.3, 0.1], 2, 0.7, 0.3, 3),
  seraphin: (fx, x, y, z) => fx.glitter(x, y + 1.6, z, 2, 0.6),
  nixie: (fx, x, y, z) => fx.sparkBurst(x, y + 1.2, z, 1, [0.6, 0.9, 1], 1.5, 1.2, 0.35, 2),
  pepita: (fx, x, y, z) => fx.coinBurst(x, y + 2, z, 1, 3, y),
  selena: (fx, x, y, z) => fx.sparkBurst(x, y + 2.2, z, 1, [0.8, 0.8, 1], 2, 0.9, 0.3, 0),
  bambou: (fx, x, y, z) => fx.dust(x, z, 1, y + 0.1),
  jlcrabs: (fx, x, y, z) => fx.sparkBurst(x, y + 2.2, z, 1, [1, 0.5, 0.4], 3, 0.3, 0.25),
};
function podiumFx(fx, f, gx) {
  const fn = FX_OF[f.def.id];
  if (fn && Math.random() < 0.35) fn(fx, f.model.root.position.x + gx, f.model.root.position.y, f.model.root.position.z);
}
