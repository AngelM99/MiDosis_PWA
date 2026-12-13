// Preferencias del usuario guardadas en el dispositivo (localStorage)

const KEY_AVISO_PREVIO = 'midosis_aviso_5min';

/** ¿Avisar 5 minutos antes de cada toma? (por defecto: NO) */
export function getAvisoPrevio() {
  try {
    return localStorage.getItem(KEY_AVISO_PREVIO) === '1';
  } catch {
    return false;
  }
}

export function setAvisoPrevio(activo) {
  try {
    localStorage.setItem(KEY_AVISO_PREVIO, activo ? '1' : '0');
  } catch { /* almacenamiento no disponible */ }
  // Avisa al motor de notificaciones para reprogramar
  window.dispatchEvent(new CustomEvent('midosis-resync'));
}
