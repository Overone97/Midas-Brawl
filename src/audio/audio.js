// Son entièrement synthétisé avec la Web Audio API : bruitages, cris des
// personnages (synthèse de formants) et musique générée (un thème par monde).
import { settings } from '../engine/settings.js';
import { THEMES } from './themes.js';
import { nativeRandom } from '../engine/util.js';
import { isTouch } from '../engine/device.js';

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

function tone({ type = 'sine', f0 = 440, f1 = null, dur = 0.15, vol = 0.3, a = 0.005, t = 0, dest = sfxBus, rel = 0.04, glide = 'exp', send = 0, detune = 0 }) {
  if (!ctx) return;
  const st = now() + t;
  const o = ctx.createOscillator();
  o.type = type;
  o.detune.value = detune;
  o.frequency.setValueAtTime(f0, st);
  if (f1 != null) {
    if (glide === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), st + dur);
    else o.frequency.linearRampToValueAtTime(f1, st + dur);
  }
  const g = ctx.createGain();
  env(g, st, a, vol, dur, rel);
  o.connect(g); g.connect(dest);
  if (send) { const s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(revOf(dest)); }
  o.start(st); o.stop(st + dur + rel * 6 + 0.05);
}

function noise({ dur = 0.2, vol = 0.3, type = 'bandpass', f0 = 1000, f1 = null, q = 1, t = 0, a = 0.003, dest = sfxBus, rel = 0.05, send = 0 }) {
  if (!ctx) return;
  const st = now() + t;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, st);
  if (f1 != null) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), st + dur);
  const g = ctx.createGain();
  env(g, st, a, vol, dur, rel);
  src.connect(f); f.connect(g); g.connect(dest);
  if (send) { const s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(revOf(dest)); }
  src.start(st, nativeRandom() * 0.5); src.stop(st + dur + rel * 6 + 0.05);
}

// ---------- Bruitages ----------
export const sfx = {
  move() { tone({ type: 'triangle', f0: 880, f1: 990, dur: 0.05, dest: uiBus, vol: 0.12 }); },
  confirm() { tone({ type: 'square', f0: 660, dur: 0.06, dest: uiBus, vol: 0.1 }); tone({ type: 'square', f0: 990, dur: 0.1, dest: uiBus, vol: 0.1, t: 0.06, send: 0.3 }); },
  back() { tone({ type: 'triangle', f0: 500, f1: 300, dur: 0.12, dest: uiBus, vol: 0.14 }); },
  join() { [523, 659, 784, 1046].forEach((f, i) => tone({ type: 'square', f0: f, dur: 0.07, vol: 0.09, t: i * 0.045, send: 0.3 })); },
  locked() { tone({ type: 'square', f0: 180, dur: 0.12, dest: uiBus, vol: 0.12 }); },
  jump() { tone({ type: 'square', f0: 260, f1: 620, dur: 0.12, vol: 0.08 }); },
  land() { noise({ dur: 0.07, vol: 0.12, type: 'lowpass', f0: 600 }); },
  dash() { noise({ dur: 0.18, vol: 0.22, type: 'bandpass', f0: 600, f1: 2600, q: 1.2 }); },
  whoosh() { noise({ dur: 0.16, vol: 0.18, type: 'bandpass', f0: 1800, f1: 500, q: 2 }); },
  hit(power = 1) {
    tone({ type: 'sine', f0: 180, f1: 50, dur: 0.18, vol: 0.5 * power });
    noise({ dur: 0.12, vol: 0.35 * power, type: 'lowpass', f0: 3200, f1: 400 });
    tone({ type: 'square', f0: 1400, f1: 700, dur: 0.05, vol: 0.08 * power });
  },
  bonk() { tone({ type: 'triangle', f0: 340, f1: 140, dur: 0.12, vol: 0.3 }); noise({ dur: 0.05, vol: 0.18, type: 'highpass', f0: 2500 }); },
  pickup() { tone({ type: 'triangle', f0: 400, f1: 800, dur: 0.08, vol: 0.18 }); },
  throw() { noise({ dur: 0.2, vol: 0.2, type: 'bandpass', f0: 900, f1: 3000, q: 1.5 }); tone({ type: 'triangle', f0: 500, f1: 260, dur: 0.12, vol: 0.12 }); },
  crash() {
    noise({ dur: 0.3, vol: 0.38, type: 'lowpass', f0: 2400, f1: 300 });
    tone({ type: 'square', f0: 220, f1: 90, dur: 0.1, vol: 0.12 });
    for (let i = 0; i < 4; i++) tone({ type: 'sine', f0: 1800 + nativeRandom() * 1600, dur: 0.06, vol: 0.06, t: 0.04 + i * 0.05, send: 0.4 });
  },
  explode() {
    tone({ type: 'sine', f0: 120, f1: 30, dur: 0.55, vol: 0.7 });
    noise({ dur: 0.6, vol: 0.5, type: 'lowpass', f0: 4000, f1: 150, rel: 0.12, send: 0.3 });
  },
  coin(k = 0) { const f = 1320 * Math.pow(1.06, k % 6); tone({ type: 'square', f0: f, dur: 0.04, vol: 0.06 }); tone({ type: 'square', f0: f * 1.5, dur: 0.12, vol: 0.06, t: 0.04, send: 0.3 }); },
  bounce() { tone({ type: 'sine', f0: 520, f1: 380, dur: 0.07, vol: 0.18 }); },
  kick() { tone({ type: 'sine', f0: 300, f1: 120, dur: 0.1, vol: 0.35 }); noise({ dur: 0.08, vol: 0.25, type: 'bandpass', f0: 2400, q: 0.8 }); },
  goal() {
    tone({ type: 'sawtooth', f0: 220, f1: 110, dur: 0.35, vol: 0.18 });
    [880, 1100, 1320, 1760].forEach((f, i) => tone({ type: 'sine', f0: f, dur: 0.12, vol: 0.08, t: 0.05 + i * 0.05, send: 0.5 }));
  },
  crumble() { noise({ dur: 0.35, vol: 0.16, type: 'lowpass', f0: 900, f1: 200 }); },
  warn() { tone({ type: 'triangle', f0: 1500, dur: 0.05, vol: 0.05 }); },
  fall() { tone({ type: 'sine', f0: 900, f1: 180, dur: 0.7, vol: 0.14, glide: 'lin' }); },
  splash() {
    noise({ dur: 0.45, vol: 0.32, type: 'bandpass', f0: 1600, f1: 400, q: 0.7, send: 0.3 });
    [1568, 2093, 2637].forEach((f, i) => tone({ type: 'sine', f0: f, dur: 0.25, vol: 0.06, t: 0.1 + i * 0.06, send: 0.6 }));
  },
  goldify() {
    [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone({ type: 'sine', f0: f, dur: 0.35, vol: 0.09, t: i * 0.06, send: 0.7 }));
    tone({ type: 'triangle', f0: 2093, dur: 0.6, vol: 0.05, t: 0.36, send: 0.8 });
  },
  count() { tone({ type: 'square', f0: 660, dur: 0.12, vol: 0.12 }); },
  go() { [523, 659, 784].forEach((f) => tone({ type: 'square', f0: f * 2, dur: 0.4, vol: 0.08, send: 0.4 })); },
  whistle() { tone({ type: 'sine', f0: 2200, f1: 2400, dur: 0.35, vol: 0.12 }); tone({ type: 'sine', f0: 2200, dur: 0.25, vol: 0.1, t: 0.4 }); },
  tick() { tone({ type: 'square', f0: 1200, dur: 0.03, vol: 0.06 }); },
  fanfare() {
    const n = [[523, 0, 0.12], [523, 0.13, 0.12], [523, 0.26, 0.12], [698, 0.4, 0.5], [880, 0.95, 0.15], [784, 1.12, 0.15], [1046, 1.3, 0.8]];
    n.forEach(([f, t, d]) => { tone({ type: 'square', f0: f, dur: d, vol: 0.09, t, send: 0.4 }); tone({ type: 'triangle', f0: f / 2, dur: d, vol: 0.12, t }); });
  },
  point() { tone({ type: 'square', f0: 990, f1: 1320, dur: 0.08, vol: 0.08, send: 0.3 }); },
  // Gong métallique d'une statue d'or : partiels inharmoniques + choc.
  clang() {
    noise({ dur: 0.05, vol: 0.3, type: 'highpass', f0: 3000 });
    [[392, 0.16], [1046, 0.1], [1590, 0.07], [2390, 0.05], [3120, 0.03]].forEach(([f, v]) => tone({ type: 'sine', f0: f, dur: 0.9, vol: v, a: 0.002, rel: 0.25, send: 0.6 }));
    tone({ type: 'triangle', f0: 130, f1: 90, dur: 0.3, vol: 0.25 });
  },
  crown() {
    [784, 988, 1175, 1568].forEach((f, i) => tone({ type: 'square', f0: f, dur: 0.09, vol: 0.07, t: i * 0.06, send: 0.5 }));
    tone({ type: 'sine', f0: 2093, dur: 0.5, vol: 0.06, t: 0.26, send: 0.8 });
  },
  crownSteal() {
    noise({ dur: 0.25, vol: 0.12, type: 'bandpass', f0: 1800, f1: 600, q: 1.5 });
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.12, vol: 0.09, t: 0.05 + i * 0.05, send: 0.5 }));
    tone({ type: 'sine', f0: 2637, dur: 0.6, vol: 0.06, t: 0.3, send: 0.9 });
  },
  crownFall() {
    for (let i = 0; i < 6; i++) tone({ type: 'sine', f0: 2400 - i * 180, dur: 0.18, vol: 0.035, t: i * 0.2, send: 0.9 });
  },
  wheel() { tone({ type: 'square', f0: 1700, dur: 0.02, vol: 0.05 }); },
  raspberry() { tone({ type: 'sawtooth', f0: 140, f1: 110, dur: 0.45, vol: 0.12, detune: 30 }); noise({ dur: 0.45, vol: 0.12, type: 'bandpass', f0: 400, q: 3 }); },
  wink() { tone({ type: 'sine', f0: 1800, f1: 2600, dur: 0.12, vol: 0.08, send: 0.6 }); tone({ type: 'sine', f0: 2600, dur: 0.25, vol: 0.05, t: 0.1, send: 0.8 }); },
};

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
    out.connect(sfxBus);
    const s = ctx.createGain(); s.gain.value = 0.25; out.connect(s); s.connect(sfxRev);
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
    if (location.protocol.startsWith('http')) { try { a.node ||= ctx.createMediaElementSource(a); a.node.disconnect(); a.node.connect(bus); } catch { this.direct = true; } } else this.direct = true;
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
export const audioState = () => (ctx ? { master: master.gain.value, music: musicBus.gain.value, sfx: sfxBus.gain.value, ui: uiBus.gain.value, musRev: musRev.gain.value, sfxRev: sfxRev.gain.value, uiRev: uiRev.gain.value, file: music.audio ? { src: music.audio.src.split('/').pop(), vol: music.audio.volume, muted: music.audio.muted, direct: music.direct, paused: music.audio.paused } : null, current: music.current } : null);
