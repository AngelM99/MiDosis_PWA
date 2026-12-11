/**
 * push.js — Cliente de Web Push (suscripción + sincronización con el Worker de Cloudflare).
 */
import { PUSH_API_URL, VAPID_PUBLIC_KEY } from '../config';

const FLAG = 'midosis-push-enabled';

export const pushConfigured = () => Boolean(PUSH_API_URL && VAPID_PUBLIC_KEY);

export const pushSupported = () =>
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window;

export const pushWasEnabled = () => localStorage.getItem(FLAG) === '1';
export const setPushEnabled = (v) =>
  v ? localStorage.setItem(FLAG, '1') : localStorage.removeItem(FLAG);

function urlBase64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function sameKey(a, b) {
  if (!a || !b || a.byteLength !== b.byteLength) return false;
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
  return true;
}

export async function getPushSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

/**
 * Crea (o reutiliza) la suscripción push de este dispositivo.
 * Requiere que el permiso de notificaciones ya esté concedido.
 */
export async function subscribeToPush() {
  if (!pushSupported() || !pushConfigured()) return null;
  if (Notification.permission !== 'granted') return null;

  const reg = await navigator.serviceWorker.ready;
  const key = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);

  let sub = await reg.pushManager.getSubscription();
  // Si la clave VAPID cambió, la suscripción vieja ya no sirve
  if (sub && !sameKey(sub.options?.applicationServerKey, key.buffer)) {
    await sub.unsubscribe();
    sub = null;
  }
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  }
  return sub;
}

async function post(path, body) {
  const base = PUSH_API_URL.replace(/\/+$/, '');
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res;
}

/**
 * Envía al servidor la lista completa de recordatorios futuros de este dispositivo.
 * @param {Array<{t:number,title:string,body:string,tag:string,d:object}>} reminders
 * @returns {Promise<boolean>} true si el servidor los guardó
 */
export async function syncReminders(reminders) {
  try {
    const sub = await getPushSubscription();
    if (!sub) return false;
    const res = await post('/sync', { subscription: sub.toJSON(), reminders });
    return res.ok;
  } catch (e) {
    console.warn('[MiDosis] No se pudo sincronizar con el servidor push:', e);
    return false;
  }
}

/** Pide al servidor que envíe una notificación push de prueba ahora mismo. */
export async function sendTestPush() {
  const sub = await getPushSubscription();
  if (!sub) throw new Error('Este dispositivo no está suscrito a push');
  const res = await post('/test', { subscription: sub.toJSON() });
  if (!res.ok) {
    let msg = `Error ${res.status}`;
    try { msg = (await res.json()).error || msg; } catch {}
    throw new Error(msg);
  }
  return true;
}

/** Cancela la suscripción en el dispositivo y en el servidor. */
export async function unsubscribeFromPush() {
  const sub = await getPushSubscription();
  setPushEnabled(false);
  if (!sub) return;
  try { await post('/unsubscribe', { endpoint: sub.endpoint }); } catch {}
  await sub.unsubscribe();
}
