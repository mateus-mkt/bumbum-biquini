/* Service worker do app: network-first, cai pro cache offline. Só GET do mesmo domínio. */
const CACHE = 'eb-app-v10';
const SHELL = ['/app/', '/app/manifest.webmanifest', '/assets/css/base.css', '/assets/css/app.css', '/assets/img/logo-wordmark-claro.png',
  '/assets/js/app.js', '/assets/js/app-main.js', '/assets/js/login.js', '/assets/js/catalogo.js', '/assets/js/progresso.js', '/assets/js/ficha.js', '/assets/js/ritual-data.js', '/assets/js/ritual-player.js', '/assets/js/ritual-audio-map.js', '/assets/js/jornada.js',
  '/assets/js/bonus-content.js', '/assets/js/produtos/acelerador.js', '/assets/js/produtos/lista.js', '/assets/js/produtos/barriga.js', '/assets/js/produtos/chas.js'];

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (/^\/assets\/(video|audio)\//.test(u.pathname)) return;   // mídia vai direto pra rede (Range/206 não cabe no cache e o Safari engasga)
  e.respondWith(
    fetch(e.request)
      .then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request).then(m => m || caches.match('/app/')))
  );
});
