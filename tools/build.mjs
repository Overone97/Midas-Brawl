// Construit dist/index.html : un seul fichier autonome (JS + CSS + police).
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dev = process.argv.includes('--dev');
const res = await build({
  entryPoints: [join(root, 'src/main.js')],
  bundle: true, minify: !dev, format: 'iife', target: ['es2020'], write: false, legalComments: 'none',
});
const js = res.outputFiles[0].text;
const font = readFileSync(join(root, 'node_modules/@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff2')).toString('base64');
let css = readFileSync(join(root, 'src/ui/style.css'), 'utf8').replace('FONT_LILITA', 'data:font/woff2;base64,' + font);
const html = readFileSync(join(root, 'src/index.html'), 'utf8')
  .replace('/*CSS*/', () => css)
  .replace('/*JS*/', () => js.replace(/<\/script/gi, '<\\/script'));
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/index.html'), html);
console.log('dist/index.html', (html.length / 1024).toFixed(0) + ' Ko');
