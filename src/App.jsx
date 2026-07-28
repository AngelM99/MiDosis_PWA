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
import { db } from './db/database';
import { isMedicacionActivaHoy } from './utils/scheduleUtils';
import { localDateStr } from './utils/dateUtils';

const NAV_ITEMS = [
  { to: '/', icon: Home, label: 'Hoy' },
  { to: '/historial', icon: CalendarDays, label: 'Historial' },
  { to: '/recetas', icon: ClipboardList, label: 'Recetas' },
];

// ──────────────────────────────────────────────────────────
// Motor de notificaciones — envía schedule al SW
// El SW gestiona los setTimeout + IDB para que funcionen
// aunque el usuario esté en otra pestaña.
// ──────────────────────────────────────────────────────────
function useNotificationEngine() {
  const swReg = useRef(null);
  const scheduledForDay = useRef('');  // evitar re-enviar para el mismo día

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then(reg => {
        swReg.current = reg;
        navigator.serviceWorker.addEventListener('message', handleSWMessage);
      });
    }
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSWMessage);
    };
  }, []);

  const handleSWMessage = (event) => {
    const { type } = event.data || {};
    if (type === 'SCHEDULED_OK') {
      console.log(`[MiDosis] SW programó ${event.data.count} notificación(es) ✅`);
    }
    if (type === 'MARK_TAKEN_FROM_NOTIF') {
      window.dispatchEvent(new CustomEvent('midosis-mark-taken', { detail: event.data.doseId }));
    }
  };

  const sendScheduleToSW = useCallback(async () => {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission !== 'granted') return;

    const reg = swReg.current;
    if (!reg?.active) return;

    // CORREGIDO: usa fecha local, no UTC
    const today = localDateStr();
    const ahora = new Date();

    // Leer directamente de la DB (funciona en cualquier página de la app)
    const [medicamentos, recetas, logs] = await Promise.all([
      db.medicamentos.where('activo').equals(1).toArray(),
      db.recetas.toArray(),
      db.dosisLog.where('fecha').equals(today).toArray(),
    ]);

    const medHoy = medicamentos.filter(isMedicacionActivaHoy);
    const recetaMap = Object.fromEntries(recetas.map(r => [r.id, r]));
    const estadoMap = {};
    logs.forEach(l => { estadoMap[`${l.medicamentoId}-${l.hora}`] = l.estado; });

    const notifications = [];

    for (const med of medHoy) {
      const especialidad = recetaMap[med.recetaId]?.nombre || 'Receta';
      for (const hora of (med.horarios || [])) {
        const key = `${med.id}-${hora}`;
        if (estadoMap[key] === 'tomado') continue;

        const [h, m] = hora.split(':').map(Number);
        const ts = new Date(ahora);
        ts.setHours(h, m, 0, 0);
        const tsMs = ts.getTime();
        if (tsMs <= Date.now()) continue; // ya pasó

        // Exacta
        notifications.push({
          id: `exact-${key}`,
          title: '💊 Hora de tu medicamento',
          body: `${med.nombre} ${med.dosis} · ${especialidad}`,
          icon: '/icons/icon-192.png',
          timestamp: tsMs,
        });

        // 5 min antes
        const tsPre = tsMs - 5 * 60 * 1000;
        if (tsPre > Date.now()) {
          notifications.push({
            id: `pre-${key}`,
            title: '⏰ En 5 minutos',
            body: `Prepárate: ${med.nombre} ${med.dosis} (${especialidad})`,
            icon: '/icons/icon-192.png',
            timestamp: tsPre,
          });
        }
      }
    }

    reg.active.postMessage({ type: 'SCHEDULE_ALL', payload: { notifications } });
    scheduledToday.current = true;
  }, []);

  // Enviar al SW cuando carga la app
  useEffect(() => {
    const timer = setTimeout(sendScheduleToSW, 2000); // esperar a que el SW esté listo
    return () => clearTimeout(timer);
  }, [sendScheduleToSW]);

  // Re-enviar cuando la pestaña recupera el foco (usuario vuelve a la app)
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        scheduledToday.current = false;
        sendScheduleToSW();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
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
