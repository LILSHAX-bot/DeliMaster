import { pool } from '../../db/pool.js';
import { AppError } from '../../utils/AppError.js';

// Dónde debe consultar el administrador según el organismo (no tienen API pública).
export const FUENTES_OFICIALES = {
  SEC: 'https://www.sec.cl',
  SAG: 'https://www.sag.gob.cl',
  CONAF: 'https://www.conaf.cl',
};

const COLUMNAS = `v.id, c.slug AS categoria, c.nombre AS categoria_nombre, v.organismo, v.numero_registro,
                  v.estado, v.observacion, v.fuente_url, v.creado_en, v.revisado_en`;

// ------------------------------------------------------------------ lado del prestador
export async function solicitar(prestadorId, { categoria, numero_registro }) {
  const { rows: cats } = await pool.query(
    'SELECT id, organismo, requiere_verificacion, activa FROM categorias WHERE slug = $1', [categoria]);
  const cat = cats[0];
  if (!cat || !cat.activa) {
    throw new AppError('La categoría no existe o no está habilitada', 404, 'CATEGORIA_NO_ENCONTRADA');
  }
  if (!cat.requiere_verificacion) {
    throw new AppError('Esta categoría no requiere verificación oficial', 422, 'NO_REQUIERE_VERIFICACION');
  }

  const { rowCount: yaAprobada } = await pool.query(
    "SELECT 1 FROM verificaciones WHERE prestador_id = $1 AND categoria_id = $2 AND estado = 'aprobada'",
    [prestadorId, cat.id]);
  if (yaAprobada) {
    throw new AppError('Ya estás verificado en esta categoría', 409, 'YA_VERIFICADO');
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO verificaciones (prestador_id, categoria_id, organismo, numero_registro)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [prestadorId, cat.id, cat.organismo, numero_registro]);
    // Al solicitar, la categoría queda asociada a su ficha (aparecerá en el catálogo al aprobarse).
    await pool.query(
      'INSERT INTO prestador_categorias (prestador_id, categoria_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [prestadorId, cat.id]);
    return obtener(rows[0].id);
  } catch (err) {
    if (err.code === '23505') {
      throw new AppError('Ya tienes una solicitud pendiente para esta categoría', 409, 'SOLICITUD_PENDIENTE');
    }
    throw err;
  }
}

export async function listarPropias(prestadorId) {
  const { rows } = await pool.query(
    `SELECT ${COLUMNAS} FROM verificaciones v JOIN categorias c ON c.id = v.categoria_id
      WHERE v.prestador_id = $1 ORDER BY v.creado_en DESC`, [prestadorId]);
  return rows;
}

async function obtener(id) {
  const { rows } = await pool.query(
    `SELECT ${COLUMNAS} FROM verificaciones v JOIN categorias c ON c.id = v.categoria_id WHERE v.id = $1`, [id]);
  return rows[0];
}

// ------------------------------------------------------------------ lado del administrador
export async function listarParaRevision({ estado }) {
  const { rows } = await pool.query(
    `SELECT ${COLUMNAS}, u.id AS prestador_id, u.nombre AS prestador_nombre,
            r.nombre AS revisado_por
       FROM verificaciones v
       JOIN categorias c ON c.id = v.categoria_id
       JOIN usuarios u   ON u.id = v.prestador_id
       LEFT JOIN usuarios r ON r.id = v.revisado_por
      WHERE v.estado = $1
      ORDER BY v.creado_en ${estado === 'pendiente' ? 'ASC' : 'DESC'}`, // pendientes: las más antiguas primero
    [estado]);
  return rows.map((v) => ({ ...v, fuente_sugerida: FUENTES_OFICIALES[v.organismo] }));
}

export async function resolver(id, adminId, { decision, fuente_url, observacion }) {
  // La condición estado = 'pendiente' en el UPDATE evita que dos administradores
  // resuelvan la misma solicitud al mismo tiempo.
  const { rows } = await pool.query(
    `UPDATE verificaciones v
        SET estado = $2, fuente_url = COALESCE($3, fuente_url), observacion = $4,
            revisado_por = $5, revisado_en = now()
      WHERE v.id = $1 AND v.estado = 'pendiente'
      RETURNING v.id, v.organismo`,
    [id, decision, fuente_url ?? null, observacion ?? null, adminId]);

  if (!rows[0]) {
    const { rowCount } = await pool.query('SELECT 1 FROM verificaciones WHERE id = $1', [id]);
    throw rowCount
      ? new AppError('Esta solicitud ya fue resuelta', 409, 'YA_RESUELTA')
      : new AppError('Solicitud de verificación no encontrada', 404, 'VERIFICACION_NO_ENCONTRADA');
  }
  // Si no se indicó fuente, se deja la oficial del organismo como respaldo de dónde se consultó.
  if (!fuente_url) {
    await pool.query('UPDATE verificaciones SET fuente_url = COALESCE(fuente_url, $2) WHERE id = $1',
      [id, FUENTES_OFICIALES[rows[0].organismo]]);
  }
  return obtener(id);
}
