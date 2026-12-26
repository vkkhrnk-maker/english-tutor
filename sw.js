// Офлайн-кэш оболочки приложения. Сами книги лежат в IndexedDB и через этот файл не проходят.
const VERSION = '5dabf2c76a';
const CACHE = `entutor-${VERSION}`;
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'en-frequency.txt', 'vendor/ts-fsrs.mjs', 'vendor/words.mjs', 'vendor/cards.mjs', 'vendor/chapter.mjs'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('entutor-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// cross-origin isolation: GitHub Pages can't send these headers, so the worker adds them;
// it unlocks SharedArrayBuffer, which lets speech recognition use every CPU core
function isolate(res) {
  const h = new Headers(res.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'require-corp');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // страница: сначала сеть, чтобы обновления приходили сразу; без сети — из кэша
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'no-cache' })   // мимо HTTP-кэша: GitHub Pages разрешает держать страницу 10 минут
        .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put('index.html', copy)); return isolate(res); })
        .catch(() => caches.match('index.html').then(r => r && isolate(r)))
    );
    return;
  }

  // свои файлы и шрифты Google: из кэша, в фоне обновляем
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !isFont) return;   // archive.org audio goes straight to IndexedDB
  if (url.origin === location.origin || isFont) {
    e.respondWith(
      caches.match(req).then(hit => {
        const net = fetch(req, isFont ? {} : { cache: 'no-cache' }).then(res => {
          if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
          return res;
        }).catch(() => hit);
        return hit || net;
      })
    );
  }
});
