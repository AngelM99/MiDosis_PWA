/**
 * Configuración del servicio de notificaciones push en la nube (Cloudflare Worker).
 *
 * Ambos valores son PÚBLICOS (no son secretos):
 *  - PUSH_API_URL: URL de tu Worker, ej. https://midosis-push.TU-USUARIO.workers.dev
 *  - VAPID_PUBLIC_KEY: clave pública VAPID generada con `npm run vapid` en /worker
 *
 * Mientras estén vacíos, la app funciona solo con notificaciones locales
 * (que en iPhone no llegan con la app cerrada).
 */
export const PUSH_API_URL = 'https://midosis-push.midosis-app.workers.dev';
export const VAPID_PUBLIC_KEY = 'BEba7tBNIxc0c2JfkWXw0Xohf5jmXgITTYRYARZhKj02wTuVihTjj_oVfOTJDYs8tUXQ7Ee7NDk0ExI_PywFaKE';
