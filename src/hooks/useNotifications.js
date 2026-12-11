import { useState, useEffect, useCallback } from 'react';
import {
  pushConfigured,
  pushSupported,
  pushWasEnabled,
  setPushEnabled,
  getPushSubscription,
  subscribeToPush,
  unsubscribeFromPush,
  sendTestPush,
} from '../utils/push';

const notifSupported = () =>
  typeof window !== 'undefined' && 'Notification' in window;

const getPermiso = () => {
  if (!notifSupported()) return 'unsupported';
  return Notification.permission;
};

/**
 * Hook de permisos de notificación + suscripción push en la nube.
 *
 * La PROGRAMACIÓN de las alertas la hace el motor global de App.jsx.
 * Este hook gestiona el permiso, la suscripción push y avisa al motor
 * ('midosis-resync') cuando algo cambia.
 *
 * pushEstado: 'sin-config' | 'no-soportado' | 'inactivo' | 'activo'
 */
export function useNotifications() {
  const [permiso, setPermiso] = useState(getPermiso);
  const [pushEstado, setPushEstado] = useState(() => {
    if (!pushConfigured()) return 'sin-config';
    if (!pushSupported()) return 'no-soportado';
    return 'inactivo';
  });

  const refrescarPush = useCallback(async () => {
    if (!pushConfigured()) return setPushEstado('sin-config');
    if (!pushSupported()) return setPushEstado('no-soportado');
    try {
      const sub = await getPushSubscription();
      setPushEstado(sub && pushWasEnabled() ? 'activo' : 'inactivo');
    } catch {
      setPushEstado('inactivo');
    }
  }, []);

  useEffect(() => {
    setPermiso(getPermiso());
    refrescarPush();
  }, [refrescarPush]);

  /**
   * Activa las alertas en la nube. Pide permiso si hace falta
   * (debe llamarse desde un toque del usuario, requisito de iOS).
   */
  const activarPush = useCallback(async () => {
    if (!pushConfigured()) throw new Error('El servidor de notificaciones no está configurado');
    if (!pushSupported()) {
      throw new Error('Instala MiDosis en la pantalla de inicio para activar las alertas en la nube');
    }
    let perm = Notification.permission;
    if (perm === 'default') perm = await Notification.requestPermission();
    setPermiso(perm);
    if (perm !== 'granted') throw new Error('Permiso de notificaciones no concedido');

    const sub = await subscribeToPush();
    if (!sub) throw new Error('No se pudo crear la suscripción push');
    setPushEnabled(true);
    setPushEstado('activo');
    window.dispatchEvent(new CustomEvent('midosis-resync'));
    return true;
  }, []);

  const desactivarPush = useCallback(async () => {
    await unsubscribeFromPush();
    setPushEstado('inactivo');
    window.dispatchEvent(new CustomEvent('midosis-resync'));
  }, []);

  const probarPush = useCallback(() => sendTestPush(), []);

  const solicitarPermiso = useCallback(async () => {
    if (!notifSupported()) return 'unsupported';
    try {
      const result = await Notification.requestPermission();
      setPermiso(result);
      if (result === 'granted') {
        // Si hay servidor push configurado, activarlo de una vez
        if (pushConfigured() && pushSupported()) {
          try { await activarPush(); } catch (e) { console.warn('[MiDosis] Push:', e.message); }
        }
        window.dispatchEvent(new CustomEvent('midosis-resync'));
      }
      return result;
    } catch {
      return 'unsupported';
    }
  }, [activarPush]);

  return {
    permiso,
    solicitarPermiso,
    soportado: notifSupported(),
    pushEstado,
    activarPush,
    desactivarPush,
    probarPush,
  };
}
