import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Check } from 'lucide-react';
import { ChipSelector, FRECUENCIAS } from '../components/ChipSelector';
import TimePicker from '../components/TimePicker';
import { medicamentosDB, recetasDB } from '../db/database';
import { calcularHorarios, frecuenciaLabel } from '../utils/scheduleUtils';
import { useNotifications } from '../hooks/useNotifications';
import { useLiveQuery } from 'dexie-react-hooks';

export default function MedicationForm() {
  const { recetaId } = useParams();
  const navigate = useNavigate();
  const { programarNotificacion } = useNotifications();

  const receta = useLiveQuery(() => recetasDB.getById(Number(recetaId)), [recetaId]);

  const [nombre, setNombre] = useState('');
  const [dosis, setDosis] = useState('');
  const [frecuencia, setFrecuencia] = useState('1xdia');
  const [horaInicio, setHoraInicio] = useState(() => {
    const h = new Date().getHours();
    const m = Math.round(new Date().getMinutes() / 5) * 5 % 60;
    return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
  });
  const [intervaloHoras, setIntervaloHoras] = useState(6);
  const [guardando, setGuardando] = useState(false);

  const horariosPrev = calcularHorarios(horaInicio, frecuencia, intervaloHoras);
  const frecLabel = frecuenciaLabel(frecuencia, intervaloHoras);

  const handleGuardar = async () => {
    if (!nombre.trim() || !dosis.trim()) return;
    setGuardando(true);
    try {
      const horarios = calcularHorarios(horaInicio, frecuencia, intervaloHoras);
      const med = await medicamentosDB.create({
        recetaId: Number(recetaId),
        nombre: nombre.trim(),
        dosis: dosis.trim(),
        frecuencia,
        horaInicio,
        horarios,
        intervaloHoras: frecuencia === 'personalizado' ? intervaloHoras : null,
      });

      // Programar notificaciones para cada horario
      for (const hora of horarios) {
        await programarNotificacion({
          id: med.id,
          nombre: med.nombre,
          dosis: med.dosis,
          especialidad: receta?.nombre || 'Receta',
          hora,
        });
      }

      navigate(`/recetas/${recetaId}/medicamento/nuevo`);
    } catch (err) {
      console.error(err);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div>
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
          placeholder="Ej: Metformina, Losartán..."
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
          placeholder="Ej: 500mg, 1 tableta, 10ml..."
          value={dosis}
          onChange={(e) => setDosis(e.target.value)}
        />
      </div>

      {/* Frecuencia */}
      <div className="form-group">
        <label className="form-label">Frecuencia</label>
        <ChipSelector
          options={FRECUENCIAS}
          value={frecuencia}
          onChange={setFrecuencia}
        />
      </div>

      {/* Intervalo personalizado */}
      {frecuencia === 'personalizado' && (
        <motion.div
          className="form-group"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
        >
          <label className="form-label">Intervalo en horas</label>
          <div style={{ display: 'flex', gap: 8 }}>
            {[2, 3, 4, 6].map((h) => (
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
        </motion.div>
      )}

      {/* Time Picker */}
      <div className="form-group" style={{ background: 'var(--bg-card)', borderRadius: 'var(--radius-lg)', padding: 20 }}>
        <TimePicker value={horaInicio} onChange={setHoraInicio} />
      </div>

      {/* Preview de horarios */}
      {horariosPrev.length > 0 && (
        <div className="form-group">
          <label className="form-label">Horarios calculados</label>
          <div style={{ background: 'var(--bg-card)', borderRadius: 'var(--radius-md)', padding: '12px 16px' }}>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 8 }}>
              📅 {frecLabel}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {horariosPrev.map((h) => (
                <span
                  key={h}
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '6px 12px',
                    fontSize: '0.9rem',
                    fontWeight: 700,
                    color: 'var(--color-primary-light)',
                  }}
                >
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
        disabled={!nombre.trim() || !dosis.trim() || guardando}
        whileTap={{ scale: 0.96 }}
        style={{ marginBottom: 12 }}
      >
        <Check size={18} />
        {guardando ? 'Guardando...' : 'Guardar Medicamento'}
      </motion.button>

      <button className="btn btn-ghost w-full" onClick={() => navigate(-1)}>
        Cancelar
      </button>
    </div>
  );
}
