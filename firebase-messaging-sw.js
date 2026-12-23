/* Firebase background notification worker for Al-Mutamayiz Al-Aseel. */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');
importScripts('/firebase-config.js');

if (self.ALASEEL_FIREBASE_PROJECT_MATCH === true && self.ALASEEL_FIREBASE_CONFIG?.projectId === self.ALASEEL_FIREBASE_EXPECTED_PROJECT_ID) {
  firebase.initializeApp(self.ALASEEL_FIREBASE_CONFIG);
  const messaging = firebase.messaging();
  messaging.onBackgroundMessage((payload) => {
    const data = payload?.data || {};
    const notification = payload?.notification || {};
    const title = data.title || notification.title || 'المتميز الأصيل للفلافل';
    const body = data.body || notification.body || 'لديك تحديث جديد من المتميز الأصيل.';
    const image = data.image_url || notification.image || undefined;
    const targetUrl = data.url || '/';
    return self.registration.showNotification(title, {
      body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      image,
      dir: 'rtl',
      lang: 'ar',
      tag: data.notification_id || data.kind || 'alaseel-notification',
      renotify: false,
      data: { url: targetUrl, notificationId: data.notification_id || '' }
    });
  });
  self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const target = new URL(event.notification?.data?.url || '/', self.location.origin).href;
    event.waitUntil((async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if ('focus' in client) {
          try { await client.navigate(target); } catch (_) {}
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })());
  });
} else {
  // The Firebase Web config is for a different project. Do not register tokens from it.
  console.warn('Al-Aseel FCM disabled: Firebase Web config project mismatch.');
}
