/* Service worker di Legacy Coach.
   Strategia: prima la rete (cosi' chi e' online vede sempre l'ultima versione), la copia salvata solo se manca la rete.
   CACHE_NAME e version.json vanno cambiati INSIEME a ogni modifica: lo fa tools/versione.py. */
const CACHE_NAME = 'legacy-coach-v49';
const BASE = [
  './', 'index.html', 'manifest.webmanifest', 'icone/logo.svg', 'icone/logo-statico.svg', 'icone/logo-base.svg', 'icone/favicon-64.png',
  'fonts/cinzel.woff2', 'fonts/inter.woff2',
  'data/carte.json', 'data/mazzi/death-and-taxes.txt'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(chiavi => Promise.all(chiavi.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;            // le immagini e i dati di Scryfall non passano di qui
  e.respondWith((async () => {
    try {
      const r = await fetch(new Request(req, { cache: 'no-cache' }));
      if (r && r.ok) { const copia = r.clone(); caches.open(CACHE_NAME).then(c => c.put(req, copia)); }
      return r;
    } catch (err) {
      const salvata = await caches.match(req, { ignoreSearch: req.mode === 'navigate' }) || (req.mode === 'navigate' ? await caches.match('index.html') : null);
      if (salvata) return salvata;
      throw err;
    }
  })());
});
