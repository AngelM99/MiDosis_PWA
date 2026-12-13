import { NavLink, Routes, Route, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Home, ClipboardList, Settings as SettingsIcon, Plus, CalendarDays } from 'lucide-react';
import { useEffect, useRef, useCallback } from 'react';
import TodayDashboard from './pages/TodayDashboard';
import RecipeList from './pages/RecipeList';
import RecipeForm from './pages/RecipeForm';
import MedicationForm from './pages/MedicationForm';
import Settings from './pages/Settings';
import HistorialCalendario from './pages/HistorialCalendario';
import { db, dosisLogDB } from './db/database';
import { useLiveQuery } from 'dexie-react-hooks';
import { estaActivoEnFecha } from './utils/scheduleUtils';
import { pushConfigured, pushSupported, pushWasEnabled, subscribeToPush, syncReminders } from './utils/push';

// Días hacia adelante que se envían al servidor push (se renuevan cada vez que abres la app)
const PUSH_DAYS = 14;
import { localDateStr } from './utils/dateUtils';
import { getAvisoPrevio } from './utils/preferences';

const NAV_ITEMS = [
  { to: '/', icon: Home, label: 'Hoy' },
  { to: '/historial', icon: CalendarDays, label: 'Historial' },
  { to: '/recetas', icon: ClipboardList, label: 'Recetas' },
];

// ──────────────────────────────────────────────────────────
// Motor de notificaciones — envía el schedule al SW
//
// - Se re-sincroniza automáticamente cuando cambian los medicamentos
//   o las tomas de hoy (useLiveQuery), al volver a la app, y al
//   conceder el permiso ('midosis-resync').
// - NUBE: envía los próximos 14 días de recordatorios al Worker de Cloudflare,
//   que los dispara por Web Push aunque la app esté cerrada (clave en iPhone).
// - LOCAL (respaldo): si la nube no está activa, programa en el Service Worker
//   (en iOS el SW se suspende en segundo plano, así que solo es fiable con la app abierta).
// - Recibe del SW el "✅ Ya tomé" de la notificación y lo guarda en la DB.
// ──────────────────────────────────────────────────────────
function useNotificationEngine() {
  const swReg = useRef(null);

  // Firma de los datos relevantes: cambia cuando hay que reprogramar
  const signature = useLiveQuery(async () => {
    const today = localDateStr();
    const [meds, logs] = await Promise.all([
      db.medicamentos.where('activo').equals(1).toArray(),
      db.dosisLog.where('fecha').equals(today).toArray(),
    ]);
    return JSON.stringify([
      meds.map(m => [m.id, m.nombre, m.dosis, m.horarios, m.duracion, m.fechaInicio, m.fechaFin, m.totalDias, m.diasSemana]),
      logs.map(l => [l.medicamentoId, l.hora, l.estado]),
    ]);
  }, []);

  const getRegistration = useCallback(async () => {
    if (swReg.current) return swReg.current;
    if (!('serviceWorker' in navigator)) return null;
    swReg.current = await navigator.serviceWorker.ready;
    return swReg.current;
  }, []);

  // Construye la lista de recordatorios de los próximos `dias` días
  // (exacto + aviso 5 min antes si está activado), saltando lo ya tomado hoy.
  const buildReminders = useCallback(async (dias) => {
    const ahora = new Date();
    const hoyStr = localDateStr(ahora);

    const [medicamentos, recetas, logsHoy] = await Promise.all([
      db.medicamentos.where('activo').equals(1).toArray(),
      db.recetas.toArray(),
      db.dosisLog.where('fecha').equals(hoyStr).toArray(),
    ]);

    const recetaMap = Object.fromEntries(recetas.map(r => [r.id, r]));
    const tomadas = new Set(
      logsHoy.filter(l => l.estado === 'tomado').map(l => `${l.medicamentoId}-${l.hora}`)
    );

    // Aviso 5 min antes: opcional (Ajustes). Por defecto solo llega la alerta a la hora exacta.
    const avisoPrevio = getAvisoPrevio();

    const lista = [];

    for (let offset = 0; offset < dias; offset++) {
      const dia = new Date(ahora);
      dia.setDate(dia.getDate() + offset);
      const fecha = localDateStr(dia);

      for (const med of medicamentos) {
        if (!estaActivoEnFecha(med, dia)) continue;
        const especialidad = recetaMap[med.recetaId]?.nombre || 'Receta';

        for (const hora of (med.horarios || [])) {
          const key = `${med.id}-${hora}`;
          if (offset === 0 && tomadas.has(key)) continue;

          const [h, m] = hora.split(':').map(Number);
          const ts = new Date(dia);
          ts.setHours(h, m, 0, 0);
          const tsMs = ts.getTime();
          if (tsMs <= Date.now()) continue; // ya pasó

          const doseData = { medicamentoId: med.id, recetaId: med.recetaId, hora, fecha };

          // Exacta
          lista.push({
            id: `exact-${fecha}-${key}`,
            title: '💊 Hora de tu medicamento',
            body: `${med.nombre} ${med.dosis} · ${especialidad}`,
            icon: '/icons/icon-192.png',
            timestamp: tsMs,
            ...doseData,
          });

          // 5 min antes (solo si el usuario lo activó en Ajustes)
          const tsPre = tsMs - 5 * 60 * 1000;
          if (avisoPrevio && tsPre > Date.now()) {
            lista.push({
              id: `pre-${fecha}-${key}`,
              title: '⏰ En 5 minutos',
              body: `Prepárate: ${med.nombre} ${med.dosis} (${especialidad})`,
              icon: '/icons/icon-192.png',
              timestamp: tsPre,
              ...doseData,
            });
          }
        }
      }
    }

    return lista;
  }, []);

  const sendScheduleToSW = useCallback(async () => {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission !== 'granted') return;

    const lista = await buildReminders(PUSH_DAYS);

    // 1) NUBE: sincronizar con el servidor push (funciona con la app cerrada)
    let nubeOk = false;
    if (pushConfigured() && pushSupported() && pushWasEnabled()) {
      try {
        const sub = await subscribeToPush(); // reutiliza la existente o recrea si el SO la invalidó
        if (sub) {
          nubeOk = await syncReminders(
            lista.map(n => ({
              t: n.timestamp,
              title: n.title,
              body: n.body,
              tag: n.id,
              d: { medicamentoId: n.medicamentoId, recetaId: n.recetaId, hora: n.hora, fecha: n.fecha },
            }))
          );
        }
      } catch (e) {
        console.warn('[MiDosis] Push en la nube no disponible:', e);
      }
    }

    // 2) LOCAL: respaldo. Si la nube ya se encarga, se vacía para no duplicar avisos.
    const reg = await getRegistration();
    if (!reg?.active) return;
    reg.active.postMessage({
      type: 'SCHEDULE_ALL',
      payload: { notifications: nubeOk ? [] : lista },
    });
  }, [buildReminders, getRegistration]);

  // Mensajes que vienen del Service Worker
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    const onMessage = async (event) => {
      const data = event.data || {};
      if (data.type === 'SCHEDULED_OK') {
        console.log(`[MiDosis] SW programó ${data.count} notificación(es) ✅`);
      }
      if (data.type === 'MARK_TAKEN_FROM_NOTIF') {
        const { medicamentoId, recetaId, hora, fecha } = data;
        if (medicamentoId != null && hora) {
          await dosisLogDB.marcarTomado(medicamentoId, recetaId, hora, fecha || null);
        }
      }
    };

    navigator.serviceWorker.addEventListener('message', onMessage);
    navigator.serviceWorker.ready.then(reg => { swReg.current = reg; });
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);

  // Reprogramar cuando cambian los datos (con pequeño debounce)
  useEffect(() => {
    if (signature === undefined) return;
    const timer = setTimeout(sendScheduleToSW, 500);
    return () => clearTimeout(timer);
  }, [signature, sendScheduleToSW]);

  // Reprogramar al volver a la app, y cuando se concede el permiso
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') sendScheduleToSW();
    };
    const handleResync = () => sendScheduleToSW();

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('midosis-resync', handleResync);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('midosis-resync', handleResync);
    };
  }, [sendScheduleToSW]);
}

// ──────────────────────────────────────────────────────────
// Header
// ──────────────────────────────────────────────────────────
function Header() {
  return (
    <header className="app-header">
      <div className="header-logo">
        <div className="header-logo-icon">💊</div>
        <span className="header-title">MiDosis</span>
      </div>
      <NavLink to="/ajustes">
        {({ isActive }) => (
          <motion.div
            whileTap={{ scale: 0.9 }}
            style={{
              background: isActive ? 'rgba(108,99,255,0.15)' : 'rgba(255,255,255,0.06)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 12,
              width: 38,
              height: 38,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: isActive ? 'var(--color-primary-light)' : 'var(--text-muted)',
            }}
          >
            <SettingsIcon size={18} />
          </motion.div>
        )}
      </NavLink>
    </header>
  );
}

// ──────────────────────────────────────────────────────────
// Bottom Navigation
// ──────────────────────────────────────────────────────────
function BottomNav() {
  return (
    <nav className="bottom-nav">
      {/* Hoy */}
      <NavLink to="/" end className="nav-item" style={({ isActive }) => ({ color: isActive ? 'var(--color-primary-light)' : 'var(--text-muted)' })}>
        {({ isActive }) => (
          <>
            <motion.div animate={{ scale: isActive ? 1.1 : 1 }} transition={{ type: 'spring', damping: 15 }}>
              <Home size={24} />
            </motion.div>
            <span className="nav-item-label" style={{ color: isActive ? 'var(--color-primary-light)' : 'var(--text-muted)' }}>Hoy</span>
            {isActive && <motion.div layoutId="nav-indicator" style={{ position: 'absolute', top: -1, left: '50%', transform: 'translateX(-50%)', width: 24, height: 3, borderRadius: '0 0 4px 4px', background: 'var(--color-primary)' }} />}
          </>
        )}
      </NavLink>

      {/* Historial */}
      <NavLink to="/historial" className="nav-item" style={({ isActive }) => ({ color: isActive ? 'var(--color-primary-light)' : 'var(--text-muted)' })}>
        {({ isActive }) => (
          <>
            <motion.div animate={{ scale: isActive ? 1.1 : 1 }} transition={{ type: 'spring', damping: 15 }}>
              <CalendarDays size={24} />
            </motion.div>
            <span className="nav-item-label" style={{ color: isActive ? 'var(--color-primary-light)' : 'var(--text-muted)' }}>Historial</span>
            {isActive && <motion.div layoutId="nav-indicator-3" style={{ position: 'absolute', top: -1, left: '50%', transform: 'translateX(-50%)', width: 24, height: 3, borderRadius: '0 0 4px 4px', background: 'var(--color-primary)' }} />}
          </>
        )}
      </NavLink>

      {/* FAB: Nueva Receta */}
      <NavLink to="/recetas/nueva" className="nav-fab">
        <Plus size={26} />
      </NavLink>

      {/* Recetas */}
      <NavLink to="/recetas" className="nav-item" style={({ isActive }) => ({ color: isActive ? 'var(--color-primary-light)' : 'var(--text-muted)' })}>
        {({ isActive }) => (
          <>
            <motion.div animate={{ scale: isActive ? 1.1 : 1 }} transition={{ type: 'spring', damping: 15 }}>
              <ClipboardList size={24} />
            </motion.div>
            <span className="nav-item-label" style={{ color: isActive ? 'var(--color-primary-light)' : 'var(--text-muted)' }}>Recetas</span>
            {isActive && <motion.div layoutId="nav-indicator-2" style={{ position: 'absolute', top: -1, left: '50%', transform: 'translateX(-50%)', width: 24, height: 3, borderRadius: '0 0 4px 4px', background: 'var(--color-primary)' }} />}
          </>
        )}
      </NavLink>
    </nav>
  );
}

// ──────────────────────────────────────────────────────────
// App Shell
// ──────────────────────────────────────────────────────────
export default function App() {
  const location = useLocation();
  const isFormPage = location.pathname.includes('/nueva') || location.pathname.includes('/medicamento');

  // Motor de notificaciones activo en TODA la app
  useNotificationEngine();

  return (
    <div className="app-layout">
      <Header />
      <main className="page-content">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            <Routes location={location}>
              <Route path="/" element={<TodayDashboard />} />
              <Route path="/recetas" element={<RecipeList />} />
              <Route path="/recetas/nueva" element={<RecipeForm />} />
              <Route path="/recetas/:recetaId/medicamento/nuevo" element={<MedicationForm />} />
              <Route path="/historial" element={<HistorialCalendario />} />
              <Route path="/ajustes" element={<Settings />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </main>
      {!isFormPage && <BottomNav />}
    </div>
  );
}
