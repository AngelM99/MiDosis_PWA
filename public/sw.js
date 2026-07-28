/**
 * MiDosis Service Worker
 *
 * ARQUITECTURA DE NOTIFICACIONES:
 * 1. La app envía todas las tomas del día al SW (SCHEDULE_ALL)
 * 2. El SW las guarda en IndexedDB Y programa setTimeout para cada una
 * 3. Cuando el SW despierta recupera pendientes de IDB
 * 4. El SW puede notificar aunque la pestaña esté cerrada (mientras el browser esté abierto)
 *
 * LIMITACIONES:
 * - Si el navegador está completamente cerrado: no puede notificar (requeriría servidor push)
 * - iOS: solo funciona instalada en la pantalla de inicio (iOS 16.4+)
 */


// ──────────────────────────────────────────────
// CONSTANTES
// ──────────────────────────────────────────────
const CACHE_NAME = 'midosis-cache-v3';
const NOTIF_TAG_PREFIX = 'midosis-dose';
const IDB_NAME = 'MiDosisNotifDB';
const IDB_STORE = 'pendingNotifs';

// Mapa en memoria: id → timerId (setTimeout)
const timeouts = new Map();

// ──────────────────────────────────────────────
// INDEXEDDB HELPERS (para persistencia entre reinicios del SW)
// ──────────────────────────────────────────────
function idbOpen() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbSave(notif) {
  try {
    const db = await idbOpen();
    await new Promise((res, rej) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(notif);
      tx.oncomplete = res;
      tx.onerror = rej;
    });
  } catch (e) { /* silenciar */ }
}

async function idbRemove(id) {
  try {
    const db = await idbOpen();
    await new Promise((res, rej) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = res;
      tx.onerror = rej;
    });
  } catch (e) { /* silenciar */ }
}

async function idbGetAll() {
  try {
    const db = await idbOpen();
    return await new Promise((res, rej) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => res(req.result || []);
      req.onerror = rej;
    });
  } catch (e) { return []; }
}

async function idbClear() {
  try {
    const db = await idbOpen();
    await new Promise((res, rej) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = res;
      tx.onerror = rej;
    });
  } catch (e) { /* silenciar */ }
}

// ──────────────────────────────────────────────
// PROGRAMAR NOTIFICACIÓN
// ──────────────────────────────────────────────
function scheduleTimeout(notif) {
  if (timeouts.has(notif.id)) clearTimeout(timeouts.get(notif.id));

  const delay = notif.timestamp - Date.now();
  if (delay <= 0 || delay > 24 * 60 * 60 * 1000) {
    idbRemove(notif.id);
    return;
  }

  const timerId = setTimeout(async () => {
    await doShowNotification(notif);
    await idbRemove(notif.id);
    timeouts.delete(notif.id);
  }, delay);

  timeouts.set(notif.id, timerId);
}

async function doShowNotification({ id, title, body, icon }) {
  try {
    await self.registration.showNotification(title || '💊 MiDosis', {
      body: body || 'Hora de tomar tu medicamento',
      icon: icon || '/icons/icon-192.png',
      badge: '/icons/icon-96.png',
      tag: `${NOTIF_TAG_PREFIX}-${id}`,
      requireInteraction: true,            // No desaparece hasta que el usuario interactúa
      vibrate: [200, 80, 200, 80, 200],
      silent: false,
      data: { url: '/', doseId: id },
      actions: [
        { action: 'taken', title: '✅ Ya tomé' },
        { action: 'snooze', title: '⏰ En 10 min' },
      ],
    });
  } catch (e) {
    console.warn('[SW] Error mostrando notificación:', e.message);
  }
}

// ──────────────────────────────────────────────
// RECUPERAR DESDE IDB AL DESPERTAR EL SW
// ──────────────────────────────────────────────
async function recoverFromDB() {
  const pending = await idbGetAll();
  const now = Date.now();

  for (const notif of pending) {
    const diff = notif.timestamp - now;
    if (diff < -5 * 60 * 1000) {
      // Pasó hace más de 5 min: eliminar
      await idbRemove(notif.id);
    } else if (diff <= 0) {
      // Pasó recientemente (menos de 5 min): mostrar ahora
      await doShowNotification({ ...notif, title: '⏰ Toma pendiente', body: `Olvidaste: ${notif.body}` });
      await idbRemove(notif.id);
    } else {
      // Futuro: re-programar
      scheduleTimeout(notif);
    }
  }
}

// ──────────────────────────────────────────────
// CICLO DE VIDA DEL SW
// ──────────────────────────────────────────────
self.addEventListener('install', () => {
  // Precache de assets de producción (inyectado por Vite PWA)
  // En dev, WB_MANIFEST es vacío
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Limpiar caches antiguos
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)));
    // Recuperar notificaciones pendientes de la última sesión
    await recoverFromDB();
    await self.clients.claim();
  })());
});

// ──────────────────────────────────────────────
// MENSAJES DESDE LA APP
// ──────────────────────────────────────────────
self.addEventListener('message', (event) => {
  const { type, payload } = event.data || {};

  // ── Programar TODAS las notificaciones del día ──
  if (type === 'SCHEDULE_ALL') {
    event.waitUntil((async () => {
      // Limpiar anteriores
      timeouts.forEach(t => clearTimeout(t));
      timeouts.clear();
      await idbClear();

      const notifications = payload?.notifications || [];
      let count = 0;

      for (const notif of notifications) {
        const delay = notif.timestamp - Date.now();
        if (delay > 0 && delay < 24 * 60 * 60 * 1000) {
          await idbSave(notif);    // guardar en IDB (sobrevive si el SW muere)
          scheduleTimeout(notif);   // programar timeout en memoria
          count++;
        }
      }

      // Confirmar al cliente
      if (event.source) {
        event.source.postMessage({ type: 'SCHEDULED_OK', count });
      }
    })());
    return;
  }

  // ── Mostrar notificación inmediata (test desde Settings) ──
  if (type === 'SHOW_NOW') {
    event.waitUntil(doShowNotification(payload));
    return;
  }

  // ── Cancelar notificación ──
  if (type === 'CANCEL') {
    const { id } = payload || {};
    if (id && timeouts.has(id)) {
      clearTimeout(timeouts.get(id));
      timeouts.delete(id);
    }
    if (id) idbRemove(id);
    return;
  }
});

// ──────────────────────────────────────────────
// CLICK EN NOTIFICACIÓN
// ──────────────────────────────────────────────
self.addEventListener('notificationclick', (event) => {
  const { action, notification } = event;
  const doseId = notification.data?.doseId;
  notification.close();

  if (action === 'snooze') {
    const snoozeNotif = {
      id: `${doseId}-snooze-${Date.now()}`,
      title: '⏰ Recordatorio de toma',
      body: notification.body,
      icon: notification.icon || '/icons/icon-192.png',
      timestamp: Date.now() + 10 * 60 * 1000,
    };
    event.waitUntil((async () => {
      await idbSave(snoozeNotif);
      scheduleTimeout(snoozeNotif);
    })());
    return;
  }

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

// ──────────────────────────────────────────────
// FETCH (Cache-first para assets estáticos)
// ──────────────────────────────────────────────
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (!event.request.url.startsWith('http')) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((response) => {
          if (response && response.ok) {
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, response.clone()));
          }
          return response;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
