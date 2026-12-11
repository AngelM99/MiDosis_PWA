-- Esquema de la base de datos D1 de MiDosis (push en la nube)
-- Una fila por dispositivo suscrito. Los recordatorios se guardan como JSON
-- (lista ordenada de { t: timestamp_ms, title, body, tag, d: {...} }).
CREATE TABLE IF NOT EXISTS subscriptions (
  endpoint   TEXT PRIMARY KEY,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  reminders  TEXT NOT NULL DEFAULT '[]',
  cursor     INTEGER NOT NULL DEFAULT 0,   -- último instante ya procesado (evita duplicados)
  updated_at INTEGER NOT NULL
);
