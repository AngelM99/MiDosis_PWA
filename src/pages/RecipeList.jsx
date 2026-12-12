import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Trash2, Pill, ChevronRight, Edit3 } from 'lucide-react';
import { db, recetasDB, medicamentosDB } from '../db/database';
import { useLiveQuery } from 'dexie-react-hooks';
import { getColorHex, getColorBg } from '../components/ChipSelector';
import { frecuenciaLabel } from '../utils/scheduleUtils';

export default function RecipeList() {
  const navigate = useNavigate();
  const [expandida, setExpandida] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const recetas = useLiveQuery(() => db.recetas.where('activa').equals(1).toArray(), []);
  const medicamentos = useLiveQuery(() => db.medicamentos.where('activo').equals(1).toArray(), []);

  const medsByReceta = (recetaId) =>
    (medicamentos || []).filter((m) => m.recetaId === recetaId);

  const handleDeleteReceta = async (id) => {
    await recetasDB.delete(id);
    setConfirmDelete(null);
    setExpandida(null);
  };

  const handleDeleteMed = async (id) => {
    await medicamentosDB.delete(id);
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 900 }}>Mis Recetas 📋</h1>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: 2 }}>
            {(recetas || []).length} {(recetas || []).length === 1 ? 'receta activa' : 'recetas activas'}
          </p>
        </div>
        <Link to="/recetas/nueva">
          <motion.button
            whileTap={{ scale: 0.9 }}
            style={{
              background: 'linear-gradient(135deg, var(--color-primary), var(--color-accent))',
              border: 'none',
              borderRadius: 14,
              width: 44,
              height: 44,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: 'white',
              boxShadow: '0 4px 16px rgba(108,99,255,0.4)',
            }}
          >
            <Plus size={20} />
          </motion.button>
        </Link>
      </div>

      {/* Empty state */}
      {(recetas || []).length === 0 && (
        <motion.div
          className="empty-state"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
        >
          <div className="empty-state-icon">📋</div>
          <div className="empty-state-title">Sin recetas</div>
          <div className="empty-state-desc">Crea tu primera receta médica para empezar a gestionar tus medicamentos</div>
          <Link to="/recetas/nueva">
            <motion.button className="btn btn-primary" style={{ marginTop: 16 }} whileTap={{ scale: 0.96 }}>
              <Plus size={18} /> Nueva Receta
            </motion.button>
          </Link>
        </motion.div>
      )}

      {/* Lista de recetas */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <AnimatePresence>
          {(recetas || []).map((receta, i) => {
            const meds = medsByReceta(receta.id);
            const colorHex = getColorHex(receta.color);
            const colorBg = getColorBg(receta.color);
            const isExpanded = expandida === receta.id;

            return (
              <motion.div
                key={receta.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ delay: i * 0.06, type: 'spring', damping: 25, stiffness: 350 }}
              >
                {/* Recipe Card */}
                <div className="recipe-card" onClick={() => setExpandida(isExpanded ? null : receta.id)}>
                  <div className="recipe-card-top">
                    <div className="recipe-color-dot" style={{ background: colorBg }}>
                      <span style={{ fontSize: 22 }}>🏥</span>
                    </div>
                    <div style={{ flex: 1 }}>
                      <div className="recipe-card-name">{receta.nombre}</div>
                      <div className="recipe-card-meta">
                        {receta.medico && `${receta.medico} · `}
                        {meds.length} {meds.length === 1 ? 'medicamento' : 'medicamentos'}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {/* Color accent */}
                      <div style={{ width: 12, height: 12, borderRadius: '50%', background: colorHex }} />
                      <motion.div
                        animate={{ rotate: isExpanded ? 90 : 0 }}
                        transition={{ duration: 0.2 }}
                      >
                        <ChevronRight size={18} color="var(--text-muted)" />
                      </motion.div>
                    </div>
                  </div>

                  {/* Medicamentos expandidos */}
                  <AnimatePresence>
                    {isExpanded && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                      >
                        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12, marginTop: 4 }}>
                          {meds.length === 0 ? (
                            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', textAlign: 'center', padding: '8px 0' }}>
                              Sin medicamentos. Agrega uno ↓
                            </p>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                              {meds.map((med) => (
                                <div
                                  key={med.id}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 10,
                                    background: 'rgba(255,255,255,0.04)',
                                    borderRadius: 12,
                                    padding: '10px 12px',
                                  }}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <Pill size={16} color={colorHex} />
                                  <div style={{ flex: 1 }}>
                                    <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{med.nombre}</div>
                                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                      {med.dosis} · {frecuenciaLabel(med.frecuencia, med.intervaloHoras, med.horaFin)}
                                    </div>
                                    <div style={{ fontSize: '0.75rem', color: 'var(--color-primary-light)', marginTop: 2 }}>
                                      {(med.horarios || []).join(' · ')}
                                    </div>
                                  </div>
                                  <button
                                    onClick={() => handleDeleteMed(med.id)}
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-missed)', padding: 4 }}
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Acciones */}
                          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                            <Link
                              to={`/recetas/${receta.id}/medicamento/nuevo`}
                              style={{ flex: 1 }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                className="btn btn-ghost btn-sm w-full"
                                style={{ fontSize: '0.8rem' }}
                              >
                                <Plus size={14} /> Agregar Med.
                              </button>
                            </Link>
                            <button
                              className="btn btn-danger btn-sm"
                              style={{ fontSize: '0.8rem' }}
                              onClick={(e) => { e.stopPropagation(); setConfirmDelete(receta.id); }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Modal confirmación eliminar receta */}
      <AnimatePresence>
        {confirmDelete && (
          <motion.div
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 300, display: 'flex', alignItems: 'flex-end' }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setConfirmDelete(null)}
          >
            <motion.div
              style={{ background: 'var(--bg-card)', borderRadius: '24px 24px 0 0', width: '100%', padding: '24px 20px 40px' }}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ textAlign: 'center', marginBottom: 20 }}>
                <div style={{ fontSize: 40, marginBottom: 8 }}>🗑️</div>
                <h3 style={{ fontWeight: 800, marginBottom: 4 }}>¿Eliminar receta?</h3>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Se eliminarán todos los medicamentos asociados. Esta acción no se puede deshacer.</p>
              </div>
              <button className="btn btn-danger w-full" style={{ marginBottom: 10 }} onClick={() => handleDeleteReceta(confirmDelete)}>
                Sí, eliminar receta
              </button>
              <button className="btn btn-ghost w-full" onClick={() => setConfirmDelete(null)}>
                Cancelar
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
