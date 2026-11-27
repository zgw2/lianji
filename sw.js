// Service Worker：离线可用的应用外壳缓存
const CACHE = 'lianji-v4';
const ASSETS = [
  './',
  './index.html',
  './css/app.css',
  './js/app.js',
  './js/util.js',
  './js/idb.js',
  './js/ui.js',
  './js/router.js',
  './js/repo.js',
  './js/logic.js',
  './js/schema.js',
  './js/actions.js',
  './js/picker.js',
  './js/lifecycle.js',
  './js/shareCard.js',
  './js/demo.js',
  './js/data/muscles.js',
  './data/exercises.json',
  './js/views/home.js',
  './js/views/exercises.js',
  './js/views/session.js',
  './js/views/history.js',
  './js/views/stats.js',
  './js/views/me.js',
  './js/views/plan.js',
  './js/views/day.js',
  './app.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// 网络优先：在线时永远拿最新代码，离线时回落到缓存
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
  );
});
