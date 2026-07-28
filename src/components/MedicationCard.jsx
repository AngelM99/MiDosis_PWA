import { motion, AnimatePresence } from 'framer-motion';
import { Check } from 'lucide-react';
import { getColorHex } from './ChipSelector';
import { calcularEstadoDosis, formatHora12h, getCountdownText } from '../utils/scheduleUtils';

export default function MedicationCard({ med, receta, dosisEstado, onToggle, now }) {
  const colorHex = getColorHex(receta?.color);
  // Usar `now` del padre para que el cálculo sea sincronizado con el reloj global
  const nowRef = now instanceof Date ? now : new Date();
  const estado = calcularEstadoDosis(med.hora, dosisEstado, nowRef);
  const countdownText = getCountdownText(med.hora, dosisEstado, nowRef);

  const handleToggle = async () => {
    if (navigator.vibrate) navigator.vibrate(estado === 'tomado' ? 30 : [50, 30, 50]);
    await onToggle(med, estado);
  };

  const isProximo = estado === 'proximo';
  const isTomado = estado === 'tomado';
  const isPasado = estado === 'pasado';

  return (
    <motion.div
      className={`med-card${isTomado ? ' tomado' : ''}${isProximo ? ' proximo' : ''}`}
      style={{ '--card-accent-color': colorHex }}
      layout
    >
      {/* Botón de check */}
      <motion.button
        className="med-card-check"
        onClick={handleToggle}
        whileTap={{ scale: 0.82 }}
        style={{
          background: isTomado ? colorHex : 'transparent',
          borderColor: isTomado ? colorHex : isProximo ? 'var(--color-upcoming)' : 'rgba(255,255,255,0.15)',
        }}
      >
        <AnimatePresence mode="wait">
          {isTomado && (
            <motion.div
              key="check"
              initial={{ scale: 0, rotate: -45 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0 }}
              transition={{ type: 'spring', damping: 12, stiffness: 400 }}
            >
              <Check size={20} color="white" strokeWidth={3} />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.button>

      {/* Cuerpo */}
      <div className="med-card-body" onClick={handleToggle}>
        <div className="med-card-name">{med.nombre}</div>
        <div className="med-card-dose">{med.dosis}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
          <span style={{ background: `${colorHex}20`, color: colorHex, borderRadius: 9999, padding: '2px 8px', fontSize: '0.68rem', fontWeight: 700 }}>
            {receta?.nombre || 'Sin receta'}
          </span>
          {isPasado && !isTomado && (
            <span style={{ fontSize: '0.68rem', color: 'var(--color-missed)', fontWeight: 700 }}>⚠ Atrasado</span>
          )}
        </div>
      </div>

      {/* Columna derecha: hora + countdown */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }} onClick={handleToggle}>
        <div style={{
          fontSize: '0.95rem',
          fontWeight: 800,
          color: isTomado ? 'var(--text-muted)' : isProximo ? 'var(--color-upcoming)' : 'var(--text-primary)',
          textDecoration: isTomado ? 'line-through' : 'none',
        }}>
          {formatHora12h(med.hora)}
        </div>

        {/* Countdown sincronizado con el reloj del padre */}
        {!isTomado && countdownText && (
          <motion.div
            key={countdownText}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            style={{
              fontSize: '0.7rem',
              fontWeight: 800,
              color: isProximo ? 'var(--color-upcoming)' : 'var(--text-muted)',
              background: isProximo ? 'rgba(251,191,36,0.12)' : 'rgba(255,255,255,0.06)',
              borderRadius: 8,
              padding: '2px 7px',
              whiteSpace: 'nowrap',
            }}
          >
            {countdownText}
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}
