import { motion } from 'framer-motion';
import { getColorHex } from './ChipSelector';

export default function PillTabs({ tabs, activeTab, onChange }) {
  return (
    <div className="pill-tabs">
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        const colorHex = tab.color ? getColorHex(tab.color) : null;
        
        return (
          <motion.button
            key={tab.id}
            className={`pill-tab ${isActive ? 'active' : ''}`}
            style={isActive && colorHex ? {
              background: colorHex,
              borderColor: 'transparent',
              '--tab-color': colorHex,
              boxShadow: `0 4px 12px ${colorHex}50`,
            } : {}}
            onClick={() => onChange(tab.id)}
            whileTap={{ scale: 0.93 }}
            layout
          >
            {tab.icon && <span>{tab.icon} </span>}
            {tab.label}
            {tab.count !== undefined && tab.count > 0 && (
              <span style={{
                background: isActive ? 'rgba(255,255,255,0.25)' : 'var(--bg-elevated)',
                borderRadius: '9999px',
                padding: '1px 6px',
                fontSize: '0.7rem',
                fontWeight: 700,
                marginLeft: 4,
              }}>
                {tab.count}
              </span>
            )}
          </motion.button>
        );
      })}
    </div>
  );
}
