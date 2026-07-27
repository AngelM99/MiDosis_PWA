import { useState, useEffect, useCallback } from 'react';

// Helper seguro: Notification puede no existir en iOS Safari < 16.4
const notifSupported = () =>
  typeof window !== 'undefined' && 'Notification' in window;

const getPermiso = () => {
  if (!notifSupported()) return 'unsupported';
  return Notification.permission;
};

export function useNotifications() {
  const [permiso, setPermiso] = useState(getPermiso);
  const [swRegistration, setSwRegistration] = useState(null);

  useEffect(() => {
    // Registrar Service Worker
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then((reg) => setSwRegistration(reg));
    }
    // Actualizar estado del permiso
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

  const programarNotificacion = useCallback(async ({ id, nombre, dosis, especialidad, hora }) => {
    if (permiso !== 'granted' || !notifSupported()) return false;

    // Calcular timestamp para hoy a la hora dada
    const [h, m] = hora.split(':').map(Number);
    const ahora = new Date();
    const timestamp = new Date();
    timestamp.setHours(h, m, 0, 0);

    // También programar 5 minutos antes
    const timestampAnticipado = new Date(timestamp.getTime() - 5 * 60 * 1000);

    const payload = {
      title: `💊 Hora de tu medicamento`,
      body: `¡Hola! Te toca tomar ${nombre} ${dosis} de la receta ${especialidad}`,
      icon: '/icons/icon-192.png',
    };

    // Enviar al SW para programar
    if (swRegistration?.active) {
      // Notificación exacta
      if (timestamp > ahora) {
        swRegistration.active.postMessage({
          type: 'SCHEDULE_NOTIFICATION',
          payload: { id: `${id}-${hora}`, ...payload, timestamp: timestamp.getTime() },
        });
      }
      // Anticipada (5 min antes)
      if (timestampAnticipado > ahora) {
        swRegistration.active.postMessage({
          type: 'SCHEDULE_NOTIFICATION',
          payload: {
            id: `${id}-${hora}-pre`,
            title: `⏰ En 5 minutos`,
            body: `Prepárate para tomar ${nombre} ${dosis}`,
            icon: '/icons/icon-192.png',
            timestamp: timestampAnticipado.getTime(),
          },
        });
      }
    } else {
      // Fallback: usar setTimeout directo (solo si Notification existe)
      const delay = timestamp - ahora;
      if (delay > 0 && notifSupported()) {
        setTimeout(() => {
          try {
            new Notification(payload.title, { body: payload.body, icon: payload.icon });
          } catch {
            // Silenciar en plataformas sin soporte
          }
        }, delay);
      }
    }
    return true;
  }, [permiso, swRegistration]);

  const cancelarNotificacion = useCallback((id, hora) => {
    if (swRegistration?.active) {
      swRegistration.active.postMessage({
        type: 'CANCEL_NOTIFICATION',
        payload: { id: `${id}-${hora}` },
      });
    }
  }, [swRegistration]);

  return {
    permiso,
    solicitarPermiso,
    programarNotificacion,
    cancelarNotificacion,
    soportado: notifSupported(),
  };
}
