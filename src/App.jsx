import { NavLink, Routes, Route, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Home, ClipboardList, Settings as SettingsIcon, Plus } from 'lucide-react';
import TodayDashboard from './pages/TodayDashboard';
import RecipeList from './pages/RecipeList';
import RecipeForm from './pages/RecipeForm';
import MedicationForm from './pages/MedicationForm';
import Settings from './pages/Settings';

const NAV_ITEMS = [
  { to: '/', icon: Home, label: 'Hoy', exact: true },
  { to: '/recetas', icon: ClipboardList, label: 'Recetas' },
];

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
                  style={{
                    position: 'absolute',
                    top: -1,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    width: 24,
                    height: 3,
                    borderRadius: '0 0 4px 4px',
                    background: 'var(--color-primary)',
                  }}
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
                  style={{
                    position: 'absolute',
                    top: -1,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    width: 24,
                    height: 3,
                    borderRadius: '0 0 4px 4px',
                    background: 'var(--color-primary)',
                  }}
                />
              )}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export default function App() {
  const location = useLocation();
  const isFormPage = location.pathname.includes('/nueva') || location.pathname.includes('/medicamento');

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
