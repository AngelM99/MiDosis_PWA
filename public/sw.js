/**
 * MiDosis Service Worker
 * 
 * IMPORTANTE: Las notificaciones las programa el hilo principal (main thread)
 * usando registration.showNotification() con setInterval cada 60s.
 * El SW solo maneja los CLICS en las notificaciones (acciones: snooze, tomado).
 * 
 * Este diseño es más confiable que setTimeout en el SW, que puede ser
 * terminado por el navegador en cualquier momento.
 */

const CACHE_NAME = 'midosis-v3';
const NOTIF_TAG_PREFIX = 'midosis-dose';

// ──────────────────────────────────────────
// INSTALL + ACTIVATE
// ──────────────────────────────────────────
self.addEventListener('install', () => {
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

// ──────────────────────────────────────────
// MENSAJES DESDE EL HILO PRINCIPAL
// ──────────────────────────────────────────
self.addEventListener('message', (event) => {
  const { type, payload } = event.data || {};

  // El hilo principal puede pedirle al SW que muestre una notificación ahora mismo
  // (usado como fallback desde el main thread cuando la pestaña no tiene foco)
  if (type === 'SHOW_NOTIFICATION_NOW') {
    const { id, title, body, icon } = payload;
    event.waitUntil(
      self.registration.showNotification(title || '💊 MiDosis', {
        body: body || 'Hora de tomar tu medicamento',
        icon: icon || '/icons/icon-192.png',
        badge: '/icons/icon-96.png',
        tag: `${NOTIF_TAG_PREFIX}-${id}`,
        requireInteraction: false,
        vibrate: [200, 80, 200, 80, 200],
        silent: false,
        data: { url: '/', doseId: id },
        actions: [
          { action: 'taken', title: '✅ Ya tomé' },
          { action: 'snooze', title: '⏰ Recordar en 10 min' },
        ],
      })
    );
    return;
  }

  // Cancelar una notificación visible
  if (type === 'CANCEL_NOTIFICATION') {
    const { id } = payload || {};
    if (id) {
      event.waitUntil(
        self.registration.getNotifications({ tag: `${NOTIF_TAG_PREFIX}-${id}` })
          .then((notifs) => notifs.forEach((n) => n.close()))
      );
    }
    return;
  }
});

// ──────────────────────────────────────────
// CLICK EN NOTIFICACIÓN
// ──────────────────────────────────────────
self.addEventListener('notificationclick', (event) => {
  const { action, notification } = event;
  const doseId = notification.data?.doseId;
  notification.close();

  if (action === 'snooze') {
    // Reagendar en 10 minutos usando postMessage al hilo principal
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
        for (const client of clientList) {
          client.postMessage({
            type: 'SNOOZE_NOTIFICATION',
            doseId,
            body: notification.body,
            icon: notification.icon,
          });
          return;
        }
        // Si no hay cliente activo, mostrar la notificación aquí mismo en 10 min
        // (mejor esfuerzo, puede no funcionar si el SW se suspende)
        setTimeout(() => {
          self.registration.showNotification('⏰ Recordatorio', {
            body: notification.body,
            icon: notification.icon || '/icons/icon-192.png',
            tag: `${NOTIF_TAG_PREFIX}-${doseId}-snooze`,
            data: { url: '/', doseId },
          });
        }, 10 * 60 * 1000);
      })
    );
    return;
  }

  // Abrir la app y notificar que se marcó como tomado
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (action === 'taken' && doseId) {
          client.postMessage({ type: 'MARK_TAKEN_FROM_NOTIF', doseId });
        }
        if ('focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow('/');
    })
  );
});

// ──────────────────────────────────────────
// FETCH (Cache-first para assets, Network-first para datos)
// ──────────────────────────────────────────
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetched = fetch(event.request)
        .then((response) => {
          if (response && response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => cached);

      return cached || fetched;
    })
  );
});
