// Офлайн-кэш оболочки приложения. Сами книги лежат в IndexedDB и через этот файл не проходят.
const VERSION = '561395bf88';
const CACHE = `entutor-${VERSION}`;
const HOME = ['regular.ttf', 'italic.ttf', 'alice.jpg', 'owl.jpg', 'alice.mp3', 'dream.jpg', 'holmes.jpg', 'taxi.jpg',
  'iconbook.svg', 'iconbox.svg', 'iconchev.svg', 'iconfiles.svg', 'iconspeaker.svg'];
const SHELL = [...HOME.map(name => 'assets/home/' + name), 'library/library.json', './', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'en-frequency.txt', 'vendor/ts-fsrs.mjs', 'vendor/words.mjs', 'vendor/cards.mjs', 'vendor/chapter.mjs'];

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
  // сеть молчит дольше 4 секунд или сайт ответил ошибкой — тоже из кэша, иначе вместо приложения белый экран
  if (req.mode === 'navigate') {
    const kept = () => caches.match('index.html').then(r => r && isolate(r));
    const net = fetch(req, { cache: 'no-cache' })   // мимо HTTP-кэша: GitHub Pages разрешает держать страницу 10 минут
      .then(async res => {
        if (!res.ok) return (await kept()) || isolate(res);
        const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put('index.html', copy)).catch(() => {}));
        return isolate(res);
      });
    const slow = new Promise(r => setTimeout(r, 4000)).then(kept).then(r => r || net);
    e.respondWith(Promise.race([net.catch(kept), slow]).then(r => r || Response.error()));
    return;
  }

  // Safari requests the sample in byte ranges, including when the phone is offline.
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get('Range') || '');
  if (range && url.href === new URL('assets/home/alice.mp3', self.registration.scope).href) {
    e.respondWith(caches.match(url.href).then(async hit => {
      if (!hit) return fetch(req);
      const blob = await hit.blob(), start = Number(range[1]);
      const end = range[2] ? Math.min(Number(range[2]), blob.size - 1) : blob.size - 1;
      if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${blob.size}` } });
      return new Response(blob.slice(start, end + 1, 'audio/mpeg'), { status: 206, headers: {
        'Accept-Ranges': 'bytes', 'Content-Length': String(end - start + 1),
        'Content-Range': `bytes ${start}-${end}/${blob.size}`
      } });
    }));
    return;
  }
  // свои файлы и шрифты Google: из кэша, в фоне обновляем
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !isFont) return;   // archive.org audio goes straight to IndexedDB
  if (url.origin === location.origin || isFont) {
    e.respondWith(
      caches.match(req).then(hit => {
        const net = fetch(req, isFont ? {} : { cache: 'no-cache' }).then(res => {
          if (res.status === 200 || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
          return res;
        }).catch(() => hit);
        return hit || net;
      })
    );
  }
});
