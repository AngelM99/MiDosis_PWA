import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './index.css';

// Error Boundary para capturar crashes silenciosos en Safari/iOS
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, info) {
    console.error('[MiDosis] Error en componente:', error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100vh',
          background: '#0F0E1A',
          color: '#F1F0FF',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          textAlign: 'center',
          fontFamily: 'sans-serif',
        }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>💊</div>
          <h2 style={{ marginBottom: 8, fontSize: '1.2rem' }}>Algo salió mal</h2>
          <p style={{ color: '#9B96C8', fontSize: '0.85rem', marginBottom: 24 }}>
            Por favor recarga la página para continuar
          </p>
          <button
            onClick={() => window.location.reload()}
            style={{
              background: '#6C63FF',
              color: 'white',
              border: 'none',
              borderRadius: 14,
              padding: '12px 24px',
              fontSize: '1rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Recargar app
          </button>
          {this.state.error && (
            <pre style={{ marginTop: 24, fontSize: '0.65rem', color: '#5E5A7A', maxWidth: 320, wordBreak: 'break-all', whiteSpace: 'pre-wrap' }}>
              {String(this.state.error)}
            </pre>
          )}
        </div>
      );
    }
    return this.props.children;
  }
}

// Registrar Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' })
      .then((registration) => {
        console.log('[MiDosis] SW registrado:', registration.scope);
      })
      .catch((error) => {
        console.warn('[MiDosis] SW no disponible:', error);
      });
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>
);
