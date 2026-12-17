// Service worker: caches the app files so it opens without internet.
// Don't change VERSION by hand: it comes from package.json (scripts/sync-version.mjs).
// Every new version changes the cache name, so installed apps pick up the new version.

const VERSION = '1.4.0';
const CACHE = `fishdan-${VERSION}`;

const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './fonts/Vazirmatn.woff2',
  './icons/icon.svg',
  './icons/favicon.ico',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './js/app.js',
  './js/util.js',
  './js/store.js',
  './js/ui.js',
  './js/pwa.js',
  './js/theme.js',
  './js/export.js',
  './js/docx.js',
  './js/sharecard.js',
  './js/ocr.js',
  './js/keywords.js',
  './js/summarize.js',
  './js/cite.js',
  './js/review.js',
  './js/version.js',
  './js/diskfile.js',
  './js/views/library.js',
  './js/views/book.js',
  './js/views/editor.js',
  './js/views/search.js',
  './js/views/topics.js',
  './js/views/settings.js',
  './js/views/review.js',
  './js/views/projects.js',
  './js/views/stats.js',
  './js/views/graph.js',
  './js/views/help.js',
  './img/help/book.webp',
  './img/help/cite.webp',
  './img/help/editor.webp',
  './img/help/graph.webp',
  './img/help/library.webp',
  './img/help/project.webp',
  './img/help/review.webp',
  './img/help/search.webp',
  './img/help/settings.webp',
  './img/help/sharecard.webp',
  './img/help/similar.webp',
  './img/help/stats.webp',
  './img/help/summary.webp',
  './img/help/topics.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('fishdan-') && !k.startsWith('fishdan-vendor-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// The text recognition engine files are large: downloaded and cached only when first needed
// (in a separate cache, so app updates don't download them again)
const VENDOR_CACHE = 'fishdan-vendor-1';

// Cache first; network only if not cached
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (new URL(req.url).pathname.includes('/vendor/')) {
    event.respondWith(
      caches.open(VENDOR_CACHE).then(async (cache) => {
        const hit = await cache.match(req, { ignoreSearch: true });
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(
      (hit) =>
        hit ||
        fetch(req).catch(() => (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())),
    ),
  );
});
