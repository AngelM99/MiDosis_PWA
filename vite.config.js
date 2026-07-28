import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Configuración sin vite-plugin-pwa.
 * Usamos nuestro propio public/sw.js que maneja:
 * - Cache de assets (fetch handler)
 * - Notificaciones con IndexedDB persistence
 * - Registro manual en main.jsx
 * 
 * El manifest PWA está en public/manifest.json
 */
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    watch: { usePolling: true },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    minify: true,
    // Compatibilidad con iOS Safari 14+
    target: ['es2015', 'safari14', 'chrome87', 'firefox78'],
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes('framer-motion')) return 'motion';
          if (id.includes('dexie')) return 'db';
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom') || id.includes('react-router-dom')) return 'vendor';
        },
      },
    },
  },
})
