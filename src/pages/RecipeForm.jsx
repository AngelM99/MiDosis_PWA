import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, Plus } from 'lucide-react';
import { ColorSelector, getColorHex, getColorBg } from '../components/ChipSelector';
import { recetasDB } from '../db/database';

const PASOS = ['Datos básicos', 'Lista de medicamentos'];

export default function RecipeForm() {
  const navigate = useNavigate();
  const [paso, setPaso] = useState(0);
  const [nombre, setNombre] = useState('');
  const [medico, setMedico] = useState('');
  const [color, setColor] = useState('violet');
  const [guardando, setGuardando] = useState(false);
  const [recetaId, setRecetaId] = useState(null);

  const colorHex = getColorHex(color);

  const handlePaso1 = async () => {
    if (!nombre.trim()) return;
    setGuardando(true);
    try {
      const receta = await recetasDB.create({
        nombre: nombre.trim(),
        medico: medico.trim(),
        color,
        especialidad: nombre.trim(),
      });
      setRecetaId(receta.id);
      setPaso(1);
    } catch (err) {
      console.error(err);
    } finally {
      setGuardando(false);
    }
  };

  const handleFinalizar = () => {
    navigate('/recetas');
  };

  const handleAgregarMedicamento = () => {
    navigate(`/recetas/${recetaId}/medicamento/nuevo`);
  };

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
        <motion.button
          onClick={() => paso === 0 ? navigate(-1) : setPaso(0)}
          whileTap={{ scale: 0.9 }}
          style={{ background: 'rgba(255,255,255,0.08)', border: 'none', borderRadius: 12, width: 40, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-secondary)' }}
        >
          <ArrowLeft size={18} />
        </motion.button>
        <div>
          <h2 style={{ fontSize: '1.2rem', fontWeight: 800 }}>Nueva Receta</h2>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Paso {paso + 1} de 2</p>
        </div>
      </div>

      {/* Step indicator */}
      <div className="steps">
        {PASOS.map((_, i) => (
          <div key={i} className={`step-dot ${i === paso ? 'active' : i < paso ? 'active' : ''}`}
            style={i < paso ? { background: 'var(--color-taken)', width: 24 } : {}}
          />
        ))}
      </div>

      <AnimatePresence mode="wait">
        {/* PASO 0: Nombre + Color */}
        {paso === 0 && (
          <motion.div
            key="paso0"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ type: 'spring', damping: 28, stiffness: 350 }}
          >
            {/* Preview card */}
            <div style={{
              background: `${colorHex}18`,
              border: `1.5px solid ${colorHex}40`,
              borderRadius: 'var(--radius-lg)',
              padding: '20px',
              marginBottom: 24,
              display: 'flex',
              alignItems: 'center',
              gap: 14,
            }}>
              <div style={{ width: 52, height: 52, borderRadius: 16, background: `${colorHex}30`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, border: `2px solid ${colorHex}60` }}>
                🏥
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: '1.05rem', color: nombre || 'var(--text-muted)' }}>
                  {nombre || 'Nombre de la receta'}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                  {medico || 'Dr. / Dra. (opcional)'}
                </div>
              </div>
            </div>

            {/* Nombre */}
            <div className="form-group">
              <label className="form-label">Nombre o especialidad</label>
              <input
                className="form-input"
                placeholder="Ej: Cardiología, Dermatología..."
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                autoFocus
              />
            </div>

            {/* Médico (opcional) */}
            <div className="form-group">
              <label className="form-label">Médico / Doctor <span style={{ color: 'var(--text-muted)', fontWeight: 400, textTransform: 'none' }}>(opcional)</span></label>
              <input
                className="form-input"
                placeholder="Ej: Dr. García López"
                value={medico}
                onChange={(e) => setMedico(e.target.value)}
              />
            </div>

            {/* Color */}
            <div className="form-group">
              <label className="form-label">Color de la receta</label>
              <ColorSelector value={color} onChange={setColor} />
            </div>

            <motion.button
              className="btn btn-primary mt-4"
              onClick={handlePaso1}
              disabled={!nombre.trim() || guardando}
              whileTap={{ scale: 0.96 }}
            >
              {guardando ? 'Guardando...' : 'Continuar'}
              <ArrowRight size={18} />
            </motion.button>
          </motion.div>
        )}

        {/* PASO 1: Medicamentos */}
        {paso === 1 && (
          <motion.div
            key="paso1"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ type: 'spring', damping: 28, stiffness: 350 }}
          >
            <div style={{ marginBottom: 20, textAlign: 'center' }}>
              <div style={{ fontSize: 48, marginBottom: 8 }}>✅</div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 800 }}>¡Receta creada!</h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                Ahora agrega los medicamentos de esta receta
              </p>
            </div>

            <motion.button
              className="btn btn-primary"
              onClick={handleAgregarMedicamento}
              whileTap={{ scale: 0.96 }}
              style={{ marginBottom: 12 }}
            >
              <Plus size={18} />
              Agregar Medicamento
            </motion.button>

            <motion.button
              className="btn btn-ghost w-full"
              onClick={handleFinalizar}
              whileTap={{ scale: 0.96 }}
            >
              Finalizar sin agregar
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
