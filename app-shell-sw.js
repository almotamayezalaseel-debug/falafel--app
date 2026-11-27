/* V50 offline application shell for the deployed Vercel origin.
   Network-first keeps new releases current; a cached index.html is used if the network is unavailable. */
const CACHE_NAME = 'alaseel-app-shell-v50';
const CORE_FILES = [
  '/', '/index.html', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/firebase-config.js', '/firebase-messaging-sw.js',
  'https://cdn.tailwindcss.com',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
  'https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.105.0/dist/umd/supabase.min.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js'
];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(CORE_FILES.map(async path => {
      try {
        const response = await fetch(path, { cache: 'reload' });
        if (response && response.ok) await cache.put(path, response.clone());
      } catch (_) {}
    }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('alaseel-app-shell-') && name !== CACHE_NAME).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.mode === 'navigate' && url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const fresh = await fetch(request);
        if (fresh && fresh.ok) {
          try { await cache.put('/index.html', fresh.clone()); await cache.put('/', fresh.clone()); } catch (_) {}
          return fresh;
        }
      } catch (_) {}
      const cached = await cache.match('/') || await cache.match('/index.html');
      if (cached) return cached;
      return new Response('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>المتميز الأصيل</title><body style="font-family:sans-serif;background:#090e17;color:#fff;padding:24px;text-align:center"><h2>المتميز الأصيل للفلافل</h2><p>لم تُحفظ نسخة التطبيق على هذا الجهاز بعد. اتصل بالإنترنت وافتح التطبيق مرة واحدة ليتم تجهيز التشغيل دون اتصال.</p><button onclick="location.reload()">إعادة المحاولة</button></body></html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' }, status: 200 });
    })());
    return;
  }
  // Cache same-origin static assets and cross-origin libraries/styles after a successful online load.
  const cacheable = url.origin === self.location.origin
    ? /\.(?:js|css|png|jpg|jpeg|webp|svg|woff2?|ttf|webmanifest)(?:$|\?)/i.test(url.pathname + url.search)
    : ['script', 'style', 'font'].includes(request.destination);
  if (!cacheable) return; // Never cache Supabase/Auth/REST API responses.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    try {
      const fresh = await fetch(request);
      if (fresh && (fresh.ok || fresh.type === 'opaque')) {
        try { await cache.put(request, fresh.clone()); } catch (_) {}
      }
      return fresh;
    } catch (_) {
      if (cached) return cached;
      return new Response('', { status: 504, statusText: 'Offline asset unavailable' });
    }
  })());
});
