// Thèmes musicaux : un par monde, plus le menu et le podium.
// prog : degrés de la gamme pour chaque mesure ; rhythm : croches jouées.
const X = 1, _ = 0;
const FOUR = [X, _, _, _, X, _, _, _, X, _, _, _, X, _, _, _];
const BACKBEAT = [_, _, _, _, X, _, _, _, _, _, _, _, X, _, _, _];
const HATS8 = [2, _, 1, _, 2, _, 1, _, 2, _, 1, _, 2, _, 1, X];
const HATS16 = [2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 2, 1];

export const THEMES = {
  menu: {
    key: 60, scale: 'major', bpm: 108, seed: 7, prog: [0, 5, 3, 4],
    rhythm: [X, _, X, X, _, X, X, _], swing: 0.08,
    drums: { kick: [X, _, _, _, _, _, X, _, X, _, _, _, _, _, _, _], snare: BACKBEAT, hat: HATS8 },
    bass: [0, null, null, 12, null, null, 7, null, 0, null, 12, null, 7, null, 5, null],
    chordPattern: [_, _, X, _, _, _, X, _, _, _, X, _, _, _, X, _], chordWave: 'square',
    leadWave: 'square', leadVol: 0.07, leadVib: true, leadEcho: true,
  },
  plaine: {
    key: 65, scale: 'major', bpm: 132, seed: 21, prog: [0, 3, 4, 0],
    rhythm: [X, X, _, X, X, _, X, X], swing: 0.06,
    drums: { kick: FOUR, snare: BACKBEAT, hat: HATS8 },
    bass: [0, null, 7, null, 12, null, 7, null, 0, null, 7, null, 12, null, 10, null],
    chordPattern: [_, _, X, _, _, _, X, _, _, _, X, _, _, _, X, X], chordWave: 'square',
    leadWave: 'square', leadVol: 0.075, leadEcho: true,
  },
  cour: {
    key: 67, scale: 'mixo', bpm: 142, seed: 33, prog: [0, 6, 3, 4],
    rhythm: [X, _, X, X, X, _, X, _],
    drums: { kick: [X, _, _, _, _, _, _, X, X, _, _, _, _, _, _, _], snare: BACKBEAT, hat: HATS16 },
    bass: [0, null, 0, 12, null, 0, 10, null, 0, null, 0, 12, null, 7, 5, null], bassWave: 'sawtooth',
    chordPattern: [_, _, X, _, _, _, X, _, _, _, X, _, _, _, X, _], chordWave: 'square',
    leadWave: 'sawtooth', leadVol: 0.055, leadVib: true,
  },
  temple: {
    key: 62, scale: 'dorian', bpm: 124, seed: 48, prog: [0, 3, 6, 4],
    rhythm: [X, _, X, _, X, X, _, X],
    drums: { kick: [X, _, _, X, _, _, X, _, X, _, _, X, _, _, _, _], snare: BACKBEAT, hat: HATS8 },
    bass: [0, null, null, 0, null, null, 12, null, 0, null, null, 0, 10, null, 7, null], bassWave: 'sawtooth',
    chordPattern: [X, X, X, X, X, X, X, X, X, X, X, X, X, X, X, X], chordStyle: 'arp',
    leadWave: 'triangle', leadVol: 0.12, leadVib: true, leadEcho: true,
  },
  volcan: {
    key: 64, scale: 'harm', bpm: 148, seed: 66, prog: [0, 5, 3, 4],
    rhythm: [X, X, X, _, X, X, X, _],
    drums: { kick: [X, _, X, _, X, _, X, _, X, _, X, _, X, _, X, X], snare: BACKBEAT, hat: HATS16 },
    bass: [0, 0, 12, 0, 0, 12, 0, 10, 0, 0, 12, 0, 7, 7, 5, 5], bassWave: 'sawtooth',
    chordPattern: [X, _, _, X, _, _, X, _, X, _, _, X, _, _, X, _], chordWave: 'sawtooth',
    leadWave: 'square', leadVol: 0.07, leadVib: true,
  },
  podium: {
    key: 67, scale: 'major', bpm: 116, seed: 90, prog: [0, 3, 4, 0],
    rhythm: [X, _, X, _, X, X, X, _],
    drums: { kick: FOUR, snare: BACKBEAT, hat: HATS16 },
    bass: [0, null, 7, null, 12, null, 7, null, 0, null, 7, null, 12, null, 7, null],
    chordPattern: [X, _, _, _, X, _, _, _, X, _, _, _, X, _, _, _], chordWave: 'square',
    leadWave: 'square', leadVol: 0.08, leadEcho: true, leadVib: true,
  },
};
