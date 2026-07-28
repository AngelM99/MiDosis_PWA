import { useState, useEffect, useCallback, useRef } from 'react';

const notifSupported = () =>
  typeof window !== 'undefined' && 'Notification' in window;

const getPermiso = () => {
  if (!notifSupported()) return 'unsupported';
  return Notification.permission;
};

/**
 * Hook de notificaciones.
 * 
 * ARQUITECTURA:
 * - Las notificaciones se programan desde el HILO PRINCIPAL con setInterval cada 60s.
 * - Se usa registration.showNotification() para mostrar notificaciones reales del sistema.
 * - Esto funciona incluso con la pestaña en segundo plano.
 * - El SW solo maneja los clics.
 */
export function useNotifications() {
  const [permiso, setPermiso] = useState(getPermiso);
  const swRegRef = useRef(null);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then((reg) => {
        swRegRef.current = reg;
      });
    }
    setPermiso(getPermiso());
  }, []);

  const solicitarPermiso = useCallback(async () => {
    if (!notifSupported()) return 'unsupported';
    try {
      const result = await Notification.requestPermission();
      setPermiso(result);
      return result;
    } catch {
      return 'unsupported';
    }
  }, []);

  /**
   * Muestra una notificación real del sistema a través del SW.
   * Funciona aunque la pestaña esté en segundo plano.
   */
  const mostrarNotificacionSistema = useCallback(async ({ id, title, body, icon }) => {
    const permisoActual = getPermiso();
    if (permisoActual !== 'granted' || !notifSupported()) return false;

    try {
      const reg = swRegRef.current || (await navigator.serviceWorker.ready);
      // registration.showNotification() envía al OS → aparece en el centro de notificaciones
      await reg.showNotification(title, {
        body,
        icon: icon || '/icons/icon-192.png',
        badge: '/icons/icon-96.png',
        tag: `midosis-dose-${id}`,
        requireInteraction: false,
        vibrate: [200, 80, 200, 80, 200],
        data: { url: '/', doseId: id },
        actions: [
          { action: 'taken', title: '✅ Ya tomé' },
          { action: 'snooze', title: '⏰ En 10 min' },
        ],
      });
      return true;
    } catch (err) {
      console.warn('[MiDosis] Error mostrando notificación:', err);
      return false;
    }
  }, []);

  return {
    permiso,
    solicitarPermiso,
    mostrarNotificacionSistema,
    soportado: notifSupported(),
  };
}
