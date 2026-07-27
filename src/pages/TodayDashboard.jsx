import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, BellOff } from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { db, recetasDB, medicamentosDB, dosisLogDB } from '../db/database';
import { useLiveQuery } from 'dexie-react-hooks';
import MedicationCard from '../components/MedicationCard';
import PillTabs from '../components/PillTabs';
import ProgressBar from '../components/ProgressBar';
import InstallBanner from '../components/InstallBanner';
import { useNotifications } from '../hooks/useNotifications';
import { ordenarHorarios } from '../utils/scheduleUtils';

export default function TodayDashboard() {
  const [filtroReceta, setFiltroReceta] = useState('todas');
  const [dosisEstados, setDosisEstados] = useState({});
  const today = new Date().toISOString().split('T')[0];
  const { permiso, solicitarPermiso, programarNotificacion, soportado } = useNotifications();

  // Cargar recetas activas desde DB
  const recetas = useLiveQuery(() => db.recetas.where('activa').equals(1).toArray(), []);
  const medicamentos = useLiveQuery(() => db.medicamentos.where('activo').equals(1).toArray(), []);
  const dosisLog = useLiveQuery(() => db.dosisLog.where('fecha').equals(today).toArray(), [today]);

  // Construir mapa de estados de dosis
  useEffect(() => {
    if (!dosisLog) return;
    const mapa = {};
    dosisLog.forEach((log) => {
      mapa[`${log.medicamentoId}-${log.hora}`] = log.estado;
    });
    setDosisEstados(mapa);
  }, [dosisLog]);

  // Construir lista de tomas del día (cada medicamento × sus horarios)
  const tomasDia = [];
  if (medicamentos && recetas) {
    const recetaMap = Object.fromEntries((recetas || []).map((r) => [r.id, r]));
    
    for (const med of medicamentos) {
      const receta = recetaMap[med.recetaId];
      const horarios = med.horarios || [];
      for (const hora of horarios) {
        tomasDia.push({
          key: `${med.id}-${hora}`,
          id: med.id,
          nombre: med.nombre,
          dosis: med.dosis,
          frecuencia: med.frecuencia,
          hora,
          recetaId: med.recetaId,
          receta,
        });
      }
    }
  }

  // Ordenar por hora
  const tomasOrdenadas = [...tomasDia].sort((a, b) => {
    const [ha, ma] = a.hora.split(':').map(Number);
    const [hb, mb] = b.hora.split(':').map(Number);
    return ha * 60 + ma - (hb * 60 + mb);
  });

  // Filtrar por receta
  const tomasFiltradas = filtroReceta === 'todas'
    ? tomasOrdenadas
    : tomasOrdenadas.filter((t) => String(t.recetaId) === String(filtroReceta));

  // Progreso
  const totalTomas = tomasDia.length;
  const tomasTomadas = Object.values(dosisEstados).filter((e) => e === 'tomado').length;

  // Tabs para filtrado
  const tabs = [
    { id: 'todas', label: 'Todas', count: tomasDia.length },
    ...(recetas || []).map((r) => ({
      id: String(r.id),
      label: r.nombre,
      color: r.color,
      count: tomasDia.filter((t) => t.recetaId === r.id).length,
    })),
  ];

  // Toggle dosis
  const handleToggle = useCallback(async (med, estadoActual) => {
    const nuevoEstado = estadoActual === 'tomado' ? 'pendiente' : 'tomado';
    if (nuevoEstado === 'tomado') {
      await dosisLogDB.marcarTomado(med.id, med.recetaId, med.hora);
    } else {
      await dosisLogDB.desmarcar(med.id, med.hora);
    }
  }, []);

  const fechaHoy = format(new Date(), "EEEE, d 'de' MMMM", { locale: es });

  return (
    <div style={{ paddingBottom: 8 }}>
      {/* Fecha */}
      <div style={{ marginBottom: 16 }}>
        <h1 style={{ fontSize: '1.6rem', fontWeight: 900, marginBottom: 2 }}>
          Hoy 💊
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', textTransform: 'capitalize' }}>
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
            <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Activa los recordatorios</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Para no olvidar ninguna toma</div>
          </div>
          <button
            onClick={solicitarPermiso}
            style={{ background: 'var(--color-upcoming)', color: '#000', border: 'none', borderRadius: 10, padding: '7px 12px', fontFamily: 'inherit', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer' }}
          >
            Activar
          </button>
        </motion.div>
      )}

      {/* Progress bar */}
      {totalTomas > 0 && (
        <ProgressBar total={totalTomas} done={tomasTomadas} />
      )}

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
                transition={{ delay: i * 0.05, type: 'spring', damping: 25, stiffness: 350 }}
              >
                <MedicationCard
                  med={toma}
                  receta={toma.receta}
                  dosisEstado={dosisEstados[`${toma.id}-${toma.hora}`]}
                  onToggle={handleToggle}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
