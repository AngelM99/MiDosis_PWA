import { motion } from 'framer-motion';
import { Check } from 'lucide-react';

export const SPECIALTY_COLORS = [
  { id: 'blue', label: 'Azul', hex: '#3B82F6', bg: 'rgba(59,130,246,0.2)' },
  { id: 'red', label: 'Rojo', hex: '#EF4444', bg: 'rgba(239,68,68,0.2)' },
  { id: 'emerald', label: 'Esmeralda', hex: '#10B981', bg: 'rgba(16,185,129,0.2)' },
  { id: 'violet', label: 'Violeta', hex: '#8B5CF6', bg: 'rgba(139,92,246,0.2)' },
  { id: 'orange', label: 'Naranja', hex: '#F97316', bg: 'rgba(249,115,22,0.2)' },
  { id: 'pink', label: 'Rosa', hex: '#EC4899', bg: 'rgba(236,72,153,0.2)' },
  { id: 'cyan', label: 'Cyan', hex: '#06B6D4', bg: 'rgba(6,182,212,0.2)' },
  { id: 'amber', label: 'Ámbar', hex: '#F59E0B', bg: 'rgba(245,158,11,0.2)' },
];

export const FRECUENCIAS = [
  { id: '1xdia', label: '1 vez al día', icon: '☀️' },
  { id: 'cada12h', label: 'Cada 12 hrs', icon: '🌗' },
  { id: 'cada8h', label: 'Cada 8 hrs', icon: '⏰' },
  { id: 'personalizado', label: 'Personalizado', icon: '⚙️' },
];

/**
 * Chip selector genérico para frecuencias, opciones, etc.
 */
export function ChipSelector({ options, value, onChange, multiple = false }) {
  const isSelected = (id) => {
    if (multiple) return Array.isArray(value) && value.includes(id);
    return value === id;
  };

  const handleClick = (id) => {
    if (multiple) {
      const current = Array.isArray(value) ? value : [];
      if (current.includes(id)) {
        onChange(current.filter((v) => v !== id));
      } else {
        onChange([...current, id]);
      }
    } else {
      onChange(id);
    }
  };

  return (
    <div className="chip-group">
      {options.map((opt) => (
        <motion.button
          key={opt.id}
          className={`chip ${isSelected(opt.id) ? 'selected' : ''}`}
          onClick={() => handleClick(opt.id)}
          whileTap={{ scale: 0.92 }}
          transition={{ type: 'spring', damping: 20, stiffness: 400 }}
        >
          {opt.icon && <span>{opt.icon}</span>}
          {opt.label}
        </motion.button>
      ))}
    </div>
  );
}

/**
 * Selector de colores para especialidades
 */
export function ColorSelector({ value, onChange }) {
  return (
    <div className="chip-group">
      {SPECIALTY_COLORS.map((color) => (
        <motion.button
          key={color.id}
          className={`color-chip ${value === color.id ? 'selected' : ''}`}
          style={{ background: color.bg, borderColor: value === color.id ? color.hex : 'transparent' }}
          onClick={() => onChange(color.id)}
          whileTap={{ scale: 0.88 }}
          transition={{ type: 'spring', damping: 20, stiffness: 400 }}
          title={color.label}
        >
          <div style={{
            width: 20, height: 20, borderRadius: '50%', background: color.hex
          }} />
          {value === color.id && (
            <motion.div
              style={{
                position: 'absolute',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', damping: 15, stiffness: 400 }}
            >
              <Check size={12} color="white" strokeWidth={3} />
            </motion.div>
          )}
        </motion.button>
      ))}
    </div>
  );
}

export function getColorHex(colorId) {
  return SPECIALTY_COLORS.find((c) => c.id === colorId)?.hex || '#6C63FF';
}

export function getColorBg(colorId) {
  return SPECIALTY_COLORS.find((c) => c.id === colorId)?.bg || 'rgba(108,99,255,0.2)';
}
