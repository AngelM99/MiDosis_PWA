import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Download, Upload, Bell, BellOff, Trash2, Info, ChevronRight, BellRing } from 'lucide-react';
import { exportarDatos, importarDatos } from '../db/database';
import { useNotifications } from '../hooks/useNotifications';
import { localDateStr } from '../utils/dateUtils';
import { getAvisoPrevio, setAvisoPrevio } from '../utils/preferences';

export default function Settings() {
  const { permiso, solicitarPermiso, soportado, pushEstado, activarPush, desactivarPush, probarPush } = useNotifications();
  const [pushBusy, setPushBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState(null);
  const [testando, setTestando] = useState(false);
  const [avisoPrevio, setAvisoPrevioState] = useState(getAvisoPrevio);
  const fileRef = useRef(null);

  const toggleAvisoPrevio = () => {
    const nuevo = !avisoPrevio;
    setAvisoPrevioState(nuevo);
    setAvisoPrevio(nuevo);
    showMsg(nuevo ? '⏰ Te avisaremos 5 minutos antes de cada toma' : 'Solo te avisaremos a la hora exacta');
  };

  const showMsg = (text, tipo = 'success') => {
    setMessage({ text, tipo });
    setTimeout(() => setMessage(null), 4000);
  };

  // ── Alertas en la nube (Web Push) ──
  const handleActivarPush = async () => {
    setPushBusy(true);
    try {
      await activarPush();
      showMsg('✅ Alertas en la nube activadas');
    } catch (e) {
      showMsg('❌ ' + e.message, 'error');
    } finally {
      setPushBusy(false);
    }
  };

  const handleProbarPush = async () => {
    setPushBusy(true);
    try {
      await probarPush();
      showMsg('📨 Enviada desde la nube — llegará en unos segundos. Prueba cerrando la app.');
    } catch (e) {
      showMsg('❌ ' + e.message, 'error');
    } finally {
      setPushBusy(false);
    }
  };

  const handleDesactivarPush = async () => {
    setPushBusy(true);
    try {
      await desactivarPush();
      showMsg('Alertas en la nube desactivadas');
    } catch (e) {
      showMsg('❌ ' + e.message, 'error');
    } finally {
      setPushBusy(false);
    }
  };

  // ── Prueba de notificación inmediata ──
  const handleTestNotif = async () => {
    if (permiso !== 'granted') {
      showMsg('❌ Primero activa los permisos de notificación', 'error');
      return;
    }
    setTestando(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      if (!reg?.active) {
        showMsg('❌ El Service Worker no está activo. Recarga la app.', 'error');
        return;
      }
      reg.active.postMessage({
        type: 'SHOW_NOW',
        payload: {
          id: `test-${Date.now()}`,
          title: '✅ MiDosis funciona',
          body: 'Las notificaciones están correctamente configuradas 🎉',
          icon: '/icons/icon-192.png',
        },
      });
      showMsg('📨 Notificación enviada — deberías verla en el centro de notificaciones');
    } catch (e) {
      showMsg('❌ Error: ' + e.message, 'error');
    } finally {
      setTestando(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const data = await exportarDatos();
      const json = JSON.stringify(data, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `midosis-backup-${localDateStr()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showMsg('✅ Datos exportados correctamente');
    } catch (err) {
      showMsg('❌ Error al exportar: ' + err.message, 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleImport = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setImporting(true);
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data.recetas || !data.version) throw new Error('Archivo inválido');
      await importarDatos(data);
      showMsg('✅ Datos importados correctamente. Recarga la app.');
    } catch (err) {
      showMsg('❌ Error al importar: ' + err.message, 'error');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const SettingRow = ({ icon: Icon, label, desc, action, danger = false, accent = false }) => (
    <motion.div
      onClick={action}
      whileTap={{ scale: 0.98 }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '16px',
        background: accent ? 'rgba(108,99,255,0.1)' : 'var(--bg-card)',
        borderRadius: 'var(--radius-md)',
        cursor: 'pointer',
        border: `1px solid ${accent ? 'rgba(108,99,255,0.3)' : danger ? 'rgba(239,68,68,0.2)' : 'var(--border-subtle)'}`,
        marginBottom: 10,
      }}
    >
      <div style={{
        width: 42, height: 42,
        borderRadius: 13,
        background: danger ? 'rgba(239,68,68,0.12)' : accent ? 'rgba(108,99,255,0.18)' : 'rgba(108,99,255,0.12)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexShrink: 0,
      }}>
        <Icon size={20} color={danger ? 'var(--color-missed)' : 'var(--color-primary-light)'} />
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 700, fontSize: '0.95rem', color: danger ? 'var(--color-missed)' : 'var(--text-primary)' }}>{label}</div>
        {desc && <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>{desc}</div>}
      </div>
      <ChevronRight size={16} color="var(--text-muted)" />
    </motion.div>
  );

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: '1.6rem', fontWeight: 900 }}>Ajustes ⚙️</h1>
        <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: 2 }}>Gestiona tu app y tus datos</p>
      </div>

      {/* Toast message */}
      <AnimatePresence>
        {message && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            style={{
              background: message.tipo === 'error' ? 'rgba(239,68,68,0.15)' : 'rgba(34,197,94,0.15)',
              border: `1px solid ${message.tipo === 'error' ? 'rgba(239,68,68,0.3)' : 'rgba(34,197,94,0.3)'}`,
              borderRadius: 'var(--radius-md)',
              padding: '12px 16px',
              fontSize: '0.88rem',
              fontWeight: 600,
              marginBottom: 16,
            }}
          >
            {message.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── NOTIFICACIONES ─── */}
      <div style={{ marginBottom: 24 }}>
        <p className="section-title" style={{ marginBottom: 10 }}>Notificaciones</p>

        {!soportado ? (
          /* iOS sin PWA */
          <div style={{ padding: 16, background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.2)', borderRadius: 'var(--radius-md)' }}>
            <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--color-upcoming)', marginBottom: 6 }}>📱 iOS — Instala MiDosis</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.6 }}>
              Para recibir notificaciones en iPhone/iPad:<br />
              1. Abre MiDosis en <strong>Safari</strong><br />
              2. Toca el ícono <strong>Compartir</strong> (cuadro con flecha ↑)<br />
              3. Selecciona <strong>"Agregar a pantalla de inicio"</strong><br />
              4. Abre MiDosis desde el ícono instalado<br />
              5. Acepta los permisos de notificación
            </div>
          </div>
        ) : permiso === 'granted' ? (
          /* Permiso concedido */
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 16, background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)', borderRadius: 'var(--radius-md)', marginBottom: 10 }}>
              <Bell size={20} color="var(--color-taken)" />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--color-taken)' }}>✅ Notificaciones activas</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Recibirás alertas aunque estés en otra pestaña
                </div>
              </div>
            </div>

            {/* Botón de prueba */}
            <motion.button
              onClick={handleTestNotif}
              disabled={testando}
              whileTap={{ scale: 0.96 }}
              style={{
                width: '100%',
                padding: '14px',
                background: 'linear-gradient(135deg, rgba(108,99,255,0.15), rgba(168,85,247,0.15))',
                border: '1px solid rgba(108,99,255,0.3)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--color-primary-light)',
                fontFamily: 'inherit',
                fontWeight: 700,
                fontSize: '0.9rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                marginBottom: 10,
              }}
            >
              <BellRing size={18} />
              {testando ? 'Enviando...' : '🔔 Probar notificación ahora'}
            </motion.button>

            {/* Aviso 5 minutos antes (opcional) */}
            <div
              onClick={toggleAvisoPrevio}
              style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 16, marginBottom: 10, background: 'var(--bg-card)', border: `1px solid ${avisoPrevio ? 'rgba(108,99,255,0.35)' : 'var(--border-subtle)'}`, borderRadius: 'var(--radius-md)', cursor: 'pointer' }}
            >
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>⏰ Notificar 5 minutos antes</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2, lineHeight: 1.5 }}>
                  {avisoPrevio
                    ? 'Recibirás un aviso 5 min antes y otro a la hora exacta de cada medicamento'
                    : 'Desactivado: recibirás solo una alerta a la hora exacta de cada medicamento'}
                </div>
              </div>
              <div style={{ width: 46, height: 26, borderRadius: 13, background: avisoPrevio ? 'var(--color-primary)' : 'rgba(255,255,255,0.15)', position: 'relative', transition: 'background 0.2s', flexShrink: 0 }}>
                <div style={{ position: 'absolute', top: 3, left: avisoPrevio ? 23 : 3, width: 20, height: 20, borderRadius: '50%', background: 'white', transition: 'left 0.2s' }} />
              </div>
            </div>

            {/* ── Alertas en la nube (funcionan con la app cerrada) ── */}
            {pushEstado !== 'sin-config' && (
              <div style={{ padding: 14, marginBottom: 10, background: pushEstado === 'activo' ? 'rgba(34,197,94,0.06)' : 'rgba(108,99,255,0.08)', border: `1px solid ${pushEstado === 'activo' ? 'rgba(34,197,94,0.2)' : 'rgba(108,99,255,0.25)'}`, borderRadius: 'var(--radius-md)' }}>
                <div style={{ fontWeight: 700, fontSize: '0.9rem', marginBottom: 4, color: pushEstado === 'activo' ? 'var(--color-taken)' : 'var(--text-primary)' }}>
                  {pushEstado === 'activo' ? '☁️ Alertas en la nube activas' : '☁️ Alertas con la app cerrada'}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.6, marginBottom: 10 }}>
                  {pushEstado === 'activo'
                    ? 'Recibirás tus recordatorios aunque la app esté cerrada. Abre la app de vez en cuando para renovar los próximos 14 días.'
                    : pushEstado === 'no-soportado'
                      ? 'Para activarlas en iPhone, instala MiDosis en la pantalla de inicio (Safari → Compartir → Agregar a pantalla de inicio) y ábrela desde ahí.'
                      : 'Activa esta opción para que los recordatorios lleguen aunque cierres la app.'}
                </div>

                {pushEstado === 'inactivo' && (
                  <motion.button
                    onClick={handleActivarPush}
                    disabled={pushBusy}
                    whileTap={{ scale: 0.96 }}
                    style={{ width: '100%', padding: 12, background: 'var(--color-primary)', color: 'white', border: 'none', borderRadius: 12, fontFamily: 'inherit', fontWeight: 800, fontSize: '0.88rem', cursor: 'pointer' }}
                  >
                    {pushBusy ? 'Activando...' : 'Activar alertas en la nube'}
                  </motion.button>
                )}

                {pushEstado === 'activo' && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <motion.button
                      onClick={handleProbarPush}
                      disabled={pushBusy}
                      whileTap={{ scale: 0.96 }}
                      style={{ flex: 1, padding: 12, background: 'rgba(108,99,255,0.15)', color: 'var(--color-primary-light)', border: '1px solid rgba(108,99,255,0.3)', borderRadius: 12, fontFamily: 'inherit', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}
                    >
                      {pushBusy ? 'Enviando...' : '☁️ Probar desde la nube'}
                    </motion.button>
                    <motion.button
                      onClick={handleDesactivarPush}
                      disabled={pushBusy}
                      whileTap={{ scale: 0.96 }}
                      style={{ padding: '12px 14px', background: 'rgba(255,255,255,0.06)', color: 'var(--text-muted)', border: '1px solid var(--border-subtle)', borderRadius: 12, fontFamily: 'inherit', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}
                    >
                      Desactivar
                    </motion.button>
                  </div>
                )}
              </div>
            )}

            {/* Instrucciones adicionales */}
            <div style={{ padding: '12px 14px', background: 'rgba(255,255,255,0.04)', borderRadius: 12, fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.7 }}>
              <strong style={{ color: 'var(--text-secondary)' }}>¿Cómo funciona?</strong><br />
              • La notificación aparece en el centro de notificaciones del SO<br />
              {pushEstado === 'activo' ? (
                <>• Con alertas en la nube activas, recibirás tus avisos en iPhone aunque cierres la app o bloquees la pantalla<br /></>
              ) : (
                <>• Sin alertas en la nube, en iPhone iOS suspende la app en segundo plano y los avisos solo funcionan con la app abierta<br /></>
              )}
              • En iOS: instala como PWA desde Safari (Compartir → Agregar a pantalla de inicio)
            </div>
          </div>
        ) : permiso === 'denied' ? (
          /* Bloqueado */
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 16, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 'var(--radius-md)', marginBottom: 12 }}>
              <BellOff size={20} color="var(--color-missed)" />
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--color-missed)' }}>⛔ Notificaciones bloqueadas</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>Desbloqueadas manualmente en la configuración del navegador</div>
              </div>
            </div>
            <div style={{ padding: '12px 14px', background: 'rgba(255,255,255,0.04)', borderRadius: 12, fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.7 }}>
              <strong style={{ color: 'var(--text-secondary)' }}>Cómo desbloquear en Chrome:</strong><br />
              1. Clic en el ícono 🔒 o ⚠ en la barra de direcciones<br />
              2. Busca "Notificaciones" y cámbialo a "Permitir"<br />
              3. Recarga la página<br /><br />
              <strong style={{ color: 'var(--text-secondary)' }}>En Firefox:</strong><br />
              1. Clic en el escudo 🛡 en la barra de dirección<br />
              2. Permisos → Notificaciones → Permitir
            </div>
          </div>
        ) : (
          /* Sin respuesta aún */
          <SettingRow
            icon={Bell}
            label="Activar Recordatorios"
            desc="Recibe alertas incluso si estás en otra pestaña"
            action={solicitarPermiso}
            accent
          />
        )}
      </div>

      {/* ─── DATOS ─── */}
      <div style={{ marginBottom: 24 }}>
        <p className="section-title" style={{ marginBottom: 10 }}>Datos</p>
        <SettingRow
          icon={Download}
          label={exporting ? 'Exportando...' : 'Exportar mis datos'}
          desc="Descarga un backup JSON de todas tus recetas"
          action={handleExport}
        />
        <input type="file" accept=".json" ref={fileRef} style={{ display: 'none' }} onChange={handleImport} />
        <SettingRow
          icon={Upload}
          label={importing ? 'Importando...' : 'Importar datos'}
          desc="Restaura un backup JSON. Reemplaza los datos actuales"
          action={() => fileRef.current?.click()}
        />
      </div>

      {/* ─── INFO ─── */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-lg)', padding: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
          <div style={{ fontSize: 36 }}>💊</div>
          <div>
            <div style={{ fontWeight: 800, fontSize: '1.1rem', background: 'linear-gradient(135deg, var(--color-primary-light), var(--color-accent))', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' }}>MiDosis</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>v1.0.0 · PWA</div>
          </div>
        </div>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.6 }}>
          Tus recetas e historial se guardan localmente en tu dispositivo. Si activas las alertas en la nube, solo se sincronizan los horarios de recordatorio para enviarte notificaciones push.
        </p>
      </div>
    </div>
  );
}
