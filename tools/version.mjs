// Écrit docs/version.json : la liste des fichiers du jeu avec leur empreinte.
// L'application PC (dossier pc/) la lit à chaque lancement et ne télécharge que
// ce qui a changé. Lancé par « npm run publish ». --verifier : contrôle seulement.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const docs = join(dirname(fileURLToPath(import.meta.url)), '../docs');
const out = join(docs, 'version.json');
const files = {};
for (const e of readdirSync(docs, { recursive: true, withFileTypes: true })) {
  if (!e.isFile() || e.name === 'version.json' || e.name.endsWith('.txt') || e.name.startsWith('.')) continue;
  const path = join(e.parentPath, e.name), data = readFileSync(path);
  files[relative(docs, path).replace(/\\/g, '/')] = { sha256: createHash('sha256').update(data).digest('hex'), taille: data.length };
}
const sorted = Object.fromEntries(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)));
const old = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : null;
const same = old && JSON.stringify(old.fichiers) === JSON.stringify(sorted);
if (process.argv.includes('--verifier')) {
  if (!same) { console.error('docs/version.json ne correspond pas aux fichiers de docs/ : lancer « npm run publish ».'); process.exit(1); }
  console.log('docs/version.json à jour');
} else if (!same) {
  writeFileSync(out, JSON.stringify({ date: new Date().toISOString(), fichiers: sorted }, null, 1) + '\n');
  console.log('docs/version.json', Object.keys(sorted).length + ' fichiers');
}
