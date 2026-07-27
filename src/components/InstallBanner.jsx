import { motion, AnimatePresence } from 'framer-motion';
import { Smartphone, X } from 'lucide-react';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { useState } from 'react';

export default function InstallBanner() {
  const { isInstallable, promptInstall } = useInstallPrompt();
  const [dismissed, setDismissed] = useState(false);

  if (!isInstallable || dismissed) return null;

  return (
    <AnimatePresence>
      <motion.div
        className="install-banner"
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -16, height: 0 }}
        transition={{ type: 'spring', damping: 20, stiffness: 300 }}
      >
        <span className="install-banner-icon">📲</span>
        <div className="install-banner-body">
          <div className="install-banner-title">Instalar MiDosis</div>
          <div className="install-banner-desc">Úsala como app nativa en tu teléfono</div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <motion.button
            onClick={promptInstall}
            whileTap={{ scale: 0.92 }}
            style={{
              background: 'var(--color-primary)',
              color: 'white',
              border: 'none',
              borderRadius: 10,
              padding: '8px 14px',
              fontFamily: 'inherit',
              fontWeight: 700,
              fontSize: '0.8rem',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            Instalar
          </motion.button>
          <motion.button
            onClick={() => setDismissed(true)}
            whileTap={{ scale: 0.92 }}
            style={{
              background: 'rgba(255,255,255,0.08)',
              color: 'var(--text-muted)',
              border: 'none',
              borderRadius: 10,
              width: 34,
              height: 34,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={14} />
          </motion.button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
