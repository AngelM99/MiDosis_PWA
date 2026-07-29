import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell } from 'lucide-react';
import { db, dosisLogDB } from '../db/database';
import { useLiveQuery } from 'dexie-react-hooks';
import MedicationCard from '../components/MedicationCard';
import PillTabs from '../components/PillTabs';
import ProgressBar from '../components/ProgressBar';
import InstallBanner from '../components/InstallBanner';
import DoseAlert from '../components/DoseAlert';
import { useNotifications } from '../hooks/useNotifications';
import { localDateStr } from '../utils/dateUtils';
import {
  isMedicacionActivaHoy,
  minutosParaHora,
  calcularEstadoDosis,
} from '../utils/scheduleUtils';

export default function TodayDashboard() {
  const [filtroReceta, setFiltroReceta] = useState('todas');
  const [dosisEstados, setDosisEstados] = useState({});
  const [now, setNow] = useState(() => new Date());
  const [alertaActiva, setAlertaActiva] = useState(null);
  const alertasMostradas = useRef(new Set());

  // CORREGIDO: usa fecha LOCAL del dispositivo, no UTC
  const today = localDateStr(now);
  const { permiso, solicitarPermiso, soportado } = useNotifications();

  // ── Datos de la DB (reactivos con Dexie) ──
  const recetas = useLiveQuery(() => db.recetas.where('activa').equals(1).toArray(), []);
  const medicamentos = useLiveQuery(() => db.medicamentos.where('activo').equals(1).toArray(), []);
  const dosisLog = useLiveQuery(() => db.dosisLog.where('fecha').equals(today).toArray(), [today]);

  // ── Mapa de estados de dosis ──
  useEffect(() => {
    if (!dosisLog) return;
    const mapa = {};
    dosisLog.forEach((log) => {
      mapa[`${log.medicamentoId}-${log.hora}`] = log.estado;
    });
    setDosisEstados(mapa);
  }, [dosisLog]);

  // ── Reloj en vivo cada 60 segundos ──
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  // ── Lista de tomas del día (filtradas por duración activa) ──
  const tomasDia = [];
  if (medicamentos && recetas) {
    const recetaMap = Object.fromEntries((recetas || []).map((r) => [r.id, r]));
    for (const med of medicamentos) {
      if (!isMedicacionActivaHoy(med)) continue;
      const receta = recetaMap[med.recetaId];
      for (const hora of (med.horarios || [])) {
        tomasDia.push({
          key: `${med.id}-${hora}`,
          id: med.id,
          nombre: med.nombre,
          dosis: med.dosis,
          frecuencia: med.frecuencia,
          hora,
          recetaId: med.recetaId,
          especialidad: receta?.nombre || '',
          receta,
        });
      }
    }
  }

  // ── Ordenar por hora ──
  const tomasOrdenadas = [...tomasDia].sort((a, b) => {
    const [ha, ma] = a.hora.split(':').map(Number);
    const [hb, mb] = b.hora.split(':').map(Number);
    return ha * 60 + ma - (hb * 60 + mb);
  });

  // ── Filtrar por receta ──
  const tomasFiltradas = filtroReceta === 'todas'
    ? tomasOrdenadas
    : tomasOrdenadas.filter((t) => String(t.recetaId) === String(filtroReceta));

  // ── Progreso ──
  const totalTomas = tomasDia.length;
  const tomasTomadas = tomasDia.filter((t) => dosisEstados[`${t.id}-${t.hora}`] === 'tomado').length;

  // ── Tabs para filtrado ──
  const tabs = [
    { id: 'todas', label: 'Todas', count: tomasDia.length },
    ...(recetas || []).map((r) => ({
      id: String(r.id),
      label: r.nombre,
      color: r.color,
      count: tomasDia.filter((t) => t.recetaId === r.id).length,
    })),
  ];

  // ── Alerta in-app cuando llega la hora DENTRO de la app ──
  useEffect(() => {
    for (const toma of tomasOrdenadas) {
      const estadoKey = `${toma.id}-${toma.hora}`;
      if (dosisEstados[estadoKey] === 'tomado') continue;
      const mins = minutosParaHora(toma.hora, now);
      if (mins >= -1 && mins <= 0 && !alertasMostradas.current.has(estadoKey)) {
        alertasMostradas.current.add(estadoKey);
        setAlertaActiva({ ...toma, key: estadoKey });
        if (navigator.vibrate) navigator.vibrate([300, 100, 300, 100, 300]);
        break;
      }
    }
  }, [now]); // Solo depende de `now`, que cambia cada 60s

  // ── Toggle dosis ──
  const handleToggle = useCallback(async (med, estadoActual) => {
    const nuevoEstado = estadoActual === 'tomado' ? 'pendiente' : 'tomado';
    if (nuevoEstado === 'tomado') {
      await dosisLogDB.marcarTomado(med.id, med.recetaId, med.hora);
    } else {
      await dosisLogDB.desmarcar(med.id, med.hora);
    }
  }, []);

  // ── Marcar tomado desde alerta in-app ──
  const handleAlertaTomado = useCallback(async (toma) => {
    await dosisLogDB.marcarTomado(toma.id, toma.recetaId, toma.hora);
    if (navigator.vibrate) navigator.vibrate([50, 30, 50]);
    setAlertaActiva(null);
  }, []);

  // ── Fecha de hoy (capitaliza solo la primera letra para evitar 'De' en mayúscula) ──
  const fechaHoy = (() => {
    const raw = new Intl.DateTimeFormat('es-MX', {
      weekday: 'long', day: 'numeric', month: 'long',
    }).format(now);
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  })();

  // ── Próxima toma dentro de 60 minutos ──
  const proximaToma = tomasOrdenadas.find(t => {
    const mins = minutosParaHora(t.hora, now);
    const estadoKey = `${t.id}-${t.hora}`;
    return mins > 1 && mins <= 60 && dosisEstados[estadoKey] !== 'tomado';
  });

  return (
    <div style={{ paddingBottom: 8 }}>
      {/* Alerta in-app flotante */}
      <DoseAlert
        alerta={alertaActiva}
        onTomado={handleAlertaTomado}
        onDismiss={() => setAlertaActiva(null)}
      />

      {/* Fecha y saludo */}
      <div style={{ marginBottom: 16 }}>
        <h1 style={{ fontSize: '1.6rem', fontWeight: 900, marginBottom: 2 }}>Hoy 💊</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          {fechaHoy}
        </p>
      </div>

      {/* Banner instalación */}
      <InstallBanner />

      {/* Banner notificaciones */}
      {soportado && permiso === 'default' && (
        <motion.div
          className="notif-banner"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Bell size={18} color="var(--color-upcoming)" />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>Activa los recordatorios</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Recibirás alertas aunque cambies de pestaña
            </div>
          </div>
          <button
            onClick={solicitarPermiso}
            style={{ background: 'var(--color-upcoming)', color: '#000', border: 'none', borderRadius: 10, padding: '7px 14px', fontFamily: 'inherit', fontWeight: 800, fontSize: '0.8rem', cursor: 'pointer', whiteSpace: 'nowrap' }}
          >
            Activar
          </button>
        </motion.div>
      )}

      {/* Banner: notificaciones no soportadas en este navegador iOS */}
      {!soportado && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          style={{ background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.2)', borderRadius: 'var(--radius-md)', padding: '10px 14px', marginBottom: 12, fontSize: '0.8rem', color: 'var(--text-secondary)' }}
        >
          📱 <strong>iOS:</strong> Instala MiDosis en la pantalla de inicio para recibir notificaciones del sistema
        </motion.div>
      )}

      {/* Banner: próxima toma */}
      {proximaToma && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          style={{ background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.25)', borderRadius: 'var(--radius-md)', padding: '10px 14px', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 10 }}
        >
          <motion.span
            animate={{ scale: [1, 1.2, 1] }}
            transition={{ repeat: Infinity, duration: 1.5 }}
            style={{ fontSize: 18 }}
          >
            ⏰
          </motion.span>
          <div>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--color-upcoming)' }}>
              Próxima en {minutosParaHora(proximaToma.hora, now)} min
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              {proximaToma.nombre} · {proximaToma.dosis}
            </div>
          </div>
        </motion.div>
      )}

      {/* Progress bar */}
      {totalTomas > 0 && <ProgressBar total={totalTomas} done={tomasTomadas} />}

      {/* Pill tabs filtros */}
      {recetas && recetas.length > 1 && (
        <PillTabs tabs={tabs} activeTab={filtroReceta} onChange={setFiltroReceta} />
      )}

      {/* Lista de tomas */}
      {tomasFiltradas.length === 0 ? (
        <motion.div
          className="empty-state"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2 }}
        >
          <div className="empty-state-icon">💊</div>
          <div className="empty-state-title">
            {(recetas || []).length === 0 ? 'Sin medicamentos hoy' : 'Sin tomas para esta receta'}
          </div>
          <div className="empty-state-desc">
            {(recetas || []).length === 0
              ? 'Agrega tu primera receta médica tocando el botón + de abajo'
              : 'Selecciona otra receta o agrega medicamentos'}
          </div>
        </motion.div>
      ) : (
        <div className="stagger" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <AnimatePresence mode="popLayout">
            {tomasFiltradas.map((toma, i) => (
              <motion.div
                key={toma.key}
                layout
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -20, height: 0 }}
                transition={{ delay: i * 0.04, type: 'spring', damping: 25, stiffness: 350 }}
              >
                <MedicationCard
                  med={toma}
                  receta={toma.receta}
                  dosisEstado={dosisEstados[`${toma.id}-${toma.hora}`]}
                  onToggle={handleToggle}
                  now={now}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
