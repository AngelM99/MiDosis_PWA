/**
 * MiDosis Service Worker
 *
 * ARQUITECTURA DE NOTIFICACIONES:
 * A) NUBE (principal, funciona con la app cerrada):
 *    La app sincroniza los recordatorios con un Cloudflare Worker, que cada minuto
 *    envía un Web Push → evento 'push' de este SW → showNotification.
 * B) LOCAL (respaldo si no hay push):
 *    1. La app envía todas las tomas al SW (SCHEDULE_ALL)
 *    2. El SW las guarda en IndexedDB Y programa setTimeout para cada una
 *    3. Cuando el SW despierta recupera pendientes de IDB
 *
 * LIMITACIONES DE (B):
 * - iOS suspende el SW en segundo plano, por eso (A) es el método fiable.
 * - iOS: solo funciona instalada en la pantalla de inicio (iOS 16.4+)
 */


// ──────────────────────────────────────────────
// CONSTANTES
// ──────────────────────────────────────────────
const CACHE_NAME = 'midosis-cache-v4';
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

async function doShowNotification({ id, title, body, icon, medicamentoId, recetaId, hora, fecha }) {
  try {
    await self.registration.showNotification(title || '💊 MiDosis', {
      body: body || 'Hora de tomar tu medicamento',
      icon: icon || '/icons/icon-192.png',
      badge: '/icons/icon-96.png',
      tag: `${NOTIF_TAG_PREFIX}-${id}`,
      requireInteraction: true,            // No desaparece hasta que el usuario interactúa
      vibrate: [200, 80, 200, 80, 200],
      silent: false,
      data: { url: '/', doseId: id, medicamentoId, recetaId, hora, fecha },
      actions: [
        { action: 'taken', title: '✅ Ya tomé' },
        { action: 'snooze', title: '⏰ En 10 min' },
      ],
    });
  } catch (e) {
    console.warn('[SW] Error mostrando notificación:', e.message);
  }
}

// Las notificaciones "En 10 min" tienen este marcador en su id
const isSnooze = (id) => String(id).includes('-snooze-');

// Marca una dosis como tomada escribiendo directo en IndexedDB (Dexie: 'MiDosisDB').
// Se usa cuando el usuario pulsa "Ya tomé" y la app NO está abierta.
function idbMarkTaken({ medicamentoId, recetaId, hora, fecha }) {
  return new Promise((resolve) => {
    if (medicamentoId == null || !hora || !fecha) return resolve(false);
    let req;
    try { req = indexedDB.open('MiDosisDB'); } catch { return resolve(false); }

    // Si la BD aún no existe, no la creamos desde el SW
    req.onupgradeneeded = (e) => { try { e.target.transaction.abort(); } catch {} };
    req.onerror = () => resolve(false);
    req.onsuccess = (e) => {
      const db = e.target.result;
      try {
        if (!db.objectStoreNames.contains('dosisLog')) { db.close(); return resolve(false); }
        const tx = db.transaction('dosisLog', 'readwrite');
        const store = tx.objectStore('dosisLog');
        const find = store.index('[medicamentoId+fecha+hora]').get([medicamentoId, fecha, hora]);
        find.onsuccess = () => {
          const existing = find.result;
          if (existing) {
            store.put({ ...existing, estado: 'tomado', timestamp: Date.now() });
          } else {
            store.add({ medicamentoId, recetaId, fecha, hora, estado: 'tomado', timestamp: Date.now() });
          }
        };
        tx.oncomplete = () => { db.close(); resolve(true); };
        tx.onerror = () => { db.close(); resolve(false); };
        tx.onabort = () => { db.close(); resolve(false); };
      } catch {
        try { db.close(); } catch {}
        resolve(false);
      }
    };
  });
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
// PUSH DESDE LA NUBE (Cloudflare Worker → Apple/Google → este SW)
// Despierta al SW aunque la app esté cerrada. En iOS SIEMPRE hay que
// mostrar una notificación al recibir un push (si no, iOS revoca el permiso).
// ──────────────────────────────────────────────
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = { body: event.data ? event.data.text() : '' };
  }
  const d = payload.d || {};
  event.waitUntil(
    doShowNotification({
      id: payload.tag || `push-${Date.now()}`,
      title: payload.title,
      body: payload.body,
      icon: payload.icon,
      medicamentoId: d.medicamentoId,
      recetaId: d.recetaId,
      hora: d.hora,
      fecha: d.fecha,
    })
  );
});

// ──────────────────────────────────────────────
// MENSAJES DESDE LA APP
// ──────────────────────────────────────────────
self.addEventListener('message', (event) => {
  const { type, payload } = event.data || {};

  // ── Programar TODAS las notificaciones del día ──
  if (type === 'SCHEDULE_ALL') {
    event.waitUntil((async () => {
      // Limpiar anteriores, PERO conservar los "En 10 min" (snooze) pendientes
      timeouts.forEach((t, id) => {
        if (!isSnooze(id)) { clearTimeout(t); timeouts.delete(id); }
      });
      const guardadas = await idbGetAll();
      for (const n of guardadas) {
        if (!isSnooze(n.id)) await idbRemove(n.id);
      }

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
  const data = notification.data || {};
  const doseId = data.doseId;
  notification.close();

  // ── "En 10 min": reprogramar el mismo aviso ──
  if (action === 'snooze') {
    const snoozeNotif = {
      id: `${doseId}-snooze-${Date.now()}`,
      title: '⏰ Recordatorio de toma',
      body: notification.body,
      icon: notification.icon || '/icons/icon-192.png',
      timestamp: Date.now() + 10 * 60 * 1000,
      medicamentoId: data.medicamentoId,
      recetaId: data.recetaId,
      hora: data.hora,
      fecha: data.fecha,
    };
    event.waitUntil((async () => {
      await idbSave(snoozeNotif);
      scheduleTimeout(snoozeNotif);
    })());
    return;
  }

  // ── "Ya tomé": guardar sin abrir la app ──
  if (action === 'taken') {
    event.waitUntil((async () => {
      const clientList = await clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (clientList.length > 0) {
        // App abierta: que ella guarde (así Dexie refresca la UI al instante)
        clientList.forEach((c) => c.postMessage({
          type: 'MARK_TAKEN_FROM_NOTIF',
          medicamentoId: data.medicamentoId,
          recetaId: data.recetaId,
          hora: data.hora,
          fecha: data.fecha,
        }));
      } else {
        // App cerrada: escribir directo en IndexedDB
        await idbMarkTaken(data);
      }
    })());
    return;
  }

  // ── Click normal: abrir / enfocar la app ──
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow('/');
    })
  );
});

// ──────────────────────────────────────────────
// FETCH
//  - Navegación (index.html): network-first → siempre ves la última versión desplegada
//  - Resto de assets: cache-first con actualización en segundo plano
// ──────────────────────────────────────────────
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (!event.request.url.startsWith('http')) return;

  // Network-first para el documento HTML
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => caches.match(event.request).then((c) => c || caches.match('/')))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});

