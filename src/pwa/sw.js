// Service worker de Midas Brawl. La page est toujours demandée au réseau
// d'abord (mises à jour immédiates). Les modèles 3D sont gardés sur l'appareil
// et retéléchargés seulement quand leur contenu change (empreinte ci-dessous).
const CACHE = 'midas-brawl';
const FILES = {/*FILES*/};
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
