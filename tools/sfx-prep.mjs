// Prépare les bruitages : node tools/sfx-prep.mjs DOSSIER_WAV
// Chaque son est mis en mono, débarrassé de ses aigus perçants, ramené au même
// volume perçu (pic d'énergie sur 50 ms à -20 dB) et rangé en MP3 dans assets/sfx/.
// Source : SFX Kit by Wyzowl (https://github.com/wyzowl/sfx-kit), licence CC0 1.0.
import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync, statSync, mkdirSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = process.argv[2];
if (!src) { console.error('Usage : node tools/sfx-prep.mjs DOSSIER_WAV'); process.exit(1); }
const out = join(dirname(fileURLToPath(import.meta.url)), '../assets/sfx');
mkdirSync(out, { recursive: true });
// nom : coupe des aigus en Hz (9000 = presque intact)
const SOUNDS = {
  'click-tap-medium': 9000, 'click-tap-soft': 9000, 'click-rocker-soft': 9000, 'click-rocker-medium': 9000,
  'pop-small-in': 9000, 'pop-small-out': 9000, 'pop-small-bubble': 9000,
  'pop-medium-in': 9000, 'pop-medium-out': 9000, 'pop-medium-bubble': 9000, 'pop-large-in': 9000, 'pop-large-out': 9000,
  'swish-soft': 9000, 'swish-medium': 9000, 'zip-out-soft': 9000, 'whoosh-fast-soft': 5000, 'whoosh-medium-soft': 5000,
  'impact-light-soft': 9000, 'impact-light-firm': 9000, 'impact-medium-soft': 9000, 'impact-medium-firm': 9000, 'impact-medium-hard': 9000,
  'impact-heavy-soft': 9000, 'impact-heavy-firm': 9000,
  'foley-wood-touch': 9000, 'foley-wood-slide': 5000, 'foley-fabric-touch': 6000, 'foley-glass-touch': 6000, 'foley-plastic-touch': 9000,
  'props-box-open': 5000, 'props-splash': 6000, 'props-shop-bell': 5000, 'mechanical-switch-light': 6000,
  'money-coin-drop': 3500, 'money-coins-pour': 3500, 'money-coin-stack': 4000,
  'boom-hit-medium': 9000, 'appear-poof': 4500, 'cinematic-metal-big': 6000, 'transform-deflate': 5000, 'faller-1s-soft': 3500,
  'tone-step-1': 9000, 'tone-step-2': 9000, 'tone-step-3': 9000, 'tone-step-4': 9000, 'tone-step-5': 9000, 'tone-ding-low': 6000,
  'notification-success-bubble': 9000, 'notification-success-chime': 6000, 'notification-success-clear': 9000,
  'notification-success-fanfare': 9000, 'notification-success-flourish': 9000, 'notification-failure-knock': 9000,
  'shimmer-short-soft': 5000, 'shimmer-medium-soft': 5000, 'sting-playful-short': 9000, 'sting-bright-short': 6000,
  'celebration-applause-small': 5000,
};
const files = new Map();
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (f.endsWith('.wav')) files.set(basename(f, '.wav'), p); } })(src);
const SR = 44100;
for (const [name, cut] of Object.entries(SOUNDS)) {
  const file = files.get(name);
  if (!file) { console.error('Son introuvable :', name); process.exitCode = 1; continue; }
  const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-af', `lowpass=f=${cut}`, '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }).stdout;
  const x = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const w = Math.round(SR * 0.05);
  let sum = 0, best = 0, peak = 0;
  for (let i = 0; i < x.length + w; i++) {
    if (i < x.length) { sum += x[i] * x[i]; peak = Math.max(peak, Math.abs(x[i])); }
    if (i >= w) sum -= x[i - w] * x[i - w];
    best = Math.max(best, sum);
  }
  const gain = Math.min(0.1 / Math.sqrt(best / w), 0.9 / peak);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-ac', '1', '-ar', String(SR), '-af', `lowpass=f=${cut},volume=${gain.toFixed(4)}`, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '64k', join(out, name + '.mp3')]);
}
