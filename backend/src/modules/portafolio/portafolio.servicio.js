// Portafolio del maestro: fotos de trabajos que ya hizo, como un currículum visual en su perfil.
// Son públicas (cualquiera que vea el perfil puede verlas), por eso se entregan sin enlace firmado.
import { pool } from '../../db/pool.js';
import { AppError } from '../../utils/AppError.js';
import { decodificarImagen, portafolio as almacen, MIME_POR_EXTENSION } from '../gastos/almacen.js';

export const MAX_FOTOS_PORTAFOLIO = 12;
export const urlPortafolio = (urlApi, id) => `${urlApi}/portafolio/${id}/imagen`;

export async function listar(prestadorId, urlApi) {
  const { rows } = await pool.query(
    `SELECT id, descripcion, creado_en FROM portafolio WHERE prestador_id = $1 ORDER BY creado_en DESC, id`, [prestadorId]);
  return {
    portafolio: rows.map((f) => ({ ...f, url: urlPortafolio(urlApi, f.id) })),
    maximo: MAX_FOTOS_PORTAFOLIO,
  };
}

export async function agregar(prestadorId, { imagen_base64: base64, descripcion }, urlApi) {
  const { rows: [{ n }] } = await pool.query('SELECT count(*)::int AS n FROM portafolio WHERE prestador_id = $1', [prestadorId]);
  if (n >= MAX_FOTOS_PORTAFOLIO) {
    throw new AppError(`Tu portafolio admite hasta ${MAX_FOTOS_PORTAFOLIO} fotos. Elimina una para subir otra.`, 409, 'LIMITE_FOTOS');
  }
  const archivo = await almacen.guardar(decodificarImagen(base64));
  try {
    await pool.query('INSERT INTO portafolio (prestador_id, archivo, descripcion) VALUES ($1, $2, $3)',
      [prestadorId, archivo, descripcion || null]);
  } catch (err) {
    await almacen.eliminar(archivo);
    throw err;
  }
  return listar(prestadorId, urlApi);
}

export async function eliminar(prestadorId, fotoId, urlApi) {
  const { rows } = await pool.query(
    'DELETE FROM portafolio WHERE id = $1 AND prestador_id = $2 RETURNING archivo', [fotoId, prestadorId]);
  if (!rows[0]) throw new AppError('Foto no encontrada', 404, 'FOTO_NO_ENCONTRADA');
  await almacen.eliminar(rows[0].archivo);
  return listar(prestadorId, urlApi);
}

// Solo las fotos de maestros con la cuenta activa
export async function imagen(id) {
  const { rows } = await pool.query(
    `SELECT f.archivo FROM portafolio f JOIN usuarios u ON u.id = f.prestador_id WHERE f.id = $1 AND u.activo`, [id]);
  if (!rows[0]) throw new AppError('Foto no encontrada', 404, 'FOTO_NO_ENCONTRADA');
  const ext = rows[0].archivo.split('.').pop();
  return { buffer: await almacen.leer(rows[0].archivo), mime: MIME_POR_EXTENSION[ext] };
}
