// Construit dist/index.html : un seul fichier autonome (JS + CSS + police).
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dev = process.argv.includes('--dev');
// Three.js tire des identifiants au hasard (generateUUID) : on lui donne le
// hasard natif, pour que le hasard reproductible du jeu en ligne ne serve
// qu'aux règles du jeu.
const nativeRandomForThree = {
  name: 'three-native-random',
  setup(b) {
    b.onLoad({ filter: /three[\\/]build[\\/]three\.core\.js$/ }, (args) => ({
      contents: 'const __nr = Math.random;\n' + readFileSync(args.path, 'utf8').replace(/Math\.random\(\)/g, '__nr()'),
      loader: 'js',
    }));
  },
};
// Bruitages : tous les MP3 de assets/sfx/ sont intégrés au fichier du jeu, donc
// ils marchent partout (site, installeur, hors ligne) sans copie à prévoir.
const sfxFiles = {
  name: 'sfx-files',
  setup(b) {
    b.onResolve({ filter: /^virtual:sfx$/ }, () => ({ path: 'sfx', namespace: 'sfx' }));
    b.onLoad({ filter: /.*/, namespace: 'sfx' }, () => {
      const dir = join(root, 'assets/sfx');
      const names = readdirSync(dir).filter((f) => f.endsWith('.mp3'));
      return {
        contents: names.map((f, i) => `import f${i} from ${JSON.stringify('./' + f)};`).join('\n') + `\nexport default {${names.map((f, i) => `${JSON.stringify(f.slice(0, -4))}: f${i}`).join(',')}};`,
        resolveDir: dir,
      };
    });
  },
};
const res = await build({
  entryPoints: [join(root, 'src/main.js')],
  plugins: [nativeRandomForThree, sfxFiles],
  loader: { '.mp3': 'binary' },
  bundle: true, minify: !dev, format: 'iife', target: ['es2020'], write: false, legalComments: 'none',
});
const js = res.outputFiles[0].text;
const font = readFileSync(join(root, 'node_modules/@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff2')).toString('base64');
let css = (readFileSync(join(root, 'src/ui/style.css'), 'utf8') + readFileSync(join(root, 'src/ui/touch.css'), 'utf8')).replace('FONT_LILITA', 'data:font/woff2;base64,' + font);
const html = readFileSync(join(root, 'src/index.html'), 'utf8')
  .replace('/*CSS*/', () => css)
  .replace('/*JS*/', () => js.replace(/<\/script/gi, '<\\/script'));
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/index.html'), html);
// Modèles 3D des persos : fichiers à part, chargés au démarrage.
mkdirSync(join(root, 'dist/models'), { recursive: true });
for (const f of readdirSync(join(root, 'assets/models'))) copyFileSync(join(root, 'assets/models', f), join(root, 'dist/models', f));
// Zones de couleur des tenues : chargées seulement quand une tenue est portée.
mkdirSync(join(root, 'dist/masks'), { recursive: true });
for (const f of readdirSync(join(root, 'assets/masks'))) copyFileSync(join(root, 'assets/masks', f), join(root, 'dist/masks', f));
mkdirSync(join(root, 'dist/music'), { recursive: true });
for (const f of readdirSync(join(root, 'assets/music'))) copyFileSync(join(root, 'assets/music', f), join(root, 'dist/music', f));
// Installation sur l'écran d'accueil : icônes, fiche de l'appli et service
// worker, qui reçoit l'empreinte de chaque modèle et zone de couleur pour ne recharger que le neuf.
mkdirSync(join(root, 'dist/icons'), { recursive: true });
for (const f of readdirSync(join(root, 'assets/icons'))) copyFileSync(join(root, 'assets/icons', f), join(root, 'dist/icons', f));
copyFileSync(join(root, 'src/pwa/manifest.webmanifest'), join(root, 'dist/manifest.webmanifest'));
const files = [['models', '.bin'], ['masks', '.png']].flatMap(([dir, ext]) => readdirSync(join(root, 'assets', dir)).filter((f) => f.endsWith(ext)).map((f) => JSON.stringify(dir + '/' + f) + ': ' + JSON.stringify(createHash('sha1').update(readFileSync(join(root, 'assets', dir, f))).digest('hex').slice(0, 10))));
writeFileSync(join(root, 'dist/sw.js'), readFileSync(join(root, 'src/pwa/sw.js'), 'utf8').replace('/*FILES*/', () => files.join(', ')));
console.log('dist/index.html', (html.length / 1024).toFixed(0) + ' Ko');
