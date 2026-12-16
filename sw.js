// Service Worker: فایل‌های برنامه را نگه می‌دارد تا بدون اینترنت هم باز شود.
// با هر تغییر در فایل‌های برنامه، VERSION را یک واحد بالا ببرید.

const VERSION = 'v7';
const CACHE = `fishdan-${VERSION}`;

const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './fonts/Vazirmatn.woff2',
  './icons/icon.svg',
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
  './js/views/library.js',
  './js/views/book.js',
  './js/views/editor.js',
  './js/views/search.js',
  './js/views/topics.js',
  './js/views/settings.js',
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

// فایل‌های موتور تشخیص متن بزرگ‌اند: فقط بار اول که لازم شوند دانلود و نگه داشته می‌شوند
// (در کش جدا، تا با به‌روزرسانی برنامه دوباره دانلود نشوند)
const VENDOR_CACHE = 'fishdan-vendor-1';

// اول از حافظه‌ی محلی؛ فقط اگر نبود از اینترنت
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
