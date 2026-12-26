/* Al-Mutamayiz Al-Aseel — release 55.10.0 Android auto-updates and startup reliability.
 * Network-first for navigation and static assets; never cache Auth/REST data.
 */
const CACHE_NAME = 'alaseel-app-shell-v55-17-swipe-navigation';
const APP_BASE = new URL('./', self.location.href);
const APP_INDEX = new URL('index.html', APP_BASE).href;
const APP_ROOT = APP_BASE.href;
const LOCAL_FILES = [
  new URL('APP_BACK_NAVIGATION_V1.js?v=55.13-back', APP_BASE).href,
  new URL('APP_CANCELLED_ORDER_EDIT_V1.js?v=55-imagefix-1', APP_BASE).href,
  new URL('APP_CLOSEOUT_V5490_RUNTIME.js?v=55.7-final', APP_BASE).href,
  new URL('APP_PHASE2_CONTROL_CENTER.js?v=55.7-final', APP_BASE).href,
  new URL('APP_MENU_IMAGE_LIVE_SYNC_V1.js', APP_BASE).href,
  new URL('APP_OPERATION_FEEDBACK_V1.js', APP_BASE).href,
  new URL('APP_ORDER_POLISH_54.js?v=55.13-loop-safe-dialog', APP_BASE).href,
  new URL('APP_SWIPE_NAVIGATION_V1.js?v=55.17-swipe', APP_BASE).href,
  new URL('APP_ORDER_REALTIME_SYNC_V1.js?v=55.7-final', APP_BASE).href,
  new URL('APP_ORDER_WORKFLOW_V1.js?v=55.7-final', APP_BASE).href,
  new URL('APP_OWNER_ADMIN_V56.js?v=55.7-final', APP_BASE).href,
  new URL('APP_PHASE6_ADMIN_POLISH_V1.js?v=55-imagefix-1', APP_BASE).href,
  new URL('APP_OWNER_WORKSPACE_P7_V1.js?v=55-imagefix-1', APP_BASE).href,
  new URL('APP_PHASE8_ADMIN_AUDIT_FIXES_V1.js?v=55-imagefix-1', APP_BASE).href,
  new URL('APP_PHASE9_ADMIN_CONSOLIDATION_V1.js?v=55-imagefix-1', APP_BASE).href,
  new URL('APP_PHASE10_CLOUD_BOOKINGS_V1.js?v=55-imagefix-1', APP_BASE).href,
  new URL('APP_FINAL_UX_V56.js?v=55.7-final', APP_BASE).href,
  new URL('APP_RELEASE_55_4_FEEDBACK.js?v=55.7-final', APP_BASE).href,
  new URL('APP_RELEASE_55_5_STABILITY_SETTINGS.js?v=55.7-final', APP_BASE).href,
  new URL('APP_RELEASE_55_6_COMPAT_RUNTIME.js?v=55.7-final', APP_BASE).href,
  new URL('APP_RELEASE_55_7_OWNER_GUIDE_ORDER_FLOW.js?v=55.10-final', APP_BASE).href,
  new URL('APP_RELEASE_55_8_OWNER_SAFE_BULK.js?v=55.10-final', APP_BASE).href,
  new URL('APP_RELEASE_55_9_LOYALTY_NOTIFICATIONS.js?v=55.10-final', APP_BASE).href,
  new URL('APP_NATIVE_SCREEN_SECURITY.js?v=55.10-final', APP_BASE).href,
  new URL('APP_ANDROID_UPDATER.js?v=55.10-final', APP_BASE).href,
  new URL('APP_ANDROID_LAYOUT_RUNTIME.js?v=55.13.0', APP_BASE).href,
  new URL('APP_STARTUP_GATE_V55_11.js?v=55.13.0', APP_BASE).href,
  new URL('APP_PHASE1_OWNER_HOME_PATCH.js?v=55.7-final', APP_BASE).href,
  new URL('APP_PHASE2_BOT_RUNTIME.js?v=55.7-final', APP_BASE).href,
  new URL('APP_PHASE3_MENU_IMAGES.js', APP_BASE).href,
  new URL('APP_PUSH_ONBOARDING_V1.js', APP_BASE).href,
  new URL('V53_WORKER_AUTH_RUNTIME.js', APP_BASE).href,
  new URL('V54_CUSTOMER_PHONE_AUTH_RUNTIME.js', APP_BASE).href,
  new URL('V55_COUNTRY_CODES_RUNTIME.js?v=55.7-final', APP_BASE).href,
  new URL('app-shell-sw.js?v=55.10-final', APP_BASE).href,
  new URL('assets/embedded/09027aed180d67e0.jpg', APP_BASE).href,
  new URL('assets/embedded/275b476a0c3f1732.jpg', APP_BASE).href,
  new URL('assets/embedded/48225d8f66a836a4.jpg', APP_BASE).href,
  new URL('assets/embedded/523ffb1ff920aefa.jpg', APP_BASE).href,
  new URL('assets/embedded/57704030fc63e38e.jpg', APP_BASE).href,
  new URL('assets/embedded/7514c60806afdc53.png', APP_BASE).href,
  new URL('assets/embedded/97740b1f7f48514e.jpg', APP_BASE).href,
  new URL('assets/embedded/9ca59a70d2f4b28e.jpg', APP_BASE).href,
  new URL('assets/embedded/af2148418e28551e.jpg', APP_BASE).href,
  new URL('assets/embedded/bfcdef6aceb382e3.jpg', APP_BASE).href,
  new URL('assets/embedded/f9918d8a6ed7c54f.jpg', APP_BASE).href,
  new URL('assets/menu-v53/falafel-plate-green.jpg', APP_BASE).href,
  new URL('assets/menu-v53/falafel-plate-pita.jpg', APP_BASE).href,
  new URL('assets/menu-v53/falafel-sandwich-board.jpg', APP_BASE).href,
  new URL('assets/menu-v53/falafel-sandwich-classic.jpg', APP_BASE).href,
  new URL('assets/menu-v53/falafel-sandwich-egg.jpg', APP_BASE).href,
  new URL('assets/menu-v53/falafel-sandwich-handheld.jpg', APP_BASE).href,
  new URL('assets/menu-v53/potato-chips.jpg', APP_BASE).href,
  new URL('assets/menu-v53/potato-fries.jpg', APP_BASE).href,
  new URL('assets/menu-v53/potato-sandwich.jpg', APP_BASE).href,
  new URL('assets/menu-v53/sauces-set.jpg', APP_BASE).href,
  new URL('assets/menu-v53/tea-glass.jpg', APP_BASE).href,
  new URL('assets/menu-v54-9/fruit-juice.webp', APP_BASE).href,
  new URL('assets/menu-v54-9/lemonade.webp', APP_BASE).href,
  new URL('assets/menu-v54-9/salad.webp', APP_BASE).href,
  new URL('assets/menu-v54-9/samosa.webp', APP_BASE).href,
  new URL('assets/originals/addons-sauces.webp', APP_BASE).href,
  new URL('assets/originals/assistant-robot-gold.png', APP_BASE).href,
  new URL('assets/originals/brand-flame-original.png', APP_BASE).href,
  new URL('assets/originals/plate-chips-falafel.webp', APP_BASE).href,
  new URL('assets/originals/restaurant-cart-customer.webp', APP_BASE).href,
  new URL('assets/originals/restaurant-cart-original.jpg', APP_BASE).href,
  new URL('assets/originals/splash-chef-visual.webp', APP_BASE).href,
  new URL('assets/ramadan/ramadan-menu-emerald-gold.webp', APP_BASE).href,
  new URL('firebase-config.js', APP_BASE).href,
  new URL('firebase-messaging-sw.js', APP_BASE).href,
  new URL('docs/OWNER-OPERATIONS-HANDBOOK-AR.md', APP_BASE).href,
  new URL('apple-touch-icon.png', APP_BASE).href,
  new URL('icon-192.png', APP_BASE).href,
  new URL('icon-512.png', APP_BASE).href,
  new URL('5e8a75377e913c03.png', APP_BASE).href,
  new URL('index.html', APP_BASE).href,
  new URL('manifest.webmanifest?v=55.10-final', APP_BASE).href,
  'https://cdn.tailwindcss.com',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
  'https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.105.0/dist/umd/supabase.min.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js'
];
const CORE_FILES = [APP_ROOT, APP_INDEX, ...LOCAL_FILES];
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
        const fresh = await fetch(request, { cache: 'no-store' });
        if (fresh && fresh.ok) {
          try { await cache.put(APP_INDEX, fresh.clone()); await cache.put(APP_ROOT, fresh.clone()); } catch (_) {}
          return fresh;
        }
      } catch (_) {}
      const cached = await cache.match(APP_ROOT) || await cache.match(APP_INDEX);
      if (cached) return cached;
      return new Response('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>المتميز الأصيل</title><body style="font-family:sans-serif;background:#090e17;color:#fff;padding:24px;text-align:center"><h2>المتميز الأصيل للفلافل</h2><p>لم تُحفظ نسخة التطبيق على هذا الجهاز بعد. افتح التطبيق مرة واحدة مع الإنترنت لتجهيز التشغيل دون اتصال.</p><button onclick="location.reload()">إعادة المحاولة</button></body></html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' }, status: 200 });
    })());
    return;
  }
  const cacheable = url.origin === self.location.origin
    ? /\.(?:js|css|png|jpg|jpeg|webp|svg|woff2?|ttf|webmanifest)(?:$|\?)/i.test(url.pathname + url.search)
    : ['script', 'style', 'font'].includes(request.destination);
  if (!cacheable) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    try {
      const fresh = await fetch(request, { cache: 'no-store' });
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
