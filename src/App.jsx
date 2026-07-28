import { NavLink, Routes, Route, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Home, ClipboardList, Settings as SettingsIcon, Plus } from 'lucide-react';
import { useEffect, useRef, useCallback } from 'react';
import TodayDashboard from './pages/TodayDashboard';
import RecipeList from './pages/RecipeList';
import RecipeForm from './pages/RecipeForm';
import MedicationForm from './pages/MedicationForm';
import Settings from './pages/Settings';
import { db } from './db/database';
import { isMedicacionActivaHoy } from './utils/scheduleUtils';

const NAV_ITEMS = [
  { to: '/', icon: Home, label: 'Hoy', exact: true },
  { to: '/recetas', icon: ClipboardList, label: 'Recetas' },
];

// ──────────────────────────────────────────────────────────
// Motor de notificaciones global (funciona en cualquier pantalla)
// Usa registration.showNotification() → notificaciones reales del sistema
// ──────────────────────────────────────────────────────────
function useNotificationEngine() {
  // Set de notificaciones ya enviadas en esta sesión (evitar duplicados)
  const shown = useRef(new Set());
  // Ref del SW registration
  const swReg = useRef(null);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then(reg => { swReg.current = reg; });
    }
  }, []);

  const checkAndNotify = useCallback(async () => {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission !== 'granted') return;
    if (!swReg.current) return;

    const today = new Date().toISOString().split('T')[0];
    const ahora = new Date();

    // Cargar medicamentos activos del día
    const medicamentos = await db.medicamentos.where('activo').equals(1).toArray();
    const medHoy = medicamentos.filter(isMedicacionActivaHoy);
    if (medHoy.length === 0) return;

    // Cargar estados de dosis de hoy
    const logs = await db.dosisLog.where('fecha').equals(today).toArray();
    const estadoMap = {};
    logs.forEach(log => { estadoMap[`${log.medicamentoId}-${log.hora}`] = log.estado; });

    // Cargar recetas para nombres de especialidades
    const recetas = await db.recetas.toArray();
    const recetaMap = Object.fromEntries(recetas.map(r => [r.id, r]));

    for (const med of medHoy) {
      for (const hora of (med.horarios || [])) {
        const key = `${med.id}-${hora}`;
        if (estadoMap[key] === 'tomado') continue;

        const [h, m] = hora.split(':').map(Number);
        const target = new Date(ahora);
        target.setHours(h, m, 0, 0);
        const diffMin = Math.round((target - ahora) / 60000);
        const especialidad = recetaMap[med.recetaId]?.nombre || 'Receta';

        // ── 5 minutos antes ──
        if (diffMin >= 4 && diffMin <= 6) {
          const notifId = `pre-${key}`;
          if (!shown.current.has(notifId)) {
            shown.current.add(notifId);
            try {
              await swReg.current.showNotification('⏰ En 5 minutos', {
                body: `Prepárate: ${med.nombre} ${med.dosis} (${especialidad})`,
                icon: '/icons/icon-192.png',
                badge: '/icons/icon-96.png',
                tag: `midosis-dose-pre-${key}`,
                vibrate: [100, 50, 100],
                data: { url: '/' },
              });
            } catch (e) {
              console.warn('[MiDosis] No se pudo notificar:', e);
            }
          }
        }

        // ── Hora exacta (ventana de ±2 min) ──
        if (diffMin >= -2 && diffMin <= 1) {
          const notifId = `exact-${key}`;
          if (!shown.current.has(notifId)) {
            shown.current.add(notifId);
            try {
              await swReg.current.showNotification('💊 Hora de tu medicamento', {
                body: `${med.nombre} ${med.dosis} · ${especialidad}`,
                icon: '/icons/icon-192.png',
                badge: '/icons/icon-96.png',
                tag: `midosis-dose-exact-${key}`,
                requireInteraction: true,   // No desaparece automáticamente
                vibrate: [200, 80, 200, 80, 200],
                data: { url: '/', doseId: key },
                actions: [
                  { action: 'taken', title: '✅ Ya tomé' },
                  { action: 'snooze', title: '⏰ En 10 min' },
                ],
              });
            } catch (e) {
              console.warn('[MiDosis] No se pudo notificar:', e);
            }
          }
        }
      }
    }
  }, []);

  useEffect(() => {
    // Ejecutar inmediatamente y luego cada 60 segundos
    checkAndNotify();
    const interval = setInterval(checkAndNotify, 60 * 1000);
    return () => clearInterval(interval);
  }, [checkAndNotify]);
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
      {NAV_ITEMS.slice(0, 1).map(({ to, icon: Icon, label }) => (
        <NavLink key={to} to={to} end className="nav-item" style={({ isActive }) => ({
          color: isActive ? 'var(--color-primary-light)' : 'var(--text-muted)',
        })}>
          {({ isActive }) => (
            <>
              <motion.div animate={{ scale: isActive ? 1.1 : 1 }} transition={{ type: 'spring', damping: 15, stiffness: 300 }}>
                <Icon size={24} />
              </motion.div>
              <span className="nav-item-label" style={{ color: isActive ? 'var(--color-primary-light)' : 'var(--text-muted)' }}>
                {label}
              </span>
              {isActive && (
                <motion.div
                  layoutId="nav-indicator"
                  style={{ position: 'absolute', top: -1, left: '50%', transform: 'translateX(-50%)', width: 24, height: 3, borderRadius: '0 0 4px 4px', background: 'var(--color-primary)' }}
                />
              )}
            </>
          )}
        </NavLink>
      ))}

      {/* FAB: Nueva Receta */}
      <NavLink to="/recetas/nueva" className="nav-fab">
        <Plus size={26} />
      </NavLink>

      {NAV_ITEMS.slice(1).map(({ to, icon: Icon, label }) => (
        <NavLink key={to} to={to} className="nav-item" style={({ isActive }) => ({
          color: isActive ? 'var(--color-primary-light)' : 'var(--text-muted)',
        })}>
          {({ isActive }) => (
            <>
              <motion.div animate={{ scale: isActive ? 1.1 : 1 }} transition={{ type: 'spring', damping: 15, stiffness: 300 }}>
                <Icon size={24} />
              </motion.div>
              <span className="nav-item-label" style={{ color: isActive ? 'var(--color-primary-light)' : 'var(--text-muted)' }}>
                {label}
              </span>
              {isActive && (
                <motion.div
                  layoutId="nav-indicator-2"
                  style={{ position: 'absolute', top: -1, left: '50%', transform: 'translateX(-50%)', width: 24, height: 3, borderRadius: '0 0 4px 4px', background: 'var(--color-primary)' }}
                />
              )}
            </>
          )}
        </NavLink>
      ))}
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
              <Route path="/ajustes" element={<Settings />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </main>
      {!isFormPage && <BottomNav />}
    </div>
  );
}
