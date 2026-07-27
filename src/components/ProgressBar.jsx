import { motion } from 'framer-motion';

export default function ProgressBar({ total, done, label }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  
  const getMessage = () => {
    if (pct === 100) return { emoji: '🎉', text: '¡Completaste todas tus tomas de hoy!' };
    if (pct >= 75) return { emoji: '🔥', text: 'Casi completo, ¡sigue así!' };
    if (pct >= 50) return { emoji: '💪', text: 'A la mitad, ¡vas muy bien!' };
    if (pct > 0) return { emoji: '⚡', text: 'Empezando el día, ¡tú puedes!' };
    return { emoji: '💊', text: 'Sin tomas por el momento' };
  };

  const { emoji, text } = getMessage();

  return (
    <div className="progress-container">
      <div className="progress-header">
        <div>
          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Progreso de hoy
          </div>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: 2 }}>
            {emoji} {text}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <motion.div
            style={{ fontSize: '1.8rem', fontWeight: 900, background: 'linear-gradient(135deg, var(--color-primary-light), var(--color-accent))', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' }}
            key={pct}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', damping: 12, stiffness: 300 }}
          >
            {pct}%
          </motion.div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{done}/{total} tomas</div>
        </div>
      </div>
      
      <div className="progress-track">
        <motion.div
          className="progress-fill"
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.8, ease: [0.34, 1.56, 0.64, 1] }}
        />
      </div>
    </div>
  );
}
