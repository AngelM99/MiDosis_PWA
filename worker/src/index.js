/**
 * MiDosis Push — Cloudflare Worker
 *
 * Qué hace:
 *  1. POST /sync        → la app envía la lista de recordatorios futuros de ese dispositivo.
 *  2. POST /test        → envía una notificación push de prueba al dispositivo.
 *  3. POST /unsubscribe → borra el dispositivo.
 *  4. Cron (cada minuto) → busca recordatorios que ya tocan y los envía por Web Push
 *     (Apple/Google/Mozilla despiertan el Service Worker aunque la app esté cerrada).
 *
 * Datos: una fila por dispositivo en D1 (tabla `subscriptions`).
 * No se guarda ningún dato personal salvo el texto de cada recordatorio
 * (nombre del medicamento, dosis y hora).
 */
import { buildPushPayload } from '@block65/webcrypto-web-push';

const MAX_BODY_BYTES = 600 * 1024;
const MAX_REMINDERS = 1500;
const STALE_MS = 10 * 60 * 1000;          // no enviar recordatorios con más de 10 min de retraso
const INACTIVE_DAYS = 60;                 // borrar dispositivos sin sincronizar en 60 días

// Solo permitimos enviar a servidores de push legítimos (evita usar el Worker como proxy)
const PUSH_HOSTS = [
  /(^|\.)push\.apple\.com$/,                       // Safari / iOS
  /(^|\.)googleapis\.com$/,                        // Chrome / Android (FCM)
  /(^|\.)push\.services\.mozilla\.com$/,           // Firefox
  /(^|\.)notify\.windows\.com$/,                   // Edge / Windows
];

// ───────────────────────── helpers ─────────────────────────
function allowedOrigins(env) {
  return (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  const headers = { Vary: 'Origin' };
  if (origin && allowedOrigins(env).includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'POST, GET, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
    headers['Access-Control-Max-Age'] = '86400';
  }
  return headers;
}

function json(data, status, cors) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors },
  });
}

function validEndpoint(endpoint) {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && PUSH_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}

function validSubscription(sub) {
  return (
    sub &&
    typeof sub.endpoint === 'string' &&
    sub.endpoint.length < 1024 &&
    validEndpoint(sub.endpoint) &&
    typeof sub.keys?.p256dh === 'string' &&
    typeof sub.keys?.auth === 'string' &&
    sub.keys.p256dh.length < 200 &&
    sub.keys.auth.length < 100
  );
}

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

function cleanReminders(list, now) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const r of list.slice(0, MAX_REMINDERS)) {
    const t = Number(r?.t);
    if (!Number.isFinite(t) || t < now - STALE_MS) continue;
    const d = r.d && typeof r.d === 'object' ? r.d : {};
    out.push({
      t: Math.round(t),
      title: str(r.title, 120),
      body: str(r.body, 240),
      tag: str(r.tag, 120),
      d: {
        medicamentoId: Number.isFinite(Number(d.medicamentoId)) ? Number(d.medicamentoId) : null,
        recetaId: Number.isFinite(Number(d.recetaId)) ? Number(d.recetaId) : null,
        hora: str(d.hora, 8),
        fecha: str(d.fecha, 12),
      },
    });
  }
  out.sort((a, b) => a.t - b.t);
  return out;
}

function vapid(env) {
  return {
    subject: (env.VAPID_SUBJECT || '').trim(),
    publicKey: (env.VAPID_PUBLIC_KEY || '').trim(),
    privateKey: (env.VAPID_PRIVATE_KEY || '').trim(),
  };
}

/**
 * Envía una notificación push.
 * @returns {Promise<{ok:boolean, status:number, gone:boolean, detail?:string}>}
 */
async function sendPush(env, subscription, message) {
  const sub = {
    endpoint: subscription.endpoint,
    expirationTime: null,
    keys: { p256dh: subscription.p256dh, auth: subscription.auth },
  };
  const payload = await buildPushPayload(
    { data: message, options: { ttl: 15 * 60, urgency: 'high' } },
    sub,
    vapid(env),
  );
  const res = await fetch(sub.endpoint, payload);
  let detail = '';
  if (!res.ok) {
    try { detail = (await res.text()).slice(0, 200); } catch {}
  }
  // 404 / 410 = el dispositivo ya no existe (app desinstalada o permiso revocado)
  return { ok: res.ok, status: res.status, gone: res.status === 404 || res.status === 410, detail };
}

async function sendWithRetry(env, subscription, message) {
  let lastError = '';
  try {
    const first = await sendPush(env, subscription, message);
    if (first.ok || first.gone || (first.status < 500 && first.status !== 429)) return first;
    lastError = first.detail || `HTTP ${first.status}`;
  } catch (e) {
    lastError = e?.message || String(e);
    console.warn('push error (1er intento):', lastError);
  }
  await new Promise((r) => setTimeout(r, 1500));
  try {
    return await sendPush(env, subscription, message);
  } catch (e) {
    lastError = e?.message || String(e);
    console.warn('push error (2º intento):', lastError);
    return { ok: false, status: 0, gone: false, detail: lastError };
  }
}

// ───────────────────────── endpoints ─────────────────────────
async function handleSync(body, env) {
  const sub = body?.subscription;
  if (!validSubscription(sub)) return { status: 400, data: { error: 'Suscripción inválida' } };

  const now = Date.now();
  const reminders = cleanReminders(body.reminders, now);

  await env.DB.prepare(
    `INSERT INTO subscriptions (endpoint, p256dh, auth, reminders, cursor, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?5)
     ON CONFLICT(endpoint) DO UPDATE SET
       p256dh = excluded.p256dh,
       auth = excluded.auth,
       reminders = excluded.reminders,
       updated_at = excluded.updated_at`,
  )
    .bind(sub.endpoint, sub.keys.p256dh, sub.keys.auth, JSON.stringify(reminders), now)
    .run();

  return { status: 200, data: { ok: true, saved: reminders.length } };
}

async function handleTest(body, env) {
  const sub = body?.subscription;
  if (!validSubscription(sub)) return { status: 400, data: { error: 'Suscripción inválida' } };

  const r = await sendWithRetry(
    env,
    { endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    {
      title: '☁️ MiDosis (nube)',
      body: 'Las alertas en la nube funcionan. Ya puedes cerrar la app 🎉',
      tag: `test-${Date.now()}`,
      d: {},
    },
  );
  if (!r.ok) {
    const msg = r.status
      ? `El servicio push respondió ${r.status}${r.detail ? ` (${r.detail})` : ''}`
      : `Error enviando push: ${r.detail || 'sin respuesta'}`;
    return { status: 502, data: { error: msg } };
  }
  return { status: 200, data: { ok: true } };
}

async function handleUnsubscribe(body, env) {
  if (typeof body?.endpoint !== 'string') return { status: 400, data: { error: 'Falta endpoint' } };
  await env.DB.prepare('DELETE FROM subscriptions WHERE endpoint = ?1').bind(body.endpoint).run();
  return { status: 200, data: { ok: true } };
}

const ROUTES = {
  '/sync': handleSync,
  '/test': handleTest,
  '/unsubscribe': handleUnsubscribe,
};

// ───────────────────────── cron ─────────────────────────
async function runCron(scheduledTime, env) {
  const now = scheduledTime;
  const horizon = now + 1000; // pequeña tolerancia
  const { results } = await env.DB.prepare(
    'SELECT endpoint, p256dh, auth, reminders, cursor FROM subscriptions',
  ).all();

  let sent = 0;
  for (const row of results || []) {
    let list;
    try {
      list = JSON.parse(row.reminders);
    } catch {
      continue;
    }
    const from = Math.max(row.cursor || 0, now - STALE_MS);
    const due = list.filter((r) => r.t > from && r.t <= horizon);
    if (due.length === 0) continue;

    let gone = false;
    for (const r of due) {
      const res = await sendWithRetry(env, row, {
        title: r.title,
        body: r.body,
        tag: r.tag,
        d: { ...r.d, doseId: r.tag },
      });
      if (res.ok) sent++;
      if (res.gone) { gone = true; break; }
      if (!res.ok) console.warn(`push falló (${res.status}) para ${row.endpoint.slice(0, 40)}…`);
    }

    if (gone) {
      await env.DB.prepare('DELETE FROM subscriptions WHERE endpoint = ?1').bind(row.endpoint).run();
    } else {
      // Avanzar el cursor y limpiar recordatorios ya vencidos (mantiene la fila pequeña)
      const remaining = list.filter((r) => r.t > horizon);
      await env.DB.prepare(
        'UPDATE subscriptions SET cursor = ?1, reminders = ?2 WHERE endpoint = ?3',
      )
        .bind(horizon, JSON.stringify(remaining), row.endpoint)
        .run();
    }
  }

  // Limpieza diaria (03:00 UTC) de dispositivos abandonados
  const d = new Date(now);
  if (d.getUTCHours() === 3 && d.getUTCMinutes() === 0) {
    const cutoff = now - INACTIVE_DAYS * 24 * 60 * 60 * 1000;
    await env.DB.prepare('DELETE FROM subscriptions WHERE updated_at < ?1').bind(cutoff).run();
  }

  if (sent > 0) console.log(`cron: ${sent} notificación(es) enviada(s)`);
}

// ───────────────────────── entrada ─────────────────────────
export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    if (request.method === 'GET' && url.pathname === '/') {
      return json(
        {
          service: 'midosis-push',
          status: 'ok',
          vapidPrivateKeySet: Boolean((env.VAPID_PRIVATE_KEY || '').trim()),
        },
        200,
        cors,
      );
    }

    const handler = ROUTES[url.pathname];
    if (request.method !== 'POST' || !handler) return json({ error: 'No encontrado' }, 404, cors);

    // Si viene de un navegador, debe ser desde nuestra app
    const origin = request.headers.get('Origin');
    if (origin && !allowedOrigins(env).includes(origin)) {
      return json({ error: 'Origen no permitido' }, 403, cors);
    }

    try {
      const raw = await request.text();
      if (raw.length > MAX_BODY_BYTES) return json({ error: 'Solicitud demasiado grande' }, 413, cors);
      const body = JSON.parse(raw || '{}');
      const { status, data } = await handler(body, env);
      return json(data, status, cors);
    } catch (e) {
      console.error('Error en', url.pathname, e);
      return json({ error: 'Error interno' }, 500, cors);
    }
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(runCron(event.scheduledTime, env));
  },
};
