import { localDateStr } from './dateUtils';

/**
 * Calcula horarios de toma basándose en la frecuencia y hora de inicio.
 * Para 'personalizado' acepta una `horaFin` opcional (hora tope, "HH:MM"):
 * se generan tomas cada `intervaloHoras` desde `horaInicio` hasta `horaFin` (inclusive).
 */
export function calcularHorarios(horaInicio, frecuencia, intervaloHoras = null, horaFin = null) {
  const [h, m] = horaInicio.split(':').map(Number);
  const minutosInicio = h * 60 + m;
  const horarios = [];

  const addHorario = (minutosTotal) => {
    const hh = Math.floor(minutosTotal / 60) % 24;
    const mm = minutosTotal % 60;
    horarios.push(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
  };

  switch (frecuencia) {
    case '1xdia':
      addHorario(minutosInicio);
      break;
    case 'cada12h':
      addHorario(minutosInicio);
      addHorario(minutosInicio + 12 * 60);
      break;
    case 'cada8h':
      addHorario(minutosInicio);
      addHorario(minutosInicio + 8 * 60);
      addHorario(minutosInicio + 16 * 60);
      break;
    case 'personalizado':
      if (intervaloHoras && horaFin) {
        const [fh, fm] = horaFin.split(':').map(Number);
        const minutosFin = fh * 60 + fm;
        if (minutosFin >= minutosInicio) {
          for (let t = minutosInicio; t <= minutosFin; t += intervaloHoras * 60) {
            addHorario(t);
          }
        } else {
          addHorario(minutosInicio);
        }
      } else if (intervaloHoras) {
        const totalTomas = Math.floor(24 / intervaloHoras);
        for (let i = 0; i < totalTomas; i++) {
          addHorario(minutosInicio + i * intervaloHoras * 60);
        }
      } else {
        addHorario(minutosInicio);
      }
      break;
    default:
      addHorario(minutosInicio);
  }

  return horarios;
}

export function frecuenciaLabel(frecuencia, intervaloHoras, horaFin = null) {
  switch (frecuencia) {
    case '1xdia': return '1 vez al día';
    case 'cada12h': return 'Cada 12 horas';
    case 'cada8h': return 'Cada 8 horas';
    case 'personalizado':
      return horaFin
        ? `Cada ${intervaloHoras}h hasta las ${formatHora12h(horaFin)}`
        : `Cada ${intervaloHoras}h`;
    default: return frecuencia;
  }
}

/**
 * Verifica si un medicamento está activo en una fecha concreta.
 * Fuente única de verdad para: pantalla Hoy, Historial y programación de notificaciones.
 *
 * Reglas:
 *  - 'indefinido': activo desde el día (local) en que se creó.
 *  - 'dias': desde fechaInicio durante totalDias.
 *  - 'diasSemana': solo los días elegidos, entre fechaInicio y fechaFin (si existe).
 *
 * @param {object} med
 * @param {Date} [fecha=new Date()]
 */
export function estaActivoEnFecha(med, fecha = new Date()) {
  if (!med || med.activo === 0) return false;

  const target = new Date(fecha);
  target.setHours(0, 0, 0, 0);

  const { duracion, diasSemana, totalDias, fechaInicio, fechaFin, createdAt } = med;
  const esIndefinido = !duracion || duracion === 'indefinido';

  // Para "indefinido" el usuario no elige fecha de inicio: usamos el día LOCAL de creación
  // (fechaInicio podría haberse guardado en UTC y quedar un día adelantado).
  let inicioStr = fechaInicio;
  if (esIndefinido && createdAt) {
    const d = new Date(createdAt);
    if (!isNaN(d)) inicioStr = localDateStr(d);
  }

  if (inicioStr) {
    const inicio = new Date(inicioStr + 'T00:00:00');
    if (target < inicio) return false;
  }

  if (fechaFin) {
    const fin = new Date(fechaFin + 'T23:59:59');
    if (target > fin) return false;
  }

  if (duracion === 'dias' && fechaInicio && totalDias) {
    const fin = new Date(fechaInicio + 'T00:00:00');
    fin.setDate(fin.getDate() + Number(totalDias) - 1);
    fin.setHours(23, 59, 59, 999);
    if (target > fin) return false;
  }

  if (duracion === 'diasSemana' && Array.isArray(diasSemana) && diasSemana.length > 0) {
    if (!diasSemana.includes(target.getDay())) return false;
  }

  return true;
}

/**
 * Verifica si un medicamento está activo HOY.
 */
export function isMedicacionActivaHoy(med) {
  return estaActivoEnFecha(med, new Date());
}

/**
 * Retorna etiqueta de duración para mostrar en listas.
 */
export function duracionLabel(med) {
  const { duracion, diasSemana, totalDias, fechaInicio } = med;
  if (!duracion || duracion === 'indefinido') return null;

  if (duracion === 'dias' && totalDias && fechaInicio) {
    const inicio = new Date(fechaInicio + 'T00:00:00');
    const fin = new Date(inicio);
    fin.setDate(fin.getDate() + totalDias - 1);
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const diasRestantes = Math.ceil((fin - hoy) / (1000 * 60 * 60 * 24));
    if (diasRestantes < 0) return `⛔ Tratamiento terminado`;
    if (diasRestantes === 0) return `🏁 Último día hoy`;
    return `📅 ${diasRestantes} día${diasRestantes !== 1 ? 's' : ''} restante${diasRestantes !== 1 ? 's' : ''}`;
  }

  if (duracion === 'diasSemana' && diasSemana?.length) {
    const nombres = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
    return `🗓️ ${diasSemana.map(d => nombres[d]).join(' · ')}`;
  }

  return null;
}

/**
 * Determina el estado visual de una dosis usando `now` explícito.
 * @param {string} hora - "HH:MM"
 * @param {string} estadoDB - estado guardado en DB
 * @param {Date} now - momento actual (del intervalo del padre)
 */
export function calcularEstadoDosis(hora, estadoDB, now = new Date()) {
  if (estadoDB === 'tomado') return 'tomado';

  const [h, m] = hora.split(':').map(Number);
  const target = new Date(now);
  target.setHours(h, m, 0, 0);

  const diffMs = target - now;
  const diffMin = diffMs / 60000;

  if (diffMin <= 30 && diffMin >= -30) return 'proximo';
  if (diffMs < -30 * 60 * 1000) return 'pasado';
  return 'pendiente';
}

/**
 * Minutos que faltan (positivo) o que pasaron (negativo) para una hora.
 * @param {string} hora
 * @param {Date} now
 */
export function minutosParaHora(hora, now = new Date()) {
  const [h, m] = hora.split(':').map(Number);
  const target = new Date(now);
  target.setHours(h, m, 0, 0);
  return Math.round((target - now) / 60000);
}

/**
 * Texto de cuenta regresiva, determinístico basado en `now`.
 * @param {string} hora
 * @param {string} estadoDB
 * @param {Date} now
 */
export function getCountdownText(hora, estadoDB, now = new Date()) {
  if (estadoDB === 'tomado') return null;
  const mins = minutosParaHora(hora, now);
  if (mins < -30 || mins > 30) return null;
  if (mins < 0) return `⚠️ hace ${Math.abs(mins)} min`;
  if (mins === 0) return `⚡ ¡Ahora!`;
  if (mins <= 5) return `⚡ ${mins} min`;
  return `⏱ ${mins} min`;
}

export function formatHora12h(hora24) {
  const [h, m] = hora24.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function ordenarHorarios(horarios) {
  return [...horarios].sort((a, b) => {
    const [ha, ma] = a.split(':').map(Number);
    const [hb, mb] = b.split(':').map(Number);
    return ha * 60 + ma - (hb * 60 + mb);
  });
}

export function horaYaPaso(hora, now = new Date()) {
  const [h, m] = hora.split(':').map(Number);
  const target = new Date(now);
  target.setHours(h, m, 0, 0);
  return target < now;
}
