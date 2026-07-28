import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight, CheckCircle, XCircle, Clock } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, dosisLogDB } from '../db/database';
import { localDateStr } from '../utils/dateUtils';
import { isMedicacionActivaHoy } from '../utils/scheduleUtils';
import { getColorHex } from '../components/ChipSelector';

// Días de la semana en español (empezando en lunes)
const DIAS_SEM = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

function getDaysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfWeek(year, month) {
  // 0=lunes … 6=domingo (formato europeo)
  const d = new Date(year, month, 1).getDay(); // 0=domingo JS
  return d === 0 ? 6 : d - 1;
}

/**
 * Calcula para una fecha dada cuántas tomas había programadas
 * y cuántas fueron marcadas como tomadas.
 */
function calcularResumenDia(fecha, medicamentos, logsDelDia, recetaMap) {
  const target = new Date(fecha + 'T00:00:00');

  // Filtrar medicamentos activos en esa fecha
  let totalTomas = 0;
  let tomasTomadas = 0;

  const logMap = {};
  logsDelDia.forEach(l => { logMap[`${l.medicamentoId}-${l.hora}`] = l.estado; });

  for (const med of medicamentos) {
    // Verificar si ese medicamento estaba activo en esa fecha
    if (!estabaActivoEnFecha(med, target)) continue;
    const diaJS = target.getDay(); // 0=dom
    // Si el medicamento es de días específicos, verificar si ese día aplica
    if (med.duracion === 'diasSemana') {
      const diasSemana = med.diasSemana || [];
      if (!diasSemana.includes(diaJS)) continue;
    }
    for (const hora of (med.horarios || [])) {
      totalTomas++;
      if (logMap[`${med.id}-${hora}`] === 'tomado') tomasTomadas++;
    }
  }

  return { totalTomas, tomasTomadas };
}

function estabaActivoEnFecha(med, targetDate) {
  if (!med.activo) return false;
  const fechaInicio = med.fechaInicio ? new Date(med.fechaInicio + 'T00:00:00') : null;
  if (fechaInicio && targetDate < fechaInicio) return false;
  if (med.duracion === 'dias' && med.totalDias && fechaInicio) {
    const fin = new Date(fechaInicio);
    fin.setDate(fin.getDate() + med.totalDias - 1);
    if (targetDate > fin) return false;
  }
  return true;
}

function DotIndicador({ totalTomas, tomasTomadas }) {
  if (totalTomas === 0) return null;
  if (tomasTomadas === totalTomas) {
    return (
      <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--color-taken)', margin: '2px auto 0' }} />
    );
  }
  if (tomasTomadas === 0) {
    return (
      <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--color-missed)', margin: '2px auto 0' }} />
    );
  }
  return (
    <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--color-upcoming)', margin: '2px auto 0' }} />
  );
}

export default function HistorialCalendario() {
  const hoy = localDateStr();
  const [viewYear, setViewYear] = useState(new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(new Date().getMonth());
  const [diaSeleccionado, setDiaSeleccionado] = useState(hoy);

  // Rango del mes actual para la query
  const primerDia = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-01`;
  const ultimoDia = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(getDaysInMonth(viewYear, viewMonth)).padStart(2, '0')}`;

  const medicamentos = useLiveQuery(() => db.medicamentos.where('activo').equals(1).toArray(), []);
  const recetas = useLiveQuery(() => db.recetas.toArray(), []);
  const logsDelMes = useLiveQuery(
    () => db.dosisLog.where('fecha').between(primerDia, ultimoDia, true, true).toArray(),
    [primerDia, ultimoDia]
  );
  const logsDiaSeleccionado = useLiveQuery(
    () => db.dosisLog.where('fecha').equals(diaSeleccionado).toArray(),
    [diaSeleccionado]
  );

  const recetaMap = Object.fromEntries((recetas || []).map(r => [r.id, r]));

  // Agrupar logs del mes por fecha
  const logsPorFecha = {};
  (logsDelMes || []).forEach(log => {
    if (!logsPorFecha[log.fecha]) logsPorFecha[log.fecha] = [];
    logsPorFecha[log.fecha].push(log);
  });

  const navMes = (dir) => {
    let m = viewMonth + dir;
    let y = viewYear;
    if (m < 0) { m = 11; y--; }
    if (m > 11) { m = 0; y++; }
    setViewMonth(m);
    setViewYear(y);
  };

  const daysCount = getDaysInMonth(viewYear, viewMonth);
  const firstOffset = getFirstDayOfWeek(viewYear, viewMonth);

  const mesNombre = new Date(viewYear, viewMonth, 1).toLocaleDateString('es-MX', {
    month: 'long', year: 'numeric',
  });
  const mesCapitalizado = mesNombre.charAt(0).toUpperCase() + mesNombre.slice(1);

  // Datos del día seleccionado
  const medsDiaSeleccionado = [];
  if (medicamentos && logsDiaSeleccionado !== undefined) {
    const targetDate = new Date(diaSeleccionado + 'T00:00:00');
    const logMap = {};
    (logsDiaSeleccionado || []).forEach(l => { logMap[`${l.medicamentoId}-${l.hora}`] = l.estado; });

    for (const med of (medicamentos || [])) {
      if (!estabaActivoEnFecha(med, targetDate)) continue;
      const diaJS = targetDate.getDay();
      if (med.duracion === 'diasSemana') {
        const diasSemana = med.diasSemana || [];
        if (!diasSemana.includes(diaJS)) continue;
      }
      const receta = recetaMap[med.recetaId];
      for (const hora of (med.horarios || [])) {
        const estado = logMap[`${med.id}-${hora}`] || 'pendiente';
        medsDiaSeleccionado.push({ med, hora, estado, receta });
      }
    }
    medsDiaSeleccionado.sort((a, b) => a.hora.localeCompare(b.hora));
  }

  const formatHora12 = (hora) => {
    const [h, m] = hora.split(':').map(Number);
    const suffix = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
  };

  const diaSelStr = new Date(diaSeleccionado + 'T00:00:00').toLocaleDateString('es-MX', {
    weekday: 'long', day: 'numeric', month: 'long',
  });
  const diaSelCapit = diaSelStr.charAt(0).toUpperCase() + diaSelStr.slice(1);

  const handleToggleStatus = async (medicamentoId, recetaId, hora, estadoActual) => {
    // No permitir cambiar estados futuros
    if (diaSeleccionado > hoy) return;
    
    if (estadoActual === 'tomado') {
      await dosisLogDB.desmarcar(medicamentoId, hora, diaSeleccionado);
    } else {
      await dosisLogDB.marcarTomado(medicamentoId, recetaId, hora, diaSeleccionado);
    }
  };

  return (
    <div style={{ paddingBottom: 8 }}>
      {/* Título */}
      <div style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: '1.6rem', fontWeight: 900, marginBottom: 2 }}>Historial 📅</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          Revisa qué días tomaste tus medicamentos
        </p>
      </div>

      {/* ── CALENDARIO ── */}
      <div style={{ background: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', padding: '16px', marginBottom: 16, border: '1px solid var(--border-subtle)' }}>
        {/* Navegación de mes */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <motion.button
            whileTap={{ scale: 0.85 }}
            onClick={() => navMes(-1)}
            style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid var(--border-subtle)', borderRadius: 10, width: 34, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-muted)' }}
          >
            <ChevronLeft size={18} />
          </motion.button>

          <span style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text-primary)' }}>
            {mesCapitalizado}
          </span>

          <motion.button
            whileTap={{ scale: 0.85 }}
            onClick={() => navMes(1)}
            disabled={viewYear === new Date().getFullYear() && viewMonth === new Date().getMonth()}
            style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid var(--border-subtle)', borderRadius: 10, width: 34, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-muted)', opacity: (viewYear === new Date().getFullYear() && viewMonth === new Date().getMonth()) ? 0.3 : 1 }}
          >
            <ChevronRight size={18} />
          </motion.button>
        </div>

        {/* Encabezados días */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 2, marginBottom: 6 }}>
          {DIAS_SEM.map(d => (
            <div key={d} style={{ textAlign: 'center', fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', padding: '4px 0' }}>
              {d}
            </div>
          ))}
        </div>

        {/* Grid de días */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 3 }}>
          {/* Celdas vacías del inicio */}
          {Array.from({ length: firstOffset }).map((_, i) => (
            <div key={`empty-${i}`} />
          ))}

          {/* Días del mes */}
          {Array.from({ length: daysCount }).map((_, i) => {
            const dayNum = i + 1;
            const fechaStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
            const esFuturo = fechaStr > hoy;
            const esHoy = fechaStr === hoy;
            const esSeleccionado = fechaStr === diaSeleccionado;

            const logsDelDia = logsPorFecha[fechaStr] || [];
            const resumen = calcularResumenDia(fechaStr, medicamentos || [], logsDelDia, recetaMap);

            return (
              <motion.button
                key={dayNum}
                whileTap={{ scale: 0.88 }}
                onClick={() => !esFuturo && setDiaSeleccionado(fechaStr)}
                style={{
                  all: 'unset',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '6px 2px',
                  borderRadius: 10,
                  cursor: esFuturo ? 'default' : 'pointer',
                  opacity: esFuturo ? 0.35 : 1,
                  background: esSeleccionado
                    ? 'var(--color-primary)'
                    : esHoy
                    ? 'rgba(108,99,255,0.15)'
                    : 'transparent',
                  border: esHoy && !esSeleccionado ? '1px solid rgba(108,99,255,0.4)' : '1px solid transparent',
                  minHeight: 44,
                }}
              >
                <span style={{
                  fontSize: '0.85rem',
                  fontWeight: esHoy || esSeleccionado ? 800 : 500,
                  color: esSeleccionado ? 'white' : esHoy ? 'var(--color-primary-light)' : 'var(--text-primary)',
                }}>
                  {dayNum}
                </span>
                {!esFuturo && <DotIndicador {...resumen} />}
              </motion.button>
            );
          })}
        </div>

        {/* Leyenda */}
        <div style={{ display: 'flex', gap: 14, marginTop: 14, padding: '10px 0 2px', borderTop: '1px solid var(--border-subtle)', justifyContent: 'center' }}>
          {[
            { color: 'var(--color-taken)', label: 'Todo tomado' },
            { color: 'var(--color-upcoming)', label: 'Parcial' },
            { color: 'var(--color-missed)', label: 'Sin tomar' },
          ].map(({ color, label }) => (
            <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <div style={{ width: 7, height: 7, borderRadius: '50%', background: color }} />
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── DETALLE DEL DÍA SELECCIONADO ── */}
      <div>
        <p style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.06em', textTransform: 'uppercase', marginBottom: 10 }}>
          {diaSelStr === new Date(hoy + 'T00:00:00').toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' })
            ? 'Hoy'
            : diaSelCapit}
        </p>

        <AnimatePresence mode="wait">
          {medsDiaSeleccionado.length === 0 ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-muted)', fontSize: '0.9rem' }}
            >
              {diaSeleccionado > hoy ? '🔮 Día futuro' : '💊 Sin medicamentos programados este día'}
            </motion.div>
          ) : (
            <motion.div
              key={diaSeleccionado}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
            >
              {medsDiaSeleccionado.map(({ med, hora, estado, receta }, idx) => {
                const colorHex = getColorHex(receta?.color);
                const esTomado = estado === 'tomado';
                const esPendiente = estado === 'pendiente' && diaSeleccionado < hoy;

                return (
                  <motion.div
                    key={`${med.id}-${hora}`}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    onClick={() => handleToggleStatus(med.id, med.recetaId, hora, estado)}
                    whileTap={{ scale: diaSeleccionado > hoy ? 1 : 0.98 }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '12px 14px',
                      cursor: diaSeleccionado > hoy ? 'default' : 'pointer',
                      background: esTomado
                        ? 'rgba(34,197,94,0.06)'
                        : esPendiente
                        ? 'rgba(239,68,68,0.06)'
                        : 'var(--bg-card)',
                      border: `1px solid ${esTomado ? 'rgba(34,197,94,0.2)' : esPendiente ? 'rgba(239,68,68,0.2)' : 'var(--border-subtle)'}`,
                      borderRadius: 'var(--radius-md)',
                    }}
                  >
                    {/* Estado icono */}
                    {esTomado ? (
                      <CheckCircle size={22} color="var(--color-taken)" />
                    ) : esPendiente ? (
                      <XCircle size={22} color="var(--color-missed)" />
                    ) : (
                      <Clock size={22} color="var(--text-muted)" />
                    )}

                    {/* Info */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {med.nombre}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>
                        {med.dosis}
                        {receta && (
                          <span style={{ marginLeft: 6, background: `${colorHex}20`, color: colorHex, borderRadius: 99, padding: '1px 7px', fontSize: '0.68rem', fontWeight: 700 }}>
                            {receta.nombre}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Hora + estado texto */}
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: '0.9rem', color: esTomado ? 'var(--color-taken)' : esPendiente ? 'var(--color-missed)' : 'var(--text-muted)' }}>
                        {formatHora12(hora)}
                      </div>
                      <div style={{ fontSize: '0.65rem', marginTop: 2, color: esTomado ? 'var(--color-taken)' : esPendiente ? 'var(--color-missed)' : 'var(--text-muted)', fontWeight: 600 }}>
                        {esTomado ? '✓ Tomado' : esPendiente ? '✗ No tomado' : 'Pendiente'}
                      </div>
                    </div>
                  </motion.div>
                );
              })}

              {/* Resumen del día */}
              {medsDiaSeleccionado.length > 0 && (
                <div style={{ marginTop: 4, padding: '10px 14px', background: 'rgba(255,255,255,0.03)', borderRadius: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {medsDiaSeleccionado.filter(t => t.estado === 'tomado').length} de {medsDiaSeleccionado.length} tomadas
                  </span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {medsDiaSeleccionado.map((t, i) => (
                      <div key={i} style={{ width: 8, height: 8, borderRadius: '50%', background: t.estado === 'tomado' ? 'var(--color-taken)' : diaSeleccionado < hoy ? 'var(--color-missed)' : 'var(--border-medium)' }} />
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
