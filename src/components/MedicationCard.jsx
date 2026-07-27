import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check } from 'lucide-react';
import { getColorHex } from './ChipSelector';
import { calcularEstadoDosis, formatHora12h } from '../utils/scheduleUtils';

export default function MedicationCard({ med, receta, dosisEstado, onToggle, style }) {
  const [animating, setAnimating] = useState(false);
  const colorHex = getColorHex(receta?.color);
  const estado = calcularEstadoDosis(med.hora, dosisEstado);

  const handleToggle = async () => {
    if (animating) return;
    setAnimating(true);
    // Vibración háptica si está disponible
    if (navigator.vibrate) navigator.vibrate(estado === 'tomado' ? 30 : [50, 30, 50]);
    await onToggle(med, estado);
    setTimeout(() => setAnimating(false), 400);
  };

  const cardClass = `med-card animate-fade-up accent-${receta?.color || 'violet'}`;

  return (
    <motion.div
      className={cardClass}
      style={{
        ...style,
        '--card-accent-color': colorHex,
      }}
      layout
    >
      {/* Check button */}
      <motion.button
        className="med-card-check"
        onClick={handleToggle}
        whileTap={{ scale: 0.85 }}
        style={{
          background: estado === 'tomado' ? colorHex : 'transparent',
          borderColor: estado === 'tomado' ? colorHex : 'rgba(255,255,255,0.2)',
        }}
      >
        <AnimatePresence mode="wait">
          {estado === 'tomado' && (
            <motion.div
              key="check"
              initial={{ scale: 0, rotate: -45 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0 }}
              transition={{ type: 'spring', damping: 15, stiffness: 400 }}
            >
              <Check size={20} color="white" strokeWidth={3} />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.button>

      {/* Body */}
      <div className="med-card-body" onClick={handleToggle}>
        <div className="med-card-name">{med.nombre}</div>
        <div className="med-card-dose">{med.dosis}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
          {/* Specialty badge */}
          <span
            className="specialty-badge"
            style={{
              background: `${colorHex}22`,
              color: colorHex,
              borderRadius: '9999px',
              padding: '2px 8px',
              fontSize: '0.68rem',
              fontWeight: 700,
            }}
          >
            {receta?.nombre || 'Sin receta'}
          </span>
          {/* Status badge */}
          {estado === 'proximo' && (
            <span style={{ fontSize: '0.68rem', color: 'var(--color-upcoming)', fontWeight: 700 }}>
              ⏰ Próximo
            </span>
          )}
          {estado === 'pasado' && dosisEstado !== 'tomado' && (
            <span style={{ fontSize: '0.68rem', color: 'var(--color-missed)', fontWeight: 700 }}>
              ⚠ Atrasado
            </span>
          )}
        </div>
      </div>

      {/* Time */}
      <div className="med-card-time" onClick={handleToggle}>
        <div style={{ fontSize: '0.9rem', fontWeight: 800, color: estado === 'tomado' ? 'var(--text-muted)' : estado === 'proximo' ? 'var(--color-upcoming)' : 'var(--text-primary)' }}>
          {formatHora12h(med.hora)}
        </div>
      </div>
    </motion.div>
  );
}
