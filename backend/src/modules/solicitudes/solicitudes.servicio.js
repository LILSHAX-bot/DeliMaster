import { createHash } from 'node:crypto';
import { pool, enTransaccion } from '../../db/pool.js';
import { config } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { interpretar } from './interprete.js';
import { sqlVigente } from '../verificaciones/verificaciones.servicio.js';
import { pasarela } from '../pagos/pasarela.js';
import { expulsarDeSala } from '../../socket.js';

// ------------------------------------------------------------------ máquina de estados
// Transiciones permitidas. Las de pago, cierre y disputa se activan en el Sprint 4.
const TRANSICIONES = {
  creada: ['asignada', 'cancelada'],
  asignada: ['confirmada', 'creada', 'cancelada'], // volver a "creada" = rechazo o plazo vencido
  confirmada: ['pagada', 'cancelada'],
  pagada: ['finalizada', 'en_disputa'],
  finalizada: ['cerrada', 'en_disputa'],
  cerrada: [],
  cancelada: [],
  en_disputa: ['cerrada', 'cancelada'],
};

export function puedeTransitar(desde, hacia) {
  return TRANSICIONES[desde]?.includes(hacia) ?? false;
}

async function registrarEvento(db, solicitudId, anterior, nuevo, actorId, detalle = null) {
  await db.query(
    `INSERT INTO solicitud_eventos (solicitud_id, estado_anterior, estado_nuevo, actor_id, detalle)
     VALUES ($1, $2, $3, $4, $5)`,
    [solicitudId, anterior, nuevo, actorId, detalle]);
}

// HU-05: si el prestador no responde a tiempo, la solicitud vuelve a estar disponible
// para que el cliente elija a otro. Se ejecuta antes de leer o modificar solicitudes.
export async function liberarVencidas(db = pool) {
  const { rows } = await db.query(
    `UPDATE solicitudes SET estado = 'creada', prestador_id = NULL, asignada_en = NULL
      WHERE estado = 'asignada' AND asignada_en < now() - make_interval(mins => $1)
      RETURNING id`,
    [config.plazoRespuestaMin]);
  for (const { id } of rows) {
    await registrarEvento(db, id, 'asignada', 'creada', null, 'El prestador no respondió dentro del plazo');
    expulsarDeSala(id);   // el prestador anterior deja de recibir el chat
  }

  // Cierre automático: si el prestador terminó y el cliente no confirma ni reporta un problema
  // dentro del plazo, el trabajo se cierra y el pago se libera (el dinero no queda retenido para siempre).
  const vencidas = await db.query(
    `SELECT id FROM solicitudes
      WHERE estado = 'finalizada' AND finalizada_en < now() - make_interval(hours => $1)`,
    [config.plazoCierreHoras]);
  for (const { id } of vencidas.rows) {
    await enTransaccion(async (tx) => {
      const s = await bloquear(tx, id);
      if (s.estado === 'finalizada') {
        await aplicarCierre(tx, s, null, `Cierre automático: el cliente no respondió en ${config.plazoCierreHoras} h`);
      }
    });
  }
  return rows.length + vencidas.rows.length;
}

// ------------------------------------------------------------------ lectura
// (el plazo es un número de la configuración, no un dato del usuario: es seguro interpolarlo)
const sqlSolicitud = (where, extra = '') => `
  SELECT s.id, s.grupo_id, s.estado, s.descripcion_original AS descripcion, s.comuna,
         s.precio_acordado, s.creado_en, s.creado_en_dispositivo, s.asignada_en, s.confirmada_en,
         CASE WHEN s.estado = 'asignada'
              THEN s.asignada_en + make_interval(mins => ${Number(config.plazoRespuestaMin)}) END AS responder_antes_de,
         s.finalizada_en, s.cerrado_en, s.motivo_disputa,
         CASE WHEN s.estado = 'finalizada'
              THEN s.finalizada_en + make_interval(hours => ${Number(config.plazoCierreHoras)}) END AS cierre_automatico_en,
         -- Estado del dinero en el ledger de garantía (retenido / liberado / transferido / reembolsado)
         lm.estado AS estado_pago, lm.comision, lm.monto_neto, lm.transferido_en,
         CASE WHEN r.id IS NULL THEN NULL
              ELSE json_build_object('estrellas', r.estrellas, 'comentario', r.comentario, 'creado_en', r.creado_en) END AS resena,
         c.slug AS categoria, c.nombre AS categoria_nombre,
         -- Solo nombre: el teléfono y el correo nunca se comparten entre las partes
         json_build_object('id', cu.id, 'nombre', split_part(cu.nombre, ' ', 1)) AS cliente,
         CASE WHEN pu.id IS NULL THEN NULL
              ELSE json_build_object('id', pu.id, 'nombre', pu.nombre) END AS prestador
    FROM solicitudes s
    JOIN categorias c  ON c.id = s.categoria_id
    JOIN usuarios cu   ON cu.id = s.cliente_id
    LEFT JOIN usuarios pu ON pu.id = s.prestador_id
    LEFT JOIN ledger_movimientos lm ON lm.solicitud_id = s.id
    LEFT JOIN resenas r ON r.solicitud_id = s.id
  ${where} ${extra}`;

export async function listar(usuario, { estado }) {
  await liberarVencidas();
  const columna = usuario.rol === 'prestador' ? 's.prestador_id' : 's.cliente_id';
  const { rows } = await pool.query(
    sqlSolicitud(`WHERE ${columna} = $1 AND ($2::estado_solicitud IS NULL OR s.estado = $2)`, 'ORDER BY s.creado_en DESC LIMIT 100'),
    [usuario.id, estado ?? null]);
  return rows;
}

export async function obtener(usuario, id) {
  await liberarVencidas();
  const { rows } = await pool.query(sqlSolicitud('WHERE s.id = $1'), [id]);
  const s = rows[0];
  // Solo las partes (o un administrador) pueden ver una solicitud
  const participa = s && (s.cliente.id === usuario.id || s.prestador?.id === usuario.id || usuario.rol === 'admin');
  if (!participa) throw new AppError('Solicitud no encontrada', 404, 'SOLICITUD_NO_ENCONTRADA');

  const eventos = await pool.query(
    `SELECT estado_anterior, estado_nuevo, detalle, creado_en FROM solicitud_eventos
      WHERE solicitud_id = $1 ORDER BY creado_en, id`, [id]);
  return { ...s, eventos: eventos.rows };
}

// ------------------------------------------------------------------ HU-08: interpretar y crear
async function categoriasParaInterpretar() {
  const { rows } = await pool.query('SELECT id, slug, nombre, palabras_clave, activa FROM categorias');
  return rows;
}

export async function interpretarTexto(descripcion) {
  return interpretar(descripcion, await categoriasParaInterpretar());
}

// Id determinista para cada servicio adicional detectado en un mismo mensaje: así el reenvío
// de una solicitud creada sin conexión produce exactamente los mismos ids (idempotencia).
function idDerivado(idBase, slug) {
  const h = createHash('sha1').update(`${idBase}:${slug}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h[16], 16) & 0x3) | 0x8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export async function crear(usuario, datos) {
  // Reenvío de una solicitud ya recibida (cola sin conexión): se devuelve lo existente
  const existente = await pool.query('SELECT cliente_id, grupo_id FROM solicitudes WHERE id = $1', [datos.id]);
  if (existente.rowCount) {
    if (existente.rows[0].cliente_id !== usuario.id) {
      throw new AppError('Identificador de solicitud ya usado', 409, 'ID_EN_USO');
    }
    const grupo = await pool.query(sqlSolicitud('WHERE s.grupo_id = $1', 'ORDER BY s.creado_en'), [existente.rows[0].grupo_id]);
    return { creada: false, grupo_id: existente.rows[0].grupo_id, solicitudes: grupo.rows };
  }

  const todas = await categoriasParaInterpretar();
  const interpretacion = interpretar(datos.descripcion, todas);
  let elegidas;
  if (datos.categorias) {
    elegidas = todas.filter((c) => datos.categorias.includes(c.slug) && c.activa);
    if (elegidas.length !== datos.categorias.length) {
      const err = new AppError('Hay categorías que no existen o aún no están habilitadas', 422, 'DATOS_INVALIDOS');
      err.campos = { categorias: 'Elige solo servicios disponibles' };
      throw err;
    }
  } else {
    elegidas = todas.filter((c) => interpretacion.categorias.some((d) => d.slug === c.slug));
  }

  if (!elegidas.length) {
    const err = new AppError(
      interpretacion.no_disponibles.length
        ? `Aún no ofrecemos ${interpretacion.no_disponibles.map((c) => c.nombre.toLowerCase()).join(' ni ')} en DeliMaster`
        : 'No logramos identificar el servicio. Elige la categoría.',
      422, 'SIN_CATEGORIA');
    err.campos = { categorias: 'Indica qué servicio necesitas' };
    throw err;
  }

  const comuna = datos.comuna ?? interpretacion.comuna ?? usuario.comuna ?? null;
  if (!comuna) {
    const err = new AppError('Indica en qué comuna necesitas el servicio', 422, 'DATOS_INVALIDOS');
    err.campos = { comuna: 'Indica la comuna' };
    throw err;
  }

  const grupoId = datos.id;
  await enTransaccion(async (db) => {
    for (const [i, cat] of elegidas.entries()) {
      const id = i === 0 ? datos.id : idDerivado(datos.id, cat.slug);
      await db.query(
        `INSERT INTO solicitudes (id, grupo_id, cliente_id, categoria_id, descripcion_original, comuna,
                                  latitud, longitud, creado_en_dispositivo)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [id, grupoId, usuario.id, cat.id, datos.descripcion, comuna,
          datos.latitud ?? null, datos.longitud ?? null, datos.creado_en_dispositivo ?? null]);
      await registrarEvento(db, id, null, 'creada', usuario.id);
    }
  });

  const { rows } = await pool.query(sqlSolicitud('WHERE s.grupo_id = $1', 'ORDER BY s.creado_en'), [grupoId]);
  return { creada: true, grupo_id: grupoId, solicitudes: rows, no_disponibles: interpretacion.no_disponibles };
}

// ------------------------------------------------------------------ transiciones
// Bloquea la fila (FOR UPDATE) para que dos acciones simultáneas no se pisen.
async function bloquear(db, id) {
  const { rows } = await db.query('SELECT * FROM solicitudes WHERE id = $1 FOR UPDATE', [id]);
  if (!rows[0]) throw new AppError('Solicitud no encontrada', 404, 'SOLICITUD_NO_ENCONTRADA');
  return rows[0];
}

function exigirTransicion(s, hacia, mensaje) {
  if (!puedeTransitar(s.estado, hacia)) {
    throw new AppError(mensaje ?? `No se puede pasar de "${s.estado}" a "${hacia}"`, 409, 'ESTADO_INVALIDO');
  }
}

// El cliente elige un prestador del catálogo para su solicitud
export async function asignar(usuario, id, { prestador_id }) {
  await liberarVencidas();
  await enTransaccion(async (db) => {
    const s = await bloquear(db, id);
    if (s.cliente_id !== usuario.id) throw new AppError('Solicitud no encontrada', 404, 'SOLICITUD_NO_ENCONTRADA');
    exigirTransicion(s, 'asignada', 'Esta solicitud ya tiene un prestador asignado o no está activa');

    // El prestador debe estar activo, disponible y habilitado para esa categoría
    // (si la categoría es regulada, con verificación aprobada y vigente).
    const { rowCount } = await db.query(
      `SELECT 1
         FROM prestadores p
         JOIN usuarios u ON u.id = p.usuario_id
         JOIN prestador_categorias pc ON pc.prestador_id = p.usuario_id AND pc.categoria_id = $2
         JOIN categorias c ON c.id = pc.categoria_id
        WHERE p.usuario_id = $1 AND u.activo AND p.disponible AND c.activa
          AND (NOT c.requiere_verificacion OR EXISTS (
                SELECT 1 FROM verificaciones v
                 WHERE v.prestador_id = p.usuario_id AND v.categoria_id = c.id AND ${sqlVigente('v')}))`,
      [prestador_id, s.categoria_id]);
    if (!rowCount) {
      throw new AppError('Este prestador no está disponible para este servicio', 422, 'PRESTADOR_NO_HABILITADO');
    }

    await db.query(
      `UPDATE solicitudes SET estado = 'asignada', prestador_id = $2, asignada_en = now() WHERE id = $1`,
      [id, prestador_id]);
    await registrarEvento(db, id, s.estado, 'asignada', usuario.id);
  });
  return obtener(usuario, id);
}

// HU-05: el prestador acepta (con precio) o rechaza la asignación dentro del plazo
export async function responder(usuario, id, { aceptar, precio }) {
  await liberarVencidas();
  await enTransaccion(async (db) => {
    const s = await bloquear(db, id);
    if (s.prestador_id !== usuario.id) {
      // También cubre el caso en que el plazo venció y la solicitud se liberó
      throw new AppError('Esta solicitud ya no está asignada a ti', 409, 'NO_ASIGNADA');
    }
    if (s.estado !== 'asignada') throw new AppError('Ya respondiste esta solicitud', 409, 'ESTADO_INVALIDO');

    if (aceptar) {
      await db.query(
        `UPDATE solicitudes SET estado = 'confirmada', precio_acordado = $2, confirmada_en = now() WHERE id = $1`,
        [id, precio]);
      await registrarEvento(db, id, 'asignada', 'confirmada', usuario.id, `Precio: $${precio.toLocaleString('es-CL')}`);
    } else {
      await db.query(
        `UPDATE solicitudes SET estado = 'creada', prestador_id = NULL, asignada_en = NULL WHERE id = $1`, [id]);
      await registrarEvento(db, id, 'asignada', 'creada', usuario.id, 'El prestador rechazó el trabajo');
    }
  });
  if (!aceptar) expulsarDeSala(id);   // quien rechazó deja de recibir el chat en tiempo real
  return aceptar ? obtener(usuario, id) : { id, estado: 'creada' };
}

// El cliente cancela (antes del pago; después del pago se abrirá el flujo de disputa)
export async function cancelar(usuario, id, { motivo }) {
  await enTransaccion(async (db) => {
    const s = await bloquear(db, id);
    if (s.cliente_id !== usuario.id) throw new AppError('Solicitud no encontrada', 404, 'SOLICITUD_NO_ENCONTRADA');
    if (!['creada', 'asignada', 'confirmada'].includes(s.estado)) {
      throw new AppError('Esta solicitud ya no se puede cancelar', 409, 'ESTADO_INVALIDO');
    }
    await db.query(`UPDATE solicitudes SET estado = 'cancelada' WHERE id = $1`, [id]);
    await registrarEvento(db, id, s.estado, 'cancelada', usuario.id, motivo ?? null);
  });
  expulsarDeSala(id);
  return obtener(usuario, id);
}

// ------------------------------------------------------------------ cierre del trabajo
// Cierre oficial: la solicitud pasa a "cerrada" y el dinero retenido pasa a "liberado" en el ledger,
// listo para que el equipo lo transfiera al prestador (HU-13). Se usa en el cierre manual y en el automático.
async function aplicarCierre(db, s, actorId, detalle = null) {
  await db.query("UPDATE solicitudes SET estado = 'cerrada', cerrado_en = now() WHERE id = $1", [s.id]);
  await registrarEvento(db, s.id, s.estado, 'cerrada', actorId, detalle);

  const { rows } = await db.query(
    `UPDATE ledger_movimientos SET estado = 'liberado', liberado_en = now()
      WHERE solicitud_id = $1 AND estado = 'retenido'
      RETURNING id, monto_neto`, [s.id]);
  if (rows[0]) {
    await db.query(
      `INSERT INTO ledger_eventos (movimiento_id, estado_anterior, estado_nuevo, monto, actor_id)
       VALUES ($1, 'retenido', 'liberado', $2, $3)`, [rows[0].id, rows[0].monto_neto, actorId]);
  }
  // Solo los trabajos cerrados en la plataforma cuentan para la reputación (HU-07)
  await db.query('UPDATE prestadores SET trabajos_cerrados = trabajos_cerrados + 1 WHERE usuario_id = $1', [s.prestador_id]);
}

// El prestador indica que terminó el trabajo (solo después de que el cliente pagó)
export async function finalizar(usuario, id) {
  await enTransaccion(async (db) => {
    const s = await bloquear(db, id);
    if (s.prestador_id !== usuario.id) throw new AppError('Solicitud no encontrada', 404, 'SOLICITUD_NO_ENCONTRADA');
    if (s.estado !== 'pagada') {
      throw new AppError('Solo puedes marcar como terminado un trabajo ya pagado por el cliente', 409, 'ESTADO_INVALIDO');
    }
    await db.query("UPDATE solicitudes SET estado = 'finalizada', finalizada_en = now() WHERE id = $1", [id]);
    await registrarEvento(db, id, 'pagada', 'finalizada', usuario.id);
  });
  return obtener(usuario, id);
}

// El cliente confirma que el trabajo quedó bien: cierre oficial y liberación del pago
export async function cerrar(usuario, id) {
  await liberarVencidas();
  await enTransaccion(async (db) => {
    const s = await bloquear(db, id);
    if (s.cliente_id !== usuario.id) throw new AppError('Solicitud no encontrada', 404, 'SOLICITUD_NO_ENCONTRADA');
    if (s.estado !== 'finalizada') {
      throw new AppError(
        s.estado === 'cerrada' ? 'Este trabajo ya está cerrado' : 'El prestador aún no marca el trabajo como terminado',
        409, 'ESTADO_INVALIDO');
    }
    await aplicarCierre(db, s, usuario.id);
  });
  return obtener(usuario, id);
}

// El cliente reporta un problema en vez de cerrar: el dinero sigue retenido hasta que el equipo resuelva
export async function reportar(usuario, id, { motivo }) {
  await enTransaccion(async (db) => {
    const s = await bloquear(db, id);
    if (s.cliente_id !== usuario.id) throw new AppError('Solicitud no encontrada', 404, 'SOLICITUD_NO_ENCONTRADA');
    if (!['pagada', 'finalizada'].includes(s.estado)) {
      throw new AppError('Solo se puede reportar un problema en un trabajo pagado y aún no cerrado', 409, 'ESTADO_INVALIDO');
    }
    await db.query("UPDATE solicitudes SET estado = 'en_disputa', motivo_disputa = $2 WHERE id = $1", [id, motivo]);
    await registrarEvento(db, id, s.estado, 'en_disputa', usuario.id, motivo);
  });
  return obtener(usuario, id);
}

// ------------------------------------------------------------------ HU-16: resolución de disputas
// El equipo revisa la evidencia (chat, fotos e historial) y decide:
//  - liberar: el trabajo se da por bien hecho; se cierra y el pago queda liberado para el prestador.
//  - reembolsar: se devuelve el pago completo al cliente por Webpay y la solicitud se cancela.
export async function resolverDisputa(admin, id, { decision, observacion }) {
  await enTransaccion(async (db) => {
    const s = await bloquear(db, id);
    if (s.estado !== 'en_disputa') {
      throw new AppError('Esta solicitud no tiene una disputa abierta', 409, 'ESTADO_INVALIDO');
    }
    if (decision === 'liberar') {
      await aplicarCierre(db, s, admin.id, `Disputa resuelta a favor del prestador: ${observacion}`);
      return;
    }

    const { rows: [mov] } = await db.query(
      `SELECT lm.id, lm.estado, lm.monto_bruto, p.id AS pago_id, p.token_webpay
         FROM ledger_movimientos lm JOIN pagos p ON p.id = lm.pago_id
        WHERE lm.solicitud_id = $1 FOR UPDATE OF lm`, [id]);
    if (!mov || mov.estado !== 'retenido') {
      throw new AppError('El pago de esta solicitud no está retenido', 409, 'ESTADO_INVALIDO');
    }
    // Primero Transbank: si el reembolso falla, la transacción se revierte y la disputa sigue abierta
    let reembolso;
    try {
      reembolso = await pasarela.reembolsar(mov.token_webpay, mov.monto_bruto);
    } catch {
      throw new AppError('Transbank no aceptó el reembolso; inténtalo de nuevo más tarde', 502, 'REEMBOLSO_FALLIDO');
    }
    await db.query("UPDATE ledger_movimientos SET estado = 'reembolsado' WHERE id = $1", [mov.id]);
    await db.query(
      `INSERT INTO ledger_eventos (movimiento_id, estado_anterior, estado_nuevo, monto, actor_id)
       VALUES ($1, 'retenido', 'reembolsado', $2, $3)`, [mov.id, mov.monto_bruto, admin.id]);
    await db.query(
      `UPDATE pagos SET estado = 'anulado', respuesta = COALESCE(respuesta, '{}'::jsonb) || $2::jsonb WHERE id = $1`,
      [mov.pago_id, { reembolso: reembolso ?? 'aceptado' }]);
    await db.query("UPDATE solicitudes SET estado = 'cancelada' WHERE id = $1", [id]);
    await registrarEvento(db, id, 'en_disputa', 'cancelada', admin.id,
      `Disputa resuelta a favor del cliente (reembolso): ${observacion}`);
  });
  return obtener(admin, id);
}

// ------------------------------------------------------------------ HU-06: reseña
export async function resenar(usuario, id, { estrellas, comentario }) {
  await enTransaccion(async (db) => {
    const s = await bloquear(db, id);
    if (s.cliente_id !== usuario.id) throw new AppError('Solicitud no encontrada', 404, 'SOLICITUD_NO_ENCONTRADA');
    if (s.estado !== 'cerrada') {
      throw new AppError('Solo puedes calificar un trabajo cerrado oficialmente', 409, 'ESTADO_INVALIDO');
    }
    try {
      await db.query(
        `INSERT INTO resenas (solicitud_id, cliente_id, prestador_id, estrellas, comentario)
         VALUES ($1, $2, $3, $4, $5)`, [id, usuario.id, s.prestador_id, estrellas, comentario ?? null]);
    } catch (err) {
      if (err.code === '23505') throw new AppError('Ya calificaste este trabajo', 409, 'YA_CALIFICADO');
      throw err;
    }
    // HU-07: la reputación se recalcula desde las reseñas reales (no se acumula a mano)
    await db.query(
      `UPDATE prestadores p SET
         calificacion_promedio = r.promedio, total_resenas = r.total
         FROM (SELECT round(avg(estrellas)::numeric, 2) AS promedio, count(*)::int AS total
                 FROM resenas WHERE prestador_id = $1) r
        WHERE p.usuario_id = $1`, [s.prestador_id]);
  });
  return obtener(usuario, id);
}
