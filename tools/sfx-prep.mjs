// Prépare les bruitages : node tools/sfx-prep.mjs DOSSIER
// Chaque son est mis en mono, débarrassé de ses aigus perçants, ramené au même
// volume perçu (pic d'énergie sur 50 ms à -20 dB) et rangé en MP3 dans assets/sfx/.
// DOSSIER contient un sous-dossier par collection CC0 d'OpenGameArt (voir PACKS
// et assets/sfx/LICENCE.md).
import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = process.argv[2];
if (!src) { console.error('Usage : node tools/sfx-prep.mjs DOSSIER'); process.exit(1); }
const out = join(dirname(fileURLToPath(import.meta.url)), '../assets/sfx');
mkdirSync(out, { recursive: true });
// Collection (nom de sa page sur opengameart.org/content/), coupe des aigus en Hz, sons.
const PACKS = [
  ['51-ui-sound-effects-buttons-switches-and-clicks', 6000, 'click1 click2 rollover4 rollover5 switch11 switch22 switch23'],
  ['54-casino-sound-effects-cards-dice-chips', 6000, 'chip-lay-3 die-throw-4'],
  ['100-cc0-sfx', 5000, 'plop_02 wooden_01 wooden_03 hit_03 gong_01 gong_02'],
  ['100-cc0-sfx', 3500, 'glass_02'],
  ['100-cc0-sfx-2', 1500, 'sfx100v2_air_02 sfx100v2_air_03'],
  ['100-cc0-sfx-2', 5000, 'sfx100v2_hit_01'],
  ['50-rpg-sound-effects', 5000, 'cloth1 cloth2 cloth4 footstep00 footstep05 footstep06 footstep08 metalPot1'],
  ['37-hitspunches', 5000, 'hit22 hit24 hit26 hit28 hit29 hit32'],
  ['100-cc0-metal-and-wood-sfx', 4500, 'wood_hit_05 wood_hit_07 wood_hit_08 wood_hit_09 wood_falling_04 wood_falling_05 wood_slam_04'],
  ['75-cc0-breaking-falling-hit-sfx', 4500, 'bfh1_wood_hit_01 bfh1_rock_falling_02'],
  ['80-cc0-rpg-sfx', 4500, 'item_stone_01 item_wood_02 item_gem_01'],
  ['80-cc0-rpg-sfx', 3200, 'item_coins_01 item_coins_02'],
  ['25-cc0-bang-firework-sfx', 4500, 'cannon_02 bang_03 bang_07 fw_06 fw_05'],
  ['40-cc0-water-splash-slime-sfx', 3500, 'splash_02 splash_10 splash_13 slime_10 slime_15 bubble_02'],
  ['85-short-music-jingles', 9000, 'jingles_PIZZA07 jingles_PIZZA16 jingles_STEEL03 jingles_STEEL04 jingles_STEEL09 jingles_STEEL10 jingles_STEEL11 jingles_STEEL16'],
];
const SR = 44100;
const jobs = PACKS.flatMap(([pack, cut, names]) => names.split(' ').map((name) => ({ pack, cut, name })));
for (const { pack, cut, name } of jobs) {
  const dir = join(src, pack);
  const found = readdirSync(dir).find((f) => f.replace(/(\.(ogg|wav|mp3|flac))+$/, '') === name);
  if (!found) { console.error('Son introuvable :', pack, name); process.exitCode = 1; continue; }
  const file = join(dir, found);
  const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-af', `lowpass=f=${cut},lowpass=f=${cut}`, '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }).stdout;
  const x = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const w = Math.round(SR * 0.05);
  let sum = 0, best = 0, peak = 0;
  for (let i = 0; i < x.length + w; i++) {
    if (i < x.length) { sum += x[i] * x[i]; peak = Math.max(peak, Math.abs(x[i])); }
    if (i >= w) sum -= x[i - w] * x[i - w];
    best = Math.max(best, sum);
  }
  const gain = Math.min(0.1 / Math.sqrt(best / w), 0.9 / peak);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-ac', '1', '-ar', String(SR), '-af', `lowpass=f=${cut},lowpass=f=${cut},volume=${gain.toFixed(4)}`, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '64k', join(out, name + '.mp3')]);
}
