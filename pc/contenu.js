// Fichiers du jeu dans l'application PC.
// Une copie complète est livrée avec l'installeur (jouable sans Internet). Au
// lancement, version.json du site est comparé à la copie : seuls les fichiers
// changés sont téléchargés, vérifiés par empreinte, puis rangés par empreinte.
// La nouvelle version n'est adoptée que si tout est arrivé intact.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json', css: 'text/css; charset=utf-8', bin: 'application/octet-stream', mp3: 'audio/mpeg', mp4: 'video/mp4', webm: 'video/webm', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2' };

function lireVersion(texte) {
  const v = JSON.parse(texte);
  if (!v || Number.isNaN(Date.parse(v.date)) || !v.fichiers || !v.fichiers['index.html']) throw new Error('version.json illisible');
  for (const f of Object.values(v.fichiers)) {
    if (!/^[0-9a-f]{64}$/.test(f.sha256) || !Number.isInteger(f.taille)) throw new Error('version.json illisible');
  }
  return v;
}

class Contenu {
  constructor({ livre, dossier, site, fetch }) {
    Object.assign(this, { livre, dossier, site, fetch });
    this.base = lireVersion(fs.readFileSync(path.join(livre, 'version.json'), 'utf8'));
    this.parEmpreinte = new Map(Object.entries(this.base.fichiers).map(([nom, f]) => [f.sha256, path.join(livre, nom)]));
    this.actuel = this.base;
    try {
      const v = lireVersion(fs.readFileSync(path.join(dossier, 'version.json'), 'utf8'));
      if (Date.parse(v.date) > Date.parse(this.base.date) && Object.values(v.fichiers).every((f) => this.present(f))) this.actuel = v;
    } catch { /* aucune mise à jour téléchargée */ }
  }

  chemin(f) { return this.parEmpreinte.get(f.sha256) || path.join(this.dossier, f.sha256); }
  present(f) { try { return fs.statSync(this.chemin(f)).size === f.taille; } catch { return false; } }

  // Renvoie true si une nouvelle version a été installée. Sans Internet : false.
  async mettreAJour(progres = () => {}) {
    const rep = await this.fetch(this.site + 'version.json?t=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (!rep.ok) throw new Error('site ' + rep.status);
    const v = lireVersion(await rep.text());
    if (Date.parse(v.date) <= Date.parse(this.actuel.date)) return false;
    const manquants = Object.entries(v.fichiers).filter(([, f]) => !this.present(f));
    const total = manquants.reduce((s, [, f]) => s + f.taille, 0) || 1;
    let recu = 0;
    fs.mkdirSync(this.dossier, { recursive: true });
    for (const [nom, f] of manquants) await this.telecharger(nom, f, (n) => progres(Math.min(1, (recu += n) / total)));
    const tmp = path.join(this.dossier, 'version.tmp');
    fs.writeFileSync(tmp, JSON.stringify(v));
    fs.renameSync(tmp, path.join(this.dossier, 'version.json'));
    this.actuel = v;
    this.menage();
    return true;
  }

  async telecharger(nom, f, avance) {
    // Abandon si plus rien n'arrive pendant 15 s : on joue avec la version en place.
    const stop = new AbortController();
    let minuterie;
    const veille = () => { clearTimeout(minuterie); minuterie = setTimeout(() => stop.abort(new Error('réseau trop lent')), 15000); };
    veille();
    try {
      const url = this.site + nom.split('/').map(encodeURIComponent).join('/') + '?v=' + f.sha256.slice(0, 12);
      const rep = await this.fetch(url, { cache: 'no-store', signal: stop.signal });
      if (!rep.ok) throw new Error(nom + ' : ' + rep.status);
      const morceaux = [];
      let taille = 0;
      for await (const m of rep.body) {
        veille();
        taille += m.length;
        if (taille > f.taille) throw new Error(nom + ' : taille inattendue');
        morceaux.push(m);
        avance(m.length);
      }
      const data = Buffer.concat(morceaux);
      if (createHash('sha256').update(data).digest('hex') !== f.sha256) throw new Error(nom + ' : empreinte différente');
      const dest = path.join(this.dossier, f.sha256);
      fs.writeFileSync(dest + '.tmp', data);
      fs.renameSync(dest + '.tmp', dest);
    } finally { clearTimeout(minuterie); }
  }

  menage() {
    const garde = new Set(['version.json', ...Object.values(this.actuel.fichiers).map((f) => f.sha256)]);
    for (const nom of fs.readdirSync(this.dossier)) if (!garde.has(nom)) fs.rmSync(path.join(this.dossier, nom), { force: true });
  }

  // Réponse à midas://jeu/<fichier>, avec lecture partielle pour le son et la vidéo.
  async servir(req) {
    let nom;
    try { nom = decodeURIComponent(new URL(req.url).pathname).slice(1) || 'index.html'; } catch { nom = ''; }
    const f = Object.hasOwn(this.actuel.fichiers, nom) && this.actuel.fichiers[nom];
    if (!f) return new Response('Introuvable', { status: 404 });
    const data = await fs.promises.readFile(this.chemin(f));
    const headers = { 'content-type': TYPES[nom.split('.').pop()] || 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': 'no-cache' };
    const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
    if (r && (r[1] || r[2])) {
      const debut = r[1] ? Number(r[1]) : Math.max(0, data.length - Number(r[2]));
      const fin = r[1] && r[2] ? Math.min(Number(r[2]), data.length - 1) : data.length - 1;
      if (debut > fin) return new Response(null, { status: 416, headers: { 'content-range': 'bytes */' + data.length } });
      return new Response(data.subarray(debut, fin + 1), { status: 206, headers: { ...headers, 'content-range': `bytes ${debut}-${fin}/${data.length}`, 'content-length': String(fin - debut + 1) } });
    }
    return new Response(data, { headers: { ...headers, 'content-length': String(data.length) } });
  }
}

module.exports = { Contenu };
