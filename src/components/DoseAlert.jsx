import { motion, AnimatePresence } from 'framer-motion';
import { Check, X, Clock } from 'lucide-react';

/**
 * Alert in-app que aparece cuando llega la hora de tomar un medicamento
 * mientras el usuario tiene la app abierta
 */
export default function DoseAlert({ alerta, onTomado, onDismiss }) {
  if (!alerta) return null;

  return (
    <AnimatePresence>
      <motion.div
        key={alerta.key}
        initial={{ opacity: 0, y: -60, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -40, scale: 0.95 }}
        transition={{ type: 'spring', damping: 20, stiffness: 300 }}
        style={{
          position: 'fixed',
          top: 'calc(var(--header-h) + 12px)',
          left: '50%',
          transform: 'translateX(-50%)',
          width: 'calc(100% - 32px)',
          maxWidth: 398,
          zIndex: 500,
          background: 'linear-gradient(135deg, rgba(108,99,255,0.95), rgba(168,85,247,0.95))',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderRadius: 20,
          padding: '16px',
          boxShadow: '0 8px 40px rgba(108,99,255,0.5)',
          border: '1px solid rgba(255,255,255,0.15)',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <motion.div
              animate={{ rotate: [0, -10, 10, -10, 0] }}
              transition={{ repeat: Infinity, repeatDelay: 2, duration: 0.5 }}
              style={{ fontSize: 22 }}
            >
              💊
            </motion.div>
            <div style={{ fontWeight: 800, color: 'white', fontSize: '0.9rem' }}>
              ¡Hora de tu medicamento!
            </div>
          </div>
          <button
            onClick={onDismiss}
            style={{ background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: 10, width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'white' }}
          >
            <X size={14} />
          </button>
        </div>

        {/* Info del medicamento */}
        <div style={{ background: 'rgba(0,0,0,0.2)', borderRadius: 12, padding: '10px 14px', marginBottom: 12 }}>
          <div style={{ color: 'white', fontWeight: 800, fontSize: '1rem' }}>{alerta.nombre}</div>
          <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: '0.82rem', marginTop: 2 }}>
            {alerta.dosis} · {alerta.especialidad}
          </div>
        </div>

        {/* Botones */}
        <div style={{ display: 'flex', gap: 8 }}>
          <motion.button
            whileTap={{ scale: 0.94 }}
            onClick={() => onTomado(alerta)}
            style={{
              flex: 1,
              background: 'rgba(255,255,255,0.95)',
              color: '#4F46E5',
              border: 'none',
              borderRadius: 12,
              padding: '11px',
              fontFamily: 'inherit',
              fontWeight: 800,
              fontSize: '0.9rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            <Check size={16} strokeWidth={3} />
            Ya tomé
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.94 }}
            onClick={onDismiss}
            style={{
              background: 'rgba(255,255,255,0.15)',
              color: 'white',
              border: '1px solid rgba(255,255,255,0.3)',
              borderRadius: 12,
              padding: '11px 14px',
              fontFamily: 'inherit',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              whiteSpace: 'nowrap',
            }}
          >
            <Clock size={14} />
            Luego
          </motion.button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
