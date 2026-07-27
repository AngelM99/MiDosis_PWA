/**
 * Calcula horarios de toma basándose en la frecuencia y hora de inicio
 * @param {string} horaInicio - Formato "HH:MM"
 * @param {string} frecuencia - "1xdia" | "cada8h" | "cada12h" | "personalizado"
 * @param {number} [intervaloHoras] - Solo para personalizado
 * @returns {string[]} Array de horarios "HH:MM"
 */
export function calcularHorarios(horaInicio, frecuencia, intervaloHoras = null) {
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
      if (intervaloHoras) {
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

/**
 * Retorna label de frecuencia para mostrar al usuario
 */
export function frecuenciaLabel(frecuencia, intervaloHoras) {
  switch (frecuencia) {
    case '1xdia': return '1 vez al día';
    case 'cada12h': return 'Cada 12 horas';
    case 'cada8h': return 'Cada 8 horas';
    case 'personalizado': return `Cada ${intervaloHoras}h`;
    default: return frecuencia;
  }
}

/**
 * Determina el estado de una dosis según la hora actual
 * @param {string} hora - "HH:MM"
 * @param {string} estadoDB - Estado guardado en DB
 * @returns {"tomado"|"proximo"|"pendiente"|"pasado"}
 */
export function calcularEstadoDosis(hora, estadoDB) {
  if (estadoDB === 'tomado') return 'tomado';
  
  const ahora = new Date();
  const [h, m] = hora.split(':').map(Number);
  const dosisFecha = new Date();
  dosisFecha.setHours(h, m, 0, 0);
  
  const diffMs = dosisFecha - ahora;
  const diffMin = diffMs / 60000;
  
  if (diffMin <= 5 && diffMin >= -30) return 'proximo';
  if (diffMs < -30 * 60 * 1000) return 'pasado';
  return 'pendiente';
}

/**
 * Ordena horarios cronológicamente
 */
export function ordenarHorarios(horarios) {
  return [...horarios].sort((a, b) => {
    const [ha, ma] = a.split(':').map(Number);
    const [hb, mb] = b.split(':').map(Number);
    return ha * 60 + ma - (hb * 60 + mb);
  });
}

/**
 * Retorna si una hora ya pasó hoy
 */
export function horaYaPaso(hora) {
  const ahora = new Date();
  const [h, m] = hora.split(':').map(Number);
  const dosis = new Date();
  dosis.setHours(h, m, 0, 0);
  return dosis < ahora;
}

/**
 * Formatea hora a 12h con AM/PM
 */
export function formatHora12h(hora24) {
  const [h, m] = hora24.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}
