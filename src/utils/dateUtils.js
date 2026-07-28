/**
 * dateUtils.js
 *
 * Helpers de fecha que respetan la zona horaria LOCAL del dispositivo.
 *
 * PROBLEMA que resuelven:
 *   new Date().toISOString() devuelve UTC.
 *   En México (UTC-5), las 9 PM local son las 2 AM UTC del día siguiente.
 *   Usando .toISOString() se guarda "mañana" como fecha, causando que las
 *   dosis marcadas la noche de hoy aparezcan como "ya tomadas" mañana.
 */

/**
 * Devuelve la fecha local del dispositivo en formato YYYY-MM-DD.
 * @param {Date} [date=new Date()] - Fecha a convertir (por defecto ahora)
 * @returns {string} Ej: "2026-07-28"
 */
export function localDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Devuelve true si dos fechas (YYYY-MM-DD) son el mismo día.
 */
export function isSameDay(dateStr1, dateStr2) {
  return dateStr1 === dateStr2;
}

/**
 * Agrega N días a una fecha YYYY-MM-DD y devuelve la nueva.
 */
export function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return localDateStr(d);
}

/**
 * Devuelve un array de fechas YYYY-MM-DD de los últimos N días (incluyendo hoy).
 */
export function lastNDays(n) {
  const days = [];
  const today = localDateStr();
  for (let i = n - 1; i >= 0; i--) {
    days.push(addDays(today, -i));
  }
  return days;
}
