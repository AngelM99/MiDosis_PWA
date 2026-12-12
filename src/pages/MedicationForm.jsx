import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Check, Plus } from 'lucide-react';
import { ChipSelector, FRECUENCIAS } from '../components/ChipSelector';
import TimePicker from '../components/TimePicker';
import { medicamentosDB, recetasDB } from '../db/database';
import { calcularHorarios, frecuenciaLabel } from '../utils/scheduleUtils';
import { localDateStr } from '../utils/dateUtils';
import { useLiveQuery } from 'dexie-react-hooks';

// Opciones de duración del tratamiento
const DURACIONES = [
  { id: 'indefinido', label: '∞ Sin límite' },
  { id: '5',          label: '5 días' },
  { id: '7',          label: '7 días' },
  { id: '14',         label: '14 días (2 sem)' },
  { id: '21',         label: '3 semanas' },
  { id: '28',         label: '4 semanas' },
  { id: '30',         label: '30 días' },
  { id: 'diasSemana', label: 'Días específicos' },
];

// Días de la semana (JS: 0=domingo … 6=sábado)
const DIAS_SEMANA_OPS = [
  { id: 1, label: 'LUN' },
  { id: 2, label: 'MAR' },
  { id: 3, label: 'MIÉ' },
  { id: 4, label: 'JUE' },
  { id: 5, label: 'VIE' },
  { id: 6, label: 'SÁB' },
  { id: 0, label: 'DOM' },
];

export default function MedicationForm() {
  const { recetaId } = useParams();
  const navigate = useNavigate();
  // useNotifications solo para permiso — la programación la maneja App.jsx globalmente

  const receta = useLiveQuery(() => recetasDB.getById(Number(recetaId)), [recetaId]);

  const [nombre, setNombre] = useState('');
  const [dosis, setDosis] = useState('');
  const [frecuencia, setFrecuencia] = useState('1xdia');
  const [horaInicio, setHoraInicio] = useState(() => {
    const h = new Date().getHours();
    const m = Math.round(new Date().getMinutes() / 5) * 5 % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  });
  const [intervaloHoras, setIntervaloHoras] = useState(6);
  // Hora tope opcional (solo 'personalizado'): ej. crema solar cada 3h hasta las 16:00
  const [usarHoraFin, setUsarHoraFin] = useState(false);
  const [horaFin, setHoraFin] = useState('16:00');

  // Duración del tratamiento
  const [duracion, setDuracion] = useState('indefinido');
  const [diasSemana, setDiasSemanaSel] = useState([]);
  // Fecha de inicio: el usuario puede cambiarla si ya empezó antes
  const [fechaInicio, setFechaInicio] = useState(() => localDateStr());
  // Fecha de fin opcional (para tratamientos con días específicos que tienen plazo)
  const [usarFechaFin, setUsarFechaFin] = useState(false);
  const [fechaFin, setFechaFin] = useState('');

  const [guardando, setGuardando] = useState(false);
  const [guardadoOk, setGuardadoOk] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const horaFinEfectiva = frecuencia === 'personalizado' && usarHoraFin ? horaFin : null;
  const horaFinInvalida = !!horaFinEfectiva && horaFinEfectiva < horaInicio; // 'HH:MM' compara bien como texto
  const horariosPrev = calcularHorarios(horaInicio, frecuencia, intervaloHoras, horaFinEfectiva);
  const frecLabel = frecuenciaLabel(frecuencia, intervaloHoras, horaFinEfectiva);

  // Calcular totalDias desde el id de duración
  const getTotalDias = () => {
    if (duracion === 'indefinido' || duracion === 'diasSemana') return null;
    return parseInt(duracion, 10); // 5, 7, 14, 21, 28, 30
  };

  // Toggle día de semana
  const toggleDia = (diaId) => {
    setDiasSemanaSel(prev =>
      prev.includes(diaId) ? prev.filter(d => d !== diaId) : [...prev, diaId]
    );
  };

  // Construye el objeto a guardar (compartido por ambos botones)
  const construirMedicamento = () => ({
    recetaId: Number(recetaId),
    nombre: nombre.trim(),
    dosis: dosis.trim(),
    frecuencia,
    horaInicio,
    horarios: calcularHorarios(horaInicio, frecuencia, intervaloHoras, horaFinEfectiva),
    intervaloHoras: frecuencia === 'personalizado' ? intervaloHoras : null,
    horaFin: horaFinEfectiva,
    duracion: duracion === 'indefinido' ? 'indefinido' : duracion === 'diasSemana' ? 'diasSemana' : 'dias',
    totalDias: getTotalDias(),
    diasSemana: duracion === 'diasSemana' ? diasSemana : null,
    fechaInicio,
    fechaFin: (duracion === 'diasSemana' && usarFechaFin && fechaFin) ? fechaFin : null,
  });

  const handleGuardar = async () => {
    if (!nombre.trim() || !dosis.trim() || horaFinInvalida) return;
    if (duracion === 'diasSemana' && diasSemana.length === 0) return;
    setGuardando(true);
    try {
      await medicamentosDB.create(construirMedicamento());
      // Las notificaciones las reprograma el motor global de App.jsx
      // (observa la base de datos con useLiveQuery).

      // Feedback visual rápido y navegar al inicio
      setGuardadoOk(true);
      setTimeout(() => {
        navigate('/', { replace: false });
      }, 800);
    } catch (err) {
      console.error(err);
      setGuardando(false);
    }
  };

  // UI: botón guardar agregar otro
  const handleGuardarYOtro = async () => {
    if (!nombre.trim() || !dosis.trim() || horaFinInvalida) return;
    if (duracion === 'diasSemana' && diasSemana.length === 0) return;
    setGuardando(true);
    try {
      await medicamentosDB.create(construirMedicamento());

      // Reset del form para agregar otro
      setNombre('');
      setDosis('');
      setFrecuencia('1xdia');
      setUsarHoraFin(false);
      setDuracion('indefinido');
      setDiasSemanaSel([]);
      setUsarFechaFin(false);
      setFechaFin('');
      
      // Mostrar feedback
      setToastMessage('✅ Medicamento guardado');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setTimeout(() => setToastMessage(''), 3000);
    } catch (err) {
      console.error(err);
    } finally {
      setGuardando(false);
    }
  };

  // Estado de éxito
  if (guardadoOk) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', textAlign: 'center', gap: 12 }}
      >
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', damping: 12, stiffness: 300, delay: 0.1 }}
          style={{ width: 80, height: 80, borderRadius: 24, background: 'rgba(34,197,94,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 40 }}
        >
          ✅
        </motion.div>
        <h3 style={{ fontWeight: 800, fontSize: '1.2rem' }}>¡Medicamento guardado!</h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Volviendo al inicio...</p>
      </motion.div>
    );
  }

  return (
    <div>
      {/* Toast de guardado */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            style={{
              position: 'fixed',
              top: 80,
              left: '50%',
              transform: 'translateX(-50%)',
              background: 'rgba(34,197,94,0.95)',
              color: 'white',
              padding: '12px 24px',
              borderRadius: 30,
              fontWeight: 700,
              fontSize: '0.9rem',
              zIndex: 1000,
              boxShadow: '0 4px 12px rgba(0,0,0,0.2)'
            }}
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
        <motion.button
          onClick={() => navigate(-1)}
          whileTap={{ scale: 0.9 }}
          style={{ background: 'rgba(255,255,255,0.08)', border: 'none', borderRadius: 12, width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-secondary)' }}
        >
          <ArrowLeft size={18} />
        </motion.button>
        <div>
          <h2 style={{ fontSize: '1.2rem', fontWeight: 800 }}>Nuevo Medicamento</h2>
          {receta && <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{receta.nombre}</p>}
        </div>
      </div>

      {/* Nombre */}
      <div className="form-group">
        <label className="form-label">Nombre del medicamento</label>
        <input
          className="form-input"
          placeholder="Ej: Metformina, Losartán, Amoxicilina..."
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          autoFocus
        />
      </div>

      {/* Dosis */}
      <div className="form-group">
        <label className="form-label">Dosis</label>
        <input
          className="form-input"
          placeholder="Ej: 500mg, 1 tableta, 2 cápsulas, 10ml..."
          value={dosis}
          onChange={(e) => setDosis(e.target.value)}
        />
      </div>

      {/* Frecuencia */}
      <div className="form-group">
        <label className="form-label">¿Cada cuánto?</label>
        <ChipSelector options={FRECUENCIAS} value={frecuencia} onChange={setFrecuencia} />
      </div>

      {/* Intervalo personalizado */}
      <AnimatePresence>
        {frecuencia === 'personalizado' && (
          <motion.div
            className="form-group"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
          >
            <label className="form-label">Intervalo en horas</label>
            <div style={{ display: 'flex', gap: 8 }}>
              {[1, 2, 3, 4, 5, 6].map((h) => (
                <motion.button
                  key={h}
                  className={`chip ${intervaloHoras === h ? 'selected' : ''}`}
                  onClick={() => setIntervaloHoras(h)}
                  whileTap={{ scale: 0.92 }}
                >
                  {h}h
                </motion.button>
              ))}
            </div>

            {/* Hora tope opcional */}
            <div
              onClick={() => setUsarHoraFin(v => !v)}
              style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', padding: '14px 0 4px' }}
            >
              <div style={{
                width: 22, height: 22, borderRadius: 6,
                border: `2px solid ${usarHoraFin ? 'var(--color-primary)' : 'var(--border-medium)'}`,
                background: usarHoraFin ? 'var(--color-primary)' : 'transparent',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'all 0.2s', flexShrink: 0,
              }}>
                {usarHoraFin && <span style={{ color: 'white', fontSize: 13, fontWeight: 900 }}>✓</span>}
              </div>
              <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                ¿Tiene hora tope? (ej: crema solar hasta las 4 PM)
              </span>
            </div>

            <AnimatePresence>
              {usarHoraFin && (
                <motion.div
                  style={{ background: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', padding: 20, marginTop: 8 }}
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                >
                  <TimePicker value={horaFin} onChange={setHoraFin} label="Hora tope (última toma)" />
                  {horaFinInvalida && (
                    <p style={{ fontSize: '0.75rem', color: 'var(--color-missed)', marginTop: 10, textAlign: 'center' }}>
                      La hora tope debe ser posterior a la hora de primera toma
                    </p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Time Picker */}
      <div className="form-group" style={{ background: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', padding: 20 }}>
        <TimePicker value={horaInicio} onChange={setHoraInicio} />
      </div>

      {/* ============================================
          DURACIÓN DEL TRATAMIENTO (nuevo)
          ============================================ */}
      <div className="form-group">
        <label className="form-label">¿Cuántos días lo tomas?</label>
        <div className="chip-group">
          {DURACIONES.map((op) => (
            <motion.button
              key={op.id}
              className={`chip ${duracion === op.id ? 'selected' : ''}`}
              onClick={() => setDuracion(op.id)}
              whileTap={{ scale: 0.92 }}
            >
              {op.label}
            </motion.button>
          ))}
        </div>
      </div>

      {/* Días de la semana (si se eligió diasSemana) */}
      <AnimatePresence>
        {duracion === 'diasSemana' && (
          <motion.div
            className="form-group"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
          >
            <label className="form-label">Selecciona los días</label>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {DIAS_SEMANA_OPS.map((dia) => (
                <motion.button
                  key={dia.id}
                  className={`chip ${diasSemana.includes(dia.id) ? 'selected' : ''}`}
                  onClick={() => toggleDia(dia.id)}
                  whileTap={{ scale: 0.9 }}
                  style={{ minWidth: 52, justifyContent: 'center' }}
                >
                  {dia.label}
                </motion.button>
              ))}
            </div>
            {diasSemana.length === 0 && (
              <p style={{ fontSize: '0.75rem', color: 'var(--color-missed)', marginTop: 6 }}>
                Selecciona al menos un día
              </p>
            )}

            {/* ── Fecha de fin opcional para días específicos ── */}
            <div style={{ marginTop: 16 }}>
              <div
                onClick={() => { setUsarFechaFin(v => !v); if (usarFechaFin) setFechaFin(''); }}
                style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', padding: '10px 0' }}
              >
                <div style={{
                  width: 22, height: 22, borderRadius: 6,
                  border: `2px solid ${usarFechaFin ? 'var(--color-primary)' : 'var(--border-medium)'}`,
                  background: usarFechaFin ? 'var(--color-primary)' : 'transparent',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'all 0.2s',
                  flexShrink: 0,
                }}>
                  {usarFechaFin && <span style={{ color: 'white', fontSize: 13, fontWeight: 900 }}>✓</span>}
                </div>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                  ¿Tiene fecha de fin? (ej: 4 semanas)
                </span>
              </div>

              <AnimatePresence>
                {usarFechaFin && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                  >
                    <label className="form-label" style={{ marginTop: 8 }}>Último día de toma</label>
                    <input
                      type="date"
                      className="form-input"
                      value={fechaFin}
                      min={fechaInicio}
                      onChange={(e) => setFechaFin(e.target.value)}
                    />
                    {fechaFin && (
                      <div style={{ marginTop: 8, fontSize: '0.82rem', color: 'var(--text-secondary)', background: 'rgba(108,99,255,0.08)', borderRadius: 10, padding: '8px 12px', border: '1px solid rgba(108,99,255,0.2)' }}>
                        El tratamiento termina el{' '}
                        <strong style={{ color: 'var(--color-primary-light)' }}>
                          {new Date(fechaFin + 'T00:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}
                        </strong>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Date picker: fecha de inicio (solo cuando el tratamiento tiene días fijos o seleccionados) */}
      <AnimatePresence>
        {['5', '7', '14', '21', '28', '30', 'diasSemana'].includes(duracion) && (
          <motion.div
            className="form-group"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
          >
            <label className="form-label">¿Cuándo empezaste a tomarlo?</label>
            <input
              type="date"
              className="form-input"
              value={fechaInicio}
              onChange={(e) => setFechaInicio(e.target.value)}
            />
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 6 }}>
              Por defecto es hoy. Cambia si ya empezaste este tratamiento antes.
            </p>
            {fechaInicio && (
              <div style={{ marginTop: 8, fontSize: '0.82rem', color: 'var(--text-secondary)', background: 'rgba(108,99,255,0.08)', borderRadius: 10, padding: '8px 12px', border: '1px solid rgba(108,99,255,0.2)' }}>
                <span style={{ fontWeight: 700, color: 'var(--color-primary-light)' }}>📅 Inicio:</span>{' '}
                {new Date(fechaInicio + 'T00:00:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}
                
                {duracion !== 'diasSemana' && (
                  <>
                    <span style={{ marginLeft: 8 }}>·</span>{' '}
                    <span style={{ fontWeight: 700, color: 'var(--color-primary-light)' }}>Fin:</span>{' '}
                    {(() => {
                      const fin = new Date(fechaInicio + 'T00:00:00');
                      fin.setDate(fin.getDate() + parseInt(duracion, 10) - 1);
                      return fin.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });
                    })()}
                  </>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Preview de horarios */}
      {horariosPrev.length > 0 && (
        <div className="form-group">
          <label className="form-label">Tus horarios de hoy</label>
          <div style={{ background: 'var(--bg-card)', borderRadius: 'var(--radius-md)', padding: '12px 16px' }}>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 8 }}>
              📅 {frecLabel}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {horariosPrev.map((h) => (
                <span key={h} style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '6px 12px', fontSize: '0.9rem', fontWeight: 700, color: 'var(--color-primary-light)' }}>
                  ⏰ {h}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Botones */}
      <motion.button
        className="btn btn-primary"
        onClick={handleGuardar}
        disabled={!nombre.trim() || !dosis.trim() || guardando || horaFinInvalida || (duracion === 'diasSemana' && diasSemana.length === 0)}
        whileTap={{ scale: 0.96 }}
        style={{ marginBottom: 10 }}
      >
        <Check size={18} />
        {guardando ? 'Guardando...' : 'Guardar e ir al inicio'}
      </motion.button>

      <motion.button
        className="btn btn-ghost w-full"
        onClick={handleGuardarYOtro}
        disabled={!nombre.trim() || !dosis.trim() || guardando || horaFinInvalida || (duracion === 'diasSemana' && diasSemana.length === 0)}
        whileTap={{ scale: 0.96 }}
        style={{ marginBottom: 10 }}
      >
        <Plus size={16} />
        Guardar y agregar otro
      </motion.button>

      <button className="btn btn-ghost w-full" onClick={() => navigate(-1)} style={{ opacity: 0.6 }}>
        Cancelar
      </button>
    </div>
  );
}
