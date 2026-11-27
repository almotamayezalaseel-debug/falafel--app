/* Firebase Cloud Messaging service worker for Al-Mutamayiz Al-Aseel.
 * Must be hosted at the site root over HTTPS.
 */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');
importScripts('/firebase-config.js');

const firebaseApp = firebase.initializeApp(self.ALASEEL_FIREBASE_CONFIG, self.ALASEEL_FIREBASE_APP_NAME);
const messaging = firebase.messaging(firebaseApp);

messaging.onBackgroundMessage(function (payload) {
  const data = payload && payload.data ? payload.data : {};
  const n = payload && payload.notification ? payload.notification : {};
  const title = String(data.title || n.title || 'المتميز الأصيل للفلافل');
  const body = String(data.body || n.body || 'لديك تحديث جديد من المتميز الأصيل.');
  const image = String(data.image_url || n.image || '');
  const target = String(data.url || '/?open=offers');
  const options = {
    body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    dir: 'rtl',
    lang: 'ar',
    tag: String(data.notification_id || data.kind || 'alaseel-notification'),
    renotify: true,
    data: { url: target }
  };
  if (image && /^https:\/\//i.test(image)) options.image = image;
  return self.registration.showNotification(title, options);
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const raw = event.notification && event.notification.data && event.notification.data.url;
  const target = new URL(raw || '/?open=offers', self.location.origin).href;
  event.waitUntil((async function () {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of wins) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        await client.focus();
        if ('navigate' in client) await client.navigate(target);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
