// Fotos de una solicitud: el cliente muestra lo que necesita (al pedir el trabajo, para que el maestro
// cotice con más exactitud), las partes se envían fotos por el chat y, después, sirven de evidencia
// del trabajo terminado o del problema reportado. El equipo las revisa al resolver una disputa (HU-16).
import { pool } from '../../db/pool.js';
import { AppError } from '../../utils/AppError.js';
import { decodificarImagen, evidencias as almacen, MIME_POR_EXTENSION } from '../gastos/almacen.js';
import { leerMetadatos, revisarFoto } from '../../utils/imagenes.js';

// Mientras la solicitud está activa (desde que se publica hasta que se cierra o se resuelve la disputa)
export const ESTADOS_PARA_SUBIR = [
  'creada', 'asignada', 'visita_por_pagar', 'visita_pagada', 'en_diagnostico', 'cotizada',
  'confirmada', 'pagada', 'finalizada', 'en_disputa',
];
export const MAX_FOTOS_POR_PERSONA = 6;
// Al pedir el trabajo (mientras espera al maestro) el cliente adjunta hasta 2 fotos;
// cuando el maestro acepta puede enviar más por el chat, hasta el máximo por persona.
export const MAX_FOTOS_AL_PEDIR = 2;
const ESTADOS_AL_PEDIR = ['creada', 'asignada'];
const limiteDe = (rol, estado) => (rol === 'cliente' && ESTADOS_AL_PEDIR.includes(estado) ? MAX_FOTOS_AL_PEDIR : MAX_FOTOS_POR_PERSONA);
export const urlFoto = (urlApi, id) => almacen.urlFirmada(urlApi, id);

async function solicitudDe(usuario, solicitudId) {
  const { rows: [s] } = await pool.query(
    'SELECT id, estado, cliente_id, prestador_id, latitud, longitud FROM solicitudes WHERE id = $1', [solicitudId]);
  const rol = s?.cliente_id === usuario.id ? 'cliente' : s?.prestador_id === usuario.id ? 'prestador' : null;
  // Solo las partes (y el equipo, para revisar) pueden ver las fotos
  if (!s || (!rol && usuario.rol !== 'admin')) throw new AppError('Solicitud no encontrada', 404, 'SOLICITUD_NO_ENCONTRADA');
  return { s, rol };
}

export async function listar(usuario, solicitudId, urlApi) {
  const { s, rol } = await solicitudDe(usuario, solicitudId);
  const { rows } = await pool.query(
    `SELECT id, rol, autor_id, descripcion, revision, creado_en FROM evidencias
      WHERE solicitud_id = $1 ORDER BY creado_en, id`, [solicitudId]);
  return {
    // La revisión de la foto la ven la otra parte y el equipo (no quien la subió)
    fotos: rows.map(({ autor_id: autor, revision, ...f }) => ({
      ...f, propia: autor === usuario.id, url: almacen.urlFirmada(urlApi, f.id),
      ...(autor !== usuario.id && revision ? { revision } : {}),
    })),
    puede_subir: ESTADOS_PARA_SUBIR.includes(s.estado) && usuario.rol !== 'admin',
    maximo_por_persona: limiteDe(rol, s.estado),
  };
}

// Guarda una foto de la solicitud (galería, cámara o chat) y devuelve su id.
// `metadatos` son los datos de cámara que la app leyó antes de comprimir la foto (si los había).
export async function guardarFoto(usuario, solicitudId, base64, descripcion, metadatos = null) {
  const { s, rol } = await solicitudDe(usuario, solicitudId);
  if (!rol) throw new AppError('Solo el cliente y el maestro pueden subir fotos', 403, 'SIN_PERMISO');
  if (!ESTADOS_PARA_SUBIR.includes(s.estado)) {
    throw new AppError('Esta solicitud ya no admite fotos nuevas', 409, 'ESTADO_INVALIDO');
  }
  const { rows: [{ n }] } = await pool.query(
    'SELECT count(*)::int AS n FROM evidencias WHERE solicitud_id = $1 AND autor_id = $2', [solicitudId, usuario.id]);
  const limite = limiteDe(rol, s.estado);
  if (n >= limite) {
    throw new AppError(limite === MAX_FOTOS_AL_PEDIR
      ? `Al pedir el trabajo puedes adjuntar hasta ${MAX_FOTOS_AL_PEDIR} fotos. Cuando el maestro acepte podrás enviarle más por el chat.`
      : `Puedes subir hasta ${MAX_FOTOS_POR_PERSONA} fotos por trabajo`, 409, 'LIMITE_FOTOS');
  }

  const imagen = decodificarImagen(base64);
  // Los datos de cámara se leen antes de convertirla (el WebP guardado no los conserva)
  const revision = revisarFoto(await leerMetadatos(imagen.buffer, metadatos), { latitud: s.latitud, longitud: s.longitud });
  const archivo = await almacen.guardar(imagen);
  try {
    const { rows: [f] } = await pool.query(
      `INSERT INTO evidencias (solicitud_id, autor_id, rol, archivo, descripcion, revision)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [solicitudId, usuario.id, rol, archivo, descripcion ?? null, revision]);
    return f.id;
  } catch (err) {
    await almacen.eliminar(archivo);   // no dejar archivos huérfanos si falla el registro
    throw err;
  }
}

export async function subir(usuario, solicitudId, { imagen_base64: base64, descripcion, metadatos }, urlApi) {
  await guardarFoto(usuario, solicitudId, base64, descripcion, metadatos);
  return listar(usuario, solicitudId, urlApi);
}

export async function imagen(id) {
  const { rows } = await pool.query('SELECT archivo FROM evidencias WHERE id = $1', [id]);
  if (!rows[0]) throw new AppError('Foto no encontrada', 404, 'FOTO_NO_ENCONTRADA');
  const ext = rows[0].archivo.split('.').pop();
  return { buffer: await almacen.leer(rows[0].archivo), mime: MIME_POR_EXTENSION[ext] };
}

export const firmaValida = (id, vence, firma) => almacen.firmaValida(id, vence, firma);
