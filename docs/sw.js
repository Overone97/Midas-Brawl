// Service worker de Midas Brawl. La page est toujours demandée au réseau
// d'abord (mises à jour immédiates). Les modèles 3D sont gardés sur l'appareil
// et retéléchargés seulement quand leur contenu change (empreinte ci-dessous).
const CACHE = 'midas-brawl';
const FILES = {"models/bambou.bin": "065e19b47a", "models/bandelette.bin": "c03446c989", "models/clinquant.bin": "b7d73076f3", "models/gorgo.bin": "2df6cf3bfc", "models/jlcrabs.bin": "b0fe578f69", "models/krokus.bin": "28d865cbc4", "models/moutardo.bin": "622fcb7a86", "models/nanou.bin": "1b2774f9b4", "models/nixie.bin": "27acf834d9", "models/ombrax.bin": "2c4aa826ac", "models/orso.bin": "a4b4867f60", "models/pepita.bin": "047097355b", "models/rouage.bin": "8c60c34c73", "models/selena.bin": "da752ff89d", "models/seraphin.bin": "e100e159ff", "masks/bambou.png": "c9447667e6", "masks/bandelette.png": "dea9ef584d", "masks/clinquant.png": "c2204a6bae", "masks/gorgo.png": "717bddd00a", "masks/jlcrabs.png": "0e327cadca", "masks/krokus.png": "39a778cf79", "masks/moutardo.png": "70b9959886", "masks/nanou.png": "cbd20b5b88", "masks/nixie.png": "bbe66519d0", "masks/ombrax.png": "6e589bcabc", "masks/orso.png": "689fdc149c", "masks/pepita.png": "6e5e0aaa9b", "masks/rouage.png": "c83af03c6c", "masks/selena.png": "97f654e695", "masks/seraphin.png": "db75e10826"};
const PAGE = new URL('./', self.registration.scope).href;
const keyOf = (path) => PAGE + path + '?v=' + FILES[path];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request(PAGE, { cache: 'reload' }))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  const keep = new Set([PAGE, ...Object.keys(FILES).map(keyOf)]);
  e.waitUntil(caches.open(CACHE).then((c) => c.keys().then((ks) => Promise.all(ks.filter((k) => !keep.has(k.url)).map((k) => c.delete(k))))).then(() => self.clients.claim()));
});

async function page(req) {
  const c = await caches.open(CACHE);
  const net = fetch(req).then((r) => { if (r.ok) c.put(PAGE, r.clone()); return r; });
  const slow = new Promise((ok) => setTimeout(ok, 5000)).then(() => c.match(PAGE));
  try { return (await Promise.race([net, slow])) || (await net); } catch (err) { const hit = await c.match(PAGE); if (hit) return hit; throw err; }
}
async function file(path) {
  const c = await caches.open(CACHE), key = keyOf(path);
  const hit = await c.match(key);
  if (hit) return hit;
  const r = await fetch(key);
  if (r.ok) c.put(key, r.clone());
  return r;
}
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (!u.href.startsWith(PAGE)) return;
  const path = u.origin + u.pathname === PAGE ? '' : (u.origin + u.pathname).slice(PAGE.length);
  if (e.request.mode === 'navigate' && (path === '' || path === 'index.html')) e.respondWith(page(e.request));
  else if (FILES[path]) e.respondWith(file(path));
  // Le reste (musiques, configuration en ligne) passe normalement par le réseau.
});
