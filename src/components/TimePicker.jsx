import { useState } from 'react';
import { ChevronUp, ChevronDown } from 'lucide-react';
import { motion } from 'framer-motion';

export default function TimePicker({ value, onChange, label = 'Hora de primera toma' }) {
  const [hours, setHours] = useState(() => {
    if (value) return parseInt(value.split(':')[0], 10);
    return new Date().getHours();
  });
  const [minutes, setMinutes] = useState(() => {
    if (value) return parseInt(value.split(':')[1], 10);
    const m = new Date().getMinutes();
    return Math.round(m / 5) * 5 % 60;
  });
  const [ampm, setAmpm] = useState(() => hours >= 12 ? 'PM' : 'AM');

  const toTimeString = (h, m) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

  const updateHour = (delta) => {
    let newH = (hours + delta + 12) % 12 || 12;
    const h24 = ampm === 'PM' ? (newH === 12 ? 12 : newH + 12) : (newH === 12 ? 0 : newH);
    setHours(h24);
    onChange(toTimeString(h24, minutes));
  };

  const updateMinute = (delta) => {
    const newM = (minutes + delta * 5 + 60) % 60;
    setMinutes(newM);
    onChange(toTimeString(hours, newM));
  };

  const toggleAmPm = () => {
    const newAmPm = ampm === 'AM' ? 'PM' : 'AM';
    setAmpm(newAmPm);
    const newH = newAmPm === 'PM' ? (hours + 12) % 24 : (hours - 12 + 24) % 24;
    setHours(newH);
    onChange(toTimeString(newH, minutes));
  };

  const display12h = () => {
    const h12 = hours % 12 || 12;
    return String(h12).padStart(2, '0');
  };

  return (
    <div style={{ textAlign: 'center' }}>
      {label && (
        <p style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '16px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {label}
        </p>
      )}
      <div className="time-picker-container">
        {/* Horas */}
        <div className="time-picker-col">
          <motion.button className="time-picker-btn" onClick={() => updateHour(1)} whileTap={{ scale: 0.9 }}>
            <ChevronUp size={16} />
          </motion.button>
          <div className="time-picker-value">
            <motion.span
              key={display12h()}
              initial={{ y: -8, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.15 }}
            >
              {display12h()}
            </motion.span>
          </div>
          <motion.button className="time-picker-btn" onClick={() => updateHour(-1)} whileTap={{ scale: 0.9 }}>
            <ChevronDown size={16} />
          </motion.button>
        </div>

        <span className="time-picker-sep">:</span>

        {/* Minutos */}
        <div className="time-picker-col">
          <motion.button className="time-picker-btn" onClick={() => updateMinute(1)} whileTap={{ scale: 0.9 }}>
            <ChevronUp size={16} />
          </motion.button>
          <div className="time-picker-value">
            <motion.span
              key={minutes}
              initial={{ y: -8, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.15 }}
            >
              {String(minutes).padStart(2, '0')}
            </motion.span>
          </div>
          <motion.button className="time-picker-btn" onClick={() => updateMinute(-1)} whileTap={{ scale: 0.9 }}>
            <ChevronDown size={16} />
          </motion.button>
        </div>

        {/* AM/PM */}
        <div className="time-picker-col" style={{ marginLeft: '4px' }}>
          <motion.button
            onClick={toggleAmPm}
            whileTap={{ scale: 0.9 }}
            style={{
              background: 'var(--color-primary)',
              color: 'white',
              border: 'none',
              borderRadius: '12px',
              padding: '10px 14px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontWeight: 800,
              fontSize: '0.9rem',
              letterSpacing: '0.05em',
            }}
          >
            {ampm}
          </motion.button>
        </div>
      </div>
    </div>
  );
}
