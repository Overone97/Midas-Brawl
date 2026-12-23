// Mise à jour du contenu : nouveautés, coupures, fichiers abîmés, hors ligne.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createHash } = require('node:crypto');
const { Contenu } = require('../contenu.js');

const version = (date, fichiers) => ({ date, fichiers: Object.fromEntries(Object.entries(fichiers).map(([n, t]) => [n, { sha256: createHash('sha256').update(t).digest('hex'), taille: Buffer.byteLength(t) }])) });
function monde(t) {
  const racine = fs.mkdtempSync(path.join(os.tmpdir(), 'midas-')), livre = path.join(racine, 'livre'), dossier = path.join(racine, 'maj');
  t.after(() => fs.rmSync(racine, { recursive: true, force: true }));
  const v1 = { 'index.html': 'jeu v1', 'music/a.mp3': '0123456789' };
  for (const [n, c] of Object.entries(v1)) { fs.mkdirSync(path.dirname(path.join(livre, n)), { recursive: true }); fs.writeFileSync(path.join(livre, n), c); }
  fs.writeFileSync(path.join(livre, 'version.json'), JSON.stringify(version('2026-01-01T00:00:00Z', v1)));
  const site = { v: null, fichiers: {}, demandes: [] };
  const fetch = async (url) => {
    const n = new URL(url).pathname.slice(1); site.demandes.push(n);
    if (n === 'version.json') { if (!site.v) throw new Error('hors ligne'); return new Response(JSON.stringify(site.v)); }
    return n in site.fichiers ? new Response(site.fichiers[n]) : new Response('', { status: 404 });
  };
  const publier = (date, f) => { site.v = version(date, f); site.fichiers = { ...f }; site.demandes = []; };
  return { site, publier, dossier, neuf: () => new Contenu({ livre, dossier, site: 'https://site.test/', fetch }) };
}
const lire = async (c, n, h) => { const r = await c.servir(new Request('midas://jeu/' + n, { headers: h })); return [r.status, await r.text()]; };

test('hors ligne : la copie livrée fonctionne', async (t) => {
  const c = monde(t).neuf();
  await assert.rejects(c.mettreAJour());
  assert.deepEqual(await lire(c, ''), [200, 'jeu v1']);
  assert.equal((await lire(c, '../version.json'))[0], 404);
  assert.equal((await lire(c, 'constructor'))[0], 404);
});
test('seuls les fichiers changés sont téléchargés, et gardés au lancement suivant', async (t) => {
  const m = monde(t), c = m.neuf();
  m.publier('2026-02-01T00:00:00Z', { 'index.html': 'jeu v2', 'music/a.mp3': '0123456789' });
  assert.equal(await c.mettreAJour(), true);
  assert.deepEqual(m.site.demandes, ['version.json', 'index.html']);
  assert.deepEqual(await lire(m.neuf(), ''), [200, 'jeu v2']);
  assert.equal(await m.neuf().mettreAJour(), false);
  m.publier('2026-03-01T00:00:00Z', { 'index.html': 'jeu v3', 'music/a.mp3': '0123456789' });
  assert.equal(await c.mettreAJour(), true);
  assert.equal(fs.readdirSync(m.dossier).length, 2);
});
test('fichier abîmé ou absent : on garde l\'ancienne version', async (t) => {
  const m = monde(t), c = m.neuf();
  m.publier('2026-02-01T00:00:00Z', { 'index.html': 'jeu v2', 'neuf.bin': 'abc' });
  m.site.fichiers['neuf.bin'] = 'abX';
  await assert.rejects(c.mettreAJour(), /empreinte/);
  delete m.site.fichiers['neuf.bin'];
  await assert.rejects(c.mettreAJour(), /404/);
  assert.deepEqual(await lire(c, ''), [200, 'jeu v1']);
  assert.deepEqual(await lire(m.neuf(), ''), [200, 'jeu v1']);
});
test('une version du site plus ancienne que l\'installeur est ignorée', async (t) => {
  const m = monde(t);
  m.publier('2025-01-01T00:00:00Z', { 'index.html': 'vieux' });
  assert.equal(await m.neuf().mettreAJour(), false);
});
test('lecture partielle du son', async (t) => {
  const c = monde(t).neuf();
  assert.deepEqual(await lire(c, 'music/a.mp3', { range: 'bytes=2-4' }), [206, '234']);
  assert.deepEqual(await lire(c, 'music/a.mp3', { range: 'bytes=7-' }), [206, '789']);
  assert.deepEqual(await lire(c, 'music/a.mp3', { range: 'bytes=-2' }), [206, '89']);
  assert.equal((await lire(c, 'music/a.mp3', { range: 'bytes=50-' }))[0], 416);
});
