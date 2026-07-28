import Dexie from 'dexie';
import { localDateStr } from '../utils/dateUtils';

export const db = new Dexie('MiDosisDB');

// v1: schema original
// v2: agrega duracion, totalDias, diasSemana, fechaInicio a medicamentos
// v3: índice compuesto [medicamentoId+fecha+hora] para queries del historial
db.version(1).stores({
  recetas: '++id, nombre, color, medico, especialidad, createdAt, activa',
  medicamentos: '++id, recetaId, nombre, dosis, frecuencia, horaInicio, horarios, activo, createdAt',
  dosisLog: '++id, medicamentoId, recetaId, fecha, hora, estado, timestamp',
});

db.version(2).stores({
  recetas: '++id, nombre, color, medico, especialidad, createdAt, activa',
  medicamentos: '++id, recetaId, nombre, dosis, frecuencia, horaInicio, horarios, activo, createdAt, duracion, totalDias, diasSemana, fechaInicio',
  dosisLog: '++id, medicamentoId, recetaId, fecha, hora, estado, timestamp',
}).upgrade(() => {
  // Migración transparente
});

db.version(3).stores({
  recetas: '++id, nombre, color, medico, especialidad, createdAt, activa',
  medicamentos: '++id, recetaId, nombre, dosis, frecuencia, horaInicio, horarios, activo, createdAt, duracion, totalDias, diasSemana, fechaInicio',
  // Índice compuesto para buscar por fecha y por medicamentoId+fecha+hora
  dosisLog: '++id, medicamentoId, recetaId, fecha, hora, estado, timestamp, [medicamentoId+fecha+hora]',
}).upgrade(() => {
  // No se necesita transformar datos existentes
});

// ── Helpers para recetas ──────────────────────────────────
export const recetasDB = {
  async getAll() {
    return db.recetas.where('activa').equals(1).toArray();
  },
  async getById(id) {
    return db.recetas.get(id);
  },
  async create(data) {
    const id = await db.recetas.add({ ...data, activa: 1, createdAt: new Date().toISOString() });
    return db.recetas.get(id);
  },
  async update(id, data) {
    await db.recetas.update(id, data);
    return db.recetas.get(id);
  },
  async delete(id) {
    await db.recetas.update(id, { activa: 0 });
    await db.medicamentos.where('recetaId').equals(id).modify({ activo: 0 });
  },
};

// ── Helpers para medicamentos ─────────────────────────────
export const medicamentosDB = {
  async getByReceta(recetaId) {
    return db.medicamentos.where('recetaId').equals(recetaId).filter(m => m.activo === 1).toArray();
  },
  async getAll() {
    return db.medicamentos.where('activo').equals(1).toArray();
  },
  async create(data) {
    const id = await db.medicamentos.add({ ...data, activo: 1, createdAt: new Date().toISOString() });
    return db.medicamentos.get(id);
  },
  async update(id, data) {
    await db.medicamentos.update(id, data);
  },
  async delete(id) {
    await db.medicamentos.update(id, { activo: 0 });
  },
};

// ── Helpers para log de dosis ─────────────────────────────
export const dosisLogDB = {
  async getByFecha(fecha) {
    return db.dosisLog.where('fecha').equals(fecha).toArray();
  },

  /**
   * Marca una dosis como tomada.
   * USA FECHA LOCAL (no UTC) para que las tomas nocturnas
   * se registren en el día correcto del usuario.
   */
  async marcarTomado(medicamentoId, recetaId, hora) {
    // ← CORREGIDO: localDateStr() en vez de .toISOString()
    const fecha = localDateStr();
    const existing = await db.dosisLog
      .where('[medicamentoId+fecha+hora]')
      .equals([medicamentoId, fecha, hora])
      .first();

    if (existing) {
      await db.dosisLog.update(existing.id, { estado: 'tomado', timestamp: Date.now() });
      return existing.id;
    } else {
      return db.dosisLog.add({
        medicamentoId,
        recetaId,
        fecha,      // fecha local del dispositivo
        hora,
        estado: 'tomado',
        timestamp: Date.now(),
      });
    }
  },

  async desmarcar(medicamentoId, hora) {
    // ← CORREGIDO: localDateStr()
    const fecha = localDateStr();
    const existing = await db.dosisLog
      .where('[medicamentoId+fecha+hora]')
      .equals([medicamentoId, fecha, hora])
      .first();
    if (existing) {
      await db.dosisLog.update(existing.id, { estado: 'pendiente', timestamp: Date.now() });
    }
  },

  async getEstado(medicamentoId, hora) {
    // ← CORREGIDO: localDateStr()
    const fecha = localDateStr();
    const log = await db.dosisLog
      .where('[medicamentoId+fecha+hora]')
      .equals([medicamentoId, fecha, hora])
      .first();
    return log?.estado || 'pendiente';
  },

  /**
   * Obtiene el historial de los últimos N días.
   * Útil para la vista de calendario.
   */
  async getHistorial(fechaDesde, fechaHasta) {
    return db.dosisLog
      .where('fecha')
      .between(fechaDesde, fechaHasta, true, true)
      .toArray();
  },
};

// ── Export / Import ───────────────────────────────────────
export async function exportarDatos() {
  const [recetas, medicamentos, dosisLog] = await Promise.all([
    db.recetas.toArray(),
    db.medicamentos.toArray(),
    db.dosisLog.toArray(),
  ]);
  return { recetas, medicamentos, dosisLog, exportadoEn: new Date().toISOString(), version: 3 };
}

export async function importarDatos(jsonData) {
  const { recetas, medicamentos, dosisLog } = jsonData;
  await db.transaction('rw', db.recetas, db.medicamentos, db.dosisLog, async () => {
    await db.recetas.clear();
    await db.medicamentos.clear();
    await db.dosisLog.clear();
    if (recetas?.length) await db.recetas.bulkAdd(recetas);
    if (medicamentos?.length) await db.medicamentos.bulkAdd(medicamentos);
    if (dosisLog?.length) await db.dosisLog.bulkAdd(dosisLog);
  });
}
