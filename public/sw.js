const CACHE_NAME = 'midosis-v1';
const NOTIFICATION_TAG = 'midosis-dose';

// Cache de assets estáticos
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keyList) =>
      Promise.all(keyList.map((key) => {
        if (key !== CACHE_NAME) return caches.delete(key);
      }))
    )
  );
  self.clients.claim();
});

// Manejo de notificaciones programadas
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SCHEDULE_NOTIFICATION') {
    const { id, title, body, timestamp, icon } = event.data.payload;
    const delay = timestamp - Date.now();
    
    if (delay > 0) {
      setTimeout(() => {
        self.registration.showNotification(title, {
          body,
          icon: icon || '/icons/icon-192.png',
          badge: '/icons/icon-96.png',
          tag: `${NOTIFICATION_TAG}-${id}`,
          requireInteraction: false,
          vibrate: [200, 100, 200],
          data: { url: '/', doseId: id },
          actions: [
            { action: 'taken', title: '✅ Tomado' },
            { action: 'snooze', title: '⏰ En 10 min' },
          ],
        });
      }, delay);
    }
  }
  
  if (event.data && event.data.type === 'CANCEL_NOTIFICATION') {
    const { id } = event.data.payload;
    self.registration.getNotifications({ tag: `${NOTIFICATION_TAG}-${id}` })
      .then((notifications) => notifications.forEach((n) => n.close()));
  }
});

// Click en notificación
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { action, notification } = event;
  const doseId = notification.data?.doseId;
  const url = notification.data?.url || '/';

  if (action === 'snooze' && doseId) {
    // Reagendar en 10 minutos
    setTimeout(() => {
      self.registration.showNotification(notification.title, {
        ...notification,
        body: `⏰ Recordatorio: ${notification.body}`,
      });
    }, 10 * 60 * 1000);
  }

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes(url) && 'focus' in client) {
          client.postMessage({ type: 'DOSE_ACTION', action, doseId });
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});

// Fetch con estrategia Cache First para assets, Network First para API
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetched = fetch(event.request).then((response) => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      }).catch(() => cached);
      
      return cached || fetched;
    })
  );
});
