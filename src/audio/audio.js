// Son du jeu (Web Audio API) : bruitages (fichiers de assets/sfx/), cris des
// personnages (synthèse de formants) et musique (MP3, ou un thème généré).
import { settings } from '../engine/settings.js';
import { THEMES } from './themes.js';
import { nativeRandom } from '../engine/util.js';
import { isTouch } from '../engine/device.js';
import SFX_FILES from 'virtual:sfx';

let ctx = null;
let master, comp, musicBus, sfxBus, uiBus, reverb, reverbSend, sfxRev, musRev, uiRev;
let noiseBuf = null;

function mkReverb(c) {
  const len = c.sampleRate * 1.6;
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (nativeRandom() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  const conv = c.createConvolver();
  conv.buffer = buf;
  return conv;
}

export function unlockAudio() {
  if (ctx) { if (ctx.state !== 'running') ctx.resume().catch(() => {}); music.kick(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC({ latencyHint: 'interactive' });
  comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
  master = ctx.createGain(); master.gain.value = 0.9;
  musicBus = ctx.createGain();
  sfxBus = ctx.createGain();
  uiBus = ctx.createGain();
  uiBus.connect(master);
  reverb = mkReverb(ctx);
  reverbSend = ctx.createGain(); reverbSend.gain.value = 0.22;
  musicBus.connect(master); sfxBus.connect(master);
  reverbSend.connect(reverb); reverb.connect(master);
  // Chaque famille de sons a son propre départ d'écho, réglé par son curseur :
  // à zéro, plus rien ne passe (ni le son, ni son écho).
  sfxRev = ctx.createGain(); musRev = ctx.createGain(); uiRev = ctx.createGain();
  for (const r of [sfxRev, musRev, uiRev]) r.connect(reverbSend);
  master.connect(comp); comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = nativeRandom() * 2 - 1;
  loadSfx();
  applyVolumes();
  if (music.pending) { const p = music.pending; music.pending = null; music.play(p, music.pendingTrack); }
}

// Courbe d'écoute : le curseur suit l'oreille (au carré) ; 0 = silence total.
const curve = (v) => Math.max(0, Math.min(1, Number(v) || 0)) ** 2;
export const vol = {
  master: () => curve(settings.master ?? 1),
  music: () => curve(settings.music) * 0.7,
  sfx: () => curve(settings.sfx),
  ui: () => curve(settings.ui ?? 0.8),
};
export function applyVolumes() {
  if (music.audio) { music.audio.volume = music.direct ? Math.min(1, vol.music() * vol.master() * 1.6) : 1; music.audio.muted = vol.music() * vol.master() === 0; }
  if (!ctx) return;
  const t = ctx.currentTime;
  const set = (node, v) => { node.gain.cancelScheduledValues(t); node.gain.value = v; node.gain.setValueAtTime(v, t); };
  set(master, 0.9 * vol.master());
  set(musicBus, vol.music()); set(musRev, vol.music());
  set(sfxBus, vol.sfx()); set(sfxRev, vol.sfx());
  set(uiBus, vol.ui()); set(uiRev, vol.ui());
}
const revOf = (dest) => (dest === uiBus ? uiRev : dest === musicBus ? musRev : sfxRev);

const now = () => ctx.currentTime;

function env(g, t, a, peak, dur, rel = 0.05) {
  g.gain.cancelScheduledValues(t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.setTargetAtTime(0.0001, t + a + Math.max(0, dur - a), rel);
}

// ---------- Bruitages ----------
// Sons libres de droits (assets/sfx/, voir assets/sfx/LICENCE.md), intégrés au
// jeu. Ils sont tous rangés au même volume : seul « v » règle leur place.
const buffers = new Map(); // nom -> { buf, on } ; on = début réel du son
function loadSfx() {
  for (const [name, bytes] of Object.entries(SFX_FILES)) {
    const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    ctx.decodeAudioData(copy, (buf) => {
      // Le MP3 ajoute un court silence au début : on le saute pour que le son
      // tombe pile sur l'action.
      const d = buf.getChannelData(0);
      let peak = 0;
      for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
      let i = 0;
      while (i < d.length && Math.abs(d[i]) < peak * 0.04) i++;
      buffers.set(name, { buf, on: Math.max(0, i / buf.sampleRate - 0.002) });
    }, () => {});
  }
}

// Joue un son : v = volume, r = vitesse (hauteur), j = petite variation de
// hauteur au hasard, t = retard, send = écho.
function hitSound(name, { v = 0.5, r = 1, j = 0, t = 0, dest = sfxBus, send = 0 } = {}, k = 1) {
  const s = buffers.get(name);
  if (!s) return;
  const src = ctx.createBufferSource();
  src.buffer = s.buf;
  src.playbackRate.value = r * (1 + (nativeRandom() * 2 - 1) * j);
  const g = ctx.createGain();
  g.gain.value = v * k;
  src.connect(g); g.connect(dest);
  if (send) { const e = ctx.createGain(); e.gain.value = send; g.connect(e); e.connect(revOf(dest)); }
  src.start(now() + t, s.on);
}

// Un même bruit répété ne doit jamais fatiguer : deux déclenchements trop
// proches n'en font qu'un, et une rafale devient de plus en plus discrète.
const recent = new Map(); // bruit -> { last, heat }
function calm(id, gap) {
  const t = now();
  const s = recent.get(id) || { last: -9, heat: 0 };
  if (t - s.last < gap) return 0;
  s.heat = Math.max(0, s.heat - (t - s.last) * 2.5) + 1;
  s.last = t;
  recent.set(id, s);
  return Math.max(0.4, 1 / (1 + Math.max(0, s.heat - 1.5) * 0.22));
}

// Tire une variante sans jamais rejouer la précédente.
const lastPick = new Map();
function pick(id, names) {
  let i = Math.floor(nativeRandom() * names.length);
  if (names.length > 1 && i === lastPick.get(id)) i = (i + 1) % names.length;
  lastPick.set(id, i);
  return names[i];
}

// Fabrique un bruitage : fn reçoit play(nom ou variantes, réglages) et les paramètres.
const make = (id, gap, fn) => (...args) => {
  if (!ctx) return;
  const k = calm(id, gap);
  if (k) fn((n, o) => hitSound(Array.isArray(n) ? pick(id, n) : n, o, k), ...args);
};
// Gamme pentatonique : une suite de points monte sans jamais sonner faux.
const PENTA = [0, 2, 4, 7, 9, 12];
const up = (k) => Math.pow(2, PENTA[((Math.round(k) || 0) % 6 + 6) % 6] / 12);

const SOUNDS = {
  // Menus
  move: [0.03, (p) => p(['click-tap-medium', 'click-tap-soft'], { v: 0.78, j: 0.04, dest: uiBus })],
  confirm: [0.05, (p) => { p('pop-medium-bubble', { v: 1.09, j: 0.02, dest: uiBus }); p('tone-step-3', { v: 0.52, t: 0.03, dest: uiBus, send: 0.2 }); }],
  back: [0.05, (p) => p('pop-medium-out', { v: 0.94, r: 0.72, j: 0.02, dest: uiBus })],
  locked: [0.12, (p) => p('notification-failure-knock', { v: 1.09, dest: uiBus })],
  join: [0.08, (p) => p('notification-success-bubble', { v: 1.3, send: 0.2 })],
  // Mouvements
  jump: [0.05, (p) => p('swish-soft', { v: 0.62, r: 1.2, j: 0.08 })],
  land: [0.06, (p) => p(['foley-fabric-touch', 'impact-light-soft'], { v: 0.47, j: 0.08 })],
  dash: [0.06, (p) => p('whoosh-fast-soft', { v: 0.66, r: 0.95, j: 0.08 })],
  whoosh: [0.06, (p) => p(['swish-medium', 'swish-soft'], { v: 0.44, j: 0.08 })],
  throw: [0.06, (p) => { p('whoosh-fast-soft', { v: 1.04, r: 1.1, j: 0.06 }); p('pop-small-out', { v: 0.47, r: 0.9 }); }],
  pickup: [0.05, (p) => p(['pop-small-in', 'pop-small-bubble'], { v: 1.56, j: 0.05 })],
  fall: [0.15, (p) => p('faller-1s-soft', { v: 0.94, r: 0.9, j: 0.03 })],
  // Chocs
  hit: [0.05, (p, power = 1) => {
    p(power >= 0.9 ? ['impact-heavy-soft', 'impact-heavy-firm'] : ['impact-medium-soft', 'impact-medium-firm', 'impact-medium-hard'], { v: 4.94 * power, j: 0.07 });
    p('impact-light-firm', { v: 2.08 * power, j: 0.08 });
  }],
  bonk: [0.05, (p) => { p('foley-wood-touch', { v: 2.5, r: 0.95, j: 0.07 }); p('pop-large-in', { v: 1.04, r: 0.9 }); }],
  kick: [0.05, (p) => { p('impact-medium-firm', { v: 3.09, r: 1.1, j: 0.06 }); p('pop-large-out', { v: 1.55, j: 0.05 }); }],
  bounce: [0.07, (p) => p(['pop-large-in', 'foley-plastic-touch'], { v: 1.33, j: 0.08 })],
  crash: [0.08, (p) => { p('impact-heavy-soft', { v: 1.43, j: 0.05 }); p('props-box-open', { v: 1.17, r: 1.2, j: 0.05 }); p('foley-glass-touch', { v: 0.52, t: 0.05, j: 0.1, send: 0.2 }); }],
  explode: [0.1, (p) => { p('boom-hit-medium', { v: 5.43, j: 0.04 }); p('appear-poof', { v: 2.96, r: 0.8, send: 0.25 }); }],
  crumble: [0.08, (p) => p('foley-wood-slide', { v: 0.33, r: 0.8, j: 0.1 })],
  splash: [0.1, (p) => p('props-splash', { v: 1.61, r: 0.95, j: 0.06, send: 0.15 })],
  clang: [0.1, (p) => { p('cinematic-metal-big', { v: 1.56, r: 1.6 }); p('tone-ding-low', { v: 1.04, r: 0.75, send: 0.3 }); }],
  gong: [0.2, (p) => { p('cinematic-metal-big', { v: 1.66, r: 1.1 }); p('tone-ding-low', { v: 1.04, r: 0.5, send: 0.4 }); }],
  // Points, pièces et couronne
  coin: [0.06, (p, k = 0) => { p('tone-step-4', { v: 0.94, r: up(k), send: 0.15 }); p('money-coin-drop', { v: 0.21, r: 0.85, j: 0.05 }); }],
  point: [0.06, (p) => { p('tone-step-3', { v: 0.83 }); p('tone-step-5', { v: 0.83, t: 0.08, send: 0.2 }); }],
  goal: [0.15, (p) => p('notification-success-fanfare', { v: 1.5, send: 0.2 })],
  goldify: [0.15, (p) => { p('shimmer-medium-soft', { v: 1.17, send: 0.3 }); p('notification-success-flourish', { v: 0.91 }); }],
  crown: [0.12, (p) => { p('notification-success-chime', { v: 0.94, r: 0.9, send: 0.3 }); p('shimmer-short-soft', { v: 0.49, t: 0.12 }); }],
  crownSteal: [0.12, (p) => { p('whoosh-medium-soft', { v: 0.73, r: 1.3 }); p('notification-success-flourish', { v: 1.09, t: 0.06, send: 0.3 }); }],
  crownFall: [0.3, (p) => p('shimmer-medium-soft', { v: 0.83, r: 0.75, send: 0.5 })],
  // Déroulé d'une manche
  count: [0.1, (p) => p('tone-step-1', { v: 1.43 })],
  go: [0.15, (p) => p('notification-success-clear', { v: 1.56, r: 0.94, send: 0.2 })],
  whistle: [0.2, (p) => { p('tone-ding-low', { v: 0.98, r: 1.12, send: 0.2 }); p('tone-ding-low', { v: 0.98, r: 0.84, t: 0.2, send: 0.3 }); }],
  tick: [0.05, (p) => p('mechanical-switch-light', { v: 0.71, j: 0.03 })],
  warn: [0.08, (p) => p('click-rocker-medium', { v: 0.54, j: 0.06 })],
  wheel: [0.03, (p) => p('click-rocker-soft', { v: 0.62, j: 0.04 })],
  fanfare: [0.4, (p) => { p('sting-playful-short', { v: 1.66, send: 0.2 }); p('sting-bright-short', { v: 0.99, t: 0.65, send: 0.25 }); p('celebration-applause-small', { v: 0.66, t: 0.5 }); }],
  // Emotes
  raspberry: [0.2, (p) => p('transform-deflate', { v: 0.72, r: 0.85, j: 0.05 })],
  wink: [0.1, (p) => { p('pop-small-bubble', { v: 0.94 }); p('shimmer-short-soft', { v: 0.68, t: 0.06, send: 0.3 }); }],
};
export const sfx = Object.fromEntries(Object.entries(SOUNDS).map(([id, [gap, fn]]) => [id, make(id, gap, fn)]));

// ---------- Cris (formants) ----------
const VOWELS = { a: [800, 1200], e: [480, 1900], i: [300, 2300], o: [500, 880], u: [330, 760], r: [600, 1400] };

export function cry(def, pitchMul = 1) {
  if (!ctx || !def) return;
  let t = now() + 0.01;
  for (const [rel, dur, vowel, slide = 0] of def.notes) {
    const f = def.base * rel * pitchMul;
    const src = ctx.createOscillator();
    src.type = def.wave || 'sawtooth';
    src.frequency.setValueAtTime(f, t);
    src.frequency.linearRampToValueAtTime(f * (1 + slide), t + dur);
    if (def.vibrato) {
      const lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.frequency.value = def.vibrato;
      lg.gain.value = f * 0.04;
      lfo.connect(lg); lg.connect(src.frequency);
      lfo.start(t); lfo.stop(t + dur + 0.2);
    }
    const out = ctx.createGain();
    env(out, t, 0.02, 0.32, dur, 0.04);
    const [f1, f2] = VOWELS[vowel] || VOWELS.a;
    for (const [ff, gain] of [[f1, 1], [f2, 0.6]]) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = ff * (def.formantShift || 1); bp.Q.value = 6;
      const g = ctx.createGain(); g.gain.value = gain * 1.6;
      src.connect(bp); bp.connect(g); g.connect(out);
    }
    if (def.raw) { const rg = ctx.createGain(); rg.gain.value = def.raw; src.connect(rg); rg.connect(out); }
    // Voix adoucie : moins forte et sans les aigus qui grésillent.
    const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 1700; soft.Q.value = 0.5;
    const lvl = ctx.createGain(); lvl.gain.value = 0.55;
    out.connect(soft); soft.connect(lvl); lvl.connect(sfxBus);
    const s = ctx.createGain(); s.gain.value = 0.25; lvl.connect(s); s.connect(sfxRev);
    src.start(t); src.stop(t + dur + 0.25);
    t += dur + (def.gap || 0.02);
  }
}

// ---------- Musique ----------
const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixo: [0, 2, 4, 5, 7, 9, 10],
  harm: [0, 2, 3, 5, 7, 8, 11],
};
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// Construit une mélodie à partir des accords : notes de l'accord sur les temps
// forts, notes de passage ailleurs, phrase A A' B A.
function buildSong(th) {
  const sc = SCALES[th.scale];
  const rnd = seeded(th.seed);
  const deg = (d) => Math.floor(d / 7) * 12 + sc[((d % 7) + 7) % 7];
  const bars = th.prog.length;
  const phrase = (variant) => {
    const out = [];
    let cur = 7 + th.prog[0];
    for (let b = 0; b < bars; b++) {
      const root = th.prog[b];
      const chordDegs = [root, root + 2, root + 4].map((d) => d + 7);
      for (let s = 0; s < 8; s++) {
        const on = th.rhythm[(s + (variant === 'B' ? 3 : 0)) % th.rhythm.length];
        if (!on || (variant === 'B' && s === 7 && b % 2 === 1)) { out.push(null); continue; }
        let target;
        if (s % 2 === 0) {
          target = chordDegs.reduce((best, d) => (Math.abs(d - cur) < Math.abs(best - cur) ? d : best), chordDegs[0]);
          if (rnd() < 0.35) target = chordDegs[Math.floor(rnd() * 3)] + (rnd() < 0.3 ? 7 : 0);
        } else target = cur + (rnd() < 0.5 ? 1 : -1) * (rnd() < 0.8 ? 1 : 2);
        if (variant === 'B') target += 2;
        target = Math.max(4, Math.min(16, target));
        cur = target;
        out.push(target);
      }
    }
    return out;
  };
  const A = phrase('A');
  const A2 = A.slice();
  for (let i = A2.length - 8; i < A2.length; i++) if (A2[i] != null && i % 2 === 0) A2[i] = 7 + th.prog[0] + (i === A2.length - 8 ? 4 : 0);
  const B = phrase('B');
  const mel = [...A, ...A2, ...B, ...A].map((d) => (d == null ? null : th.key + 12 + deg(d)));
  const progAll = [...th.prog, ...th.prog, ...th.prog, ...th.prog];
  return { mel, chords: progAll.map((r) => [r, r + 2, r + 4].map((d) => th.key + deg(d))), roots: progAll.map((r) => th.key - 12 + deg(r)) };
}

// Morceau à essayer pour chaque thème (fichier docs/music/NOM.mp3).
const FILE_OF = { menu: 'accueil', podium: 'victoire' };
export const trackFor = (family, sudden) => (sudden ? 'mortsubite' : family === 'collecte' ? 'collecte' : family === 'reflexes' ? 'reflexes' : 'bagarre');

const music = {
  current: null,
  timer: null,
  step: 0,
  nextT: 0,
  pending: null,
  song: null,
  // Musiques d'Alan (fichiers MP3 dans music/) ; si le fichier manque,
  // on garde la musique synthétisée du thème.
  missing: new Set(),
  play(name, track = FILE_OF[name]) {
    const key = name + '|' + (track || '');
    if (this.current === key) return;
    if (!ctx) { this.pending = name; this.pendingTrack = track; return; }
    this.stop();
    if (track && !this.missing.has(track)) { this.playFile(name, track, key); return; }
    this.playSynth(name, key);
  },
  playFile(name, track, key) {
    // L'iPhone n'autorise la musique que sur un lecteur déjà lancé par un appui :
    // on garde donc le même lecteur pour tous les morceaux.
    const a = isTouch ? (this.shared ||= new Audio()) : new Audio();
    a.src = 'music/' + track + '.mp3';
    a.loop = track !== 'victoire';
    this.current = key;
    this.audio = a;
    this.direct = false;
    const bus = (this.bus = ctx.createGain());
    bus.gain.value = 0.0001;
    bus.gain.linearRampToValueAtTime(1, now() + 0.6);
    bus.connect(musicBus);
    // Sur le site (même origine) le morceau passe par les réglages de volume ;
    // sinon (fichier local), on règle directement le volume du lecteur.
    if (location.protocol !== 'file:') { try { a.node ||= ctx.createMediaElementSource(a); a.node.disconnect(); a.node.connect(bus); } catch { this.direct = true; } } else this.direct = true;
    applyVolumes();
    const fail = () => {
      if (this.audio !== a) return;
      this.missing.add(track);
      this.stop(0.05);
      this.playSynth(name, key);
    };
    a.onerror = fail;
    a.play().catch((e) => { if (e && e.name !== 'NotAllowedError' && e.name !== 'AbortError') fail(); });
  },
  // Relance la musique après un appui (démarrage refusé, retour d'arrière-plan).
  kick() { if (this.audio && this.audio.paused && !this.audio.ended) this.audio.play().catch(() => {}); },
  playSynth(name, key) {
    const th = THEMES[name];
    if (!th) return;
    this.current = key;
    this.th = th;
    this.song = buildSong(th);
    this.step = 0;
    this.nextT = now() + 0.08;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0.0001;
    this.bus.gain.linearRampToValueAtTime(1, now() + 0.6);
    this.bus.connect(musicBus);
    const sendG = ctx.createGain(); sendG.gain.value = 0.35; this.bus.connect(sendG); sendG.connect(musRev);
    this.timer = setInterval(() => this.tick(), 25);
  },
  stop(fade = 0.4) {
    if (this.audio) { const a = this.audio; this.audio = null; setTimeout(() => { if (a !== this.shared) { a.pause(); a.src = ''; } else if (!this.audio) a.pause(); }, fade * 1000 + 50); }
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.bus && ctx) {
      const b = this.bus;
      b.gain.cancelScheduledValues(now());
      b.gain.setValueAtTime(b.gain.value, now());
      b.gain.linearRampToValueAtTime(0.0001, now() + fade);
      setTimeout(() => b.disconnect(), fade * 1000 + 100);
    }
    this.bus = null;
    this.current = null;
  },
  tick() {
    const th = this.th;
    const sixteenth = 60 / th.bpm / 4;
    while (this.nextT < now() + 0.12) {
      this.schedule(this.step, this.nextT, sixteenth);
      this.step++;
      const swing = this.step % 2 === 1 ? th.swing || 0 : -(th.swing || 0);
      this.nextT += sixteenth * (1 + swing);
    }
  },
  schedule(step, t, s16) {
    const th = this.th;
    const song = this.song;
    const totalBars = song.roots.length;
    const bar = Math.floor(step / 16) % totalBars;
    const inBar = step % 16;
    const b = this.bus;
    const v = (type, f, dur, vol, at = 0.005, rel = 0.05, filt = null) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
      const g = ctx.createGain(); env(g, t, at, vol, dur, rel);
      if (filt) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = filt; o.connect(lp); lp.connect(g); } else o.connect(g);
      g.connect(b); o.start(t); o.stop(t + dur + rel * 6 + 0.02);
      return o;
    };
    // Batterie
    const dr = th.drums;
    if (dr.kick[inBar]) { const o = v('sine', 150, 0.16, 0.55, 0.002, 0.05); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14); }
    if (dr.snare[inBar]) {
      const src = ctx.createBufferSource(); src.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.7;
      const g = ctx.createGain(); env(g, t, 0.002, 0.28, 0.1, 0.04); src.connect(f); f.connect(g); g.connect(b); src.start(t, nativeRandom()); src.stop(t + 0.4);
      v('triangle', 210, 0.06, 0.18, 0.002, 0.03);
    }
    if (dr.hat[inBar]) {
      const src = ctx.createBufferSource(); src.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7500;
      const g = ctx.createGain(); env(g, t, 0.001, dr.hat[inBar] === 2 ? 0.12 : 0.07, 0.025, 0.02); src.connect(f); f.connect(g); g.connect(b); src.start(t, nativeRandom()); src.stop(t + 0.2);
    }
    // Basse
    const root = song.roots[bar];
    const bp = th.bass[inBar];
    if (bp != null) v(th.bassWave || 'triangle', mtof(root + bp), s16 * 1.6, 0.32, 0.005, 0.04, th.bassWave === 'sawtooth' ? 700 : null);
    // Accords
    const cp = th.chordPattern[inBar];
    if (cp) {
      const ch = song.chords[bar];
      if (th.chordStyle === 'arp') {
        const n = ch[(Math.floor(step / 2)) % 3] + 12;
        v('triangle', mtof(n), s16 * 1.2, 0.09, 0.003, 0.05);
      } else ch.forEach((n) => v(th.chordWave || 'square', mtof(n), s16 * (cp === 2 ? 3 : 0.9), 0.045, 0.004, 0.04, 2400));
    }
    // Mélodie (croches)
    if (inBar % 2 === 0) {
      const idx = (Math.floor(step / 2)) % song.mel.length;
      const n = song.mel[idx];
      if (n != null) {
        const o = v(th.leadWave || 'square', mtof(n), s16 * 1.7, th.leadVol || 0.08, 0.01, 0.06, 3800);
        if (th.leadVib) { const lfo = ctx.createOscillator(); const lg = ctx.createGain(); lfo.frequency.value = 5.5; lg.gain.value = 4; lfo.connect(lg); lg.connect(o.detune); lfo.start(t); lfo.stop(t + s16 * 2); }
        if (th.leadEcho) v('sine', mtof(n + 12), s16 * 1.4, 0.035, 0.01, 0.05);
      }
    }
  },
};

export { music };

// Téléphone verrouillé ou autre appli au premier plan : silence, puis reprise.
export function suspendAudio() { if (music.audio) music.audio.pause(); if (ctx) ctx.suspend().catch(() => {}); }
export function resumeAudio() { if (ctx) ctx.resume().catch(() => {}); music.kick(); }

// Pour les tests : gains réels des bus.
export const audioState = () => (ctx ? { master: master.gain.value, music: musicBus.gain.value, sfx: sfxBus.gain.value, ui: uiBus.gain.value, musRev: musRev.gain.value, sfxRev: sfxRev.gain.value, uiRev: uiRev.gain.value, file: music.audio ? { src: music.audio.src.split('/').pop(), vol: music.audio.volume, muted: music.audio.muted, direct: music.direct, paused: music.audio.paused } : null, current: music.current, sounds: buffers.size } : null);
