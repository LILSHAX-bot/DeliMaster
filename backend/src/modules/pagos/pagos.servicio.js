import { randomBytes } from 'node:crypto';
import { pool, enTransaccion, alConfirmar } from '../../db/pool.js';
import { config } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { pasarela } from './pasarela.js';
import { nuevoCodigoLlegada } from '../solicitudes/visita.js';
import { avisar } from '../../utils/avisos.js';

// Orden de compra para Transbank (máximo 26 caracteres, única)
function nuevaOrdenCompra() {
  return `DM${Date.now().toString(36)}${randomBytes(4).toString('hex')}`.toUpperCase();
}

// Comisión de la plataforma en pesos enteros (el CLP no usa decimales)
export function calcularComision(monto) {
  return Math.round((monto * config.comisionPorcentaje) / 100);
}

// A dónde vuelve el cliente después de pagar. Para evitar redirecciones a sitios ajenos, solo se
// acepta la misma máquina desde la que llamó a la API (app web) o el esquema propio de la app.
export function destinoPermitido(volverA, hostDeLaPeticion) {
  try {
    const u = new URL(volverA);
    if (['delimaster:', 'delimasterpro:', 'exp:'].includes(u.protocol)) return true;
    return ['http:', 'https:'].includes(u.protocol) && u.hostname === hostDeLaPeticion.split(':')[0];
  } catch {
    return false;
  }
}

// Qué se paga en cada estado y cuánto. El monto lo define el servidor, nunca la app:
//  · visita_por_pagar → la visita de diagnóstico (tarifa que fijó el prestador)
//  · confirmada       → el total (precio cerrado) o el saldo (cotización − visita ya pagada)
export function cobroPendiente(s) {
  if (s.estado === 'visita_por_pagar') return { concepto: 'visita', monto: s.tarifa_visita };
  if (s.estado === 'confirmada') {
    return s.modalidad === 'visita'
      ? { concepto: 'saldo', monto: s.precio_acordado - s.tarifa_visita }
      : { concepto: 'total', monto: s.precio_acordado };
  }
  return null;
}

// Estado en que debe seguir la solicitud cuando vuelve la confirmación de cada concepto
const ESTADO_ESPERADO = { visita: 'visita_por_pagar', saldo: 'confirmada', total: 'confirmada' };

// ------------------------------------------------------------------ HU-03: iniciar el pago
export async function iniciar(usuario, solicitudId, { volverA, urlApi }) {
  const { rows } = await pool.query(
    'SELECT id, cliente_id, estado, modalidad, precio_acordado, tarifa_visita FROM solicitudes WHERE id = $1', [solicitudId]);
  const s = rows[0];
  if (!s || s.cliente_id !== usuario.id) throw new AppError('Solicitud no encontrada', 404, 'SOLICITUD_NO_ENCONTRADA');
  const cobro = cobroPendiente(s);
  if (!cobro) {
    throw new AppError(
      s.estado === 'pagada' ? 'Esta solicitud ya está pagada' : 'Solo se puede pagar un trabajo aceptado por el maestro',
      409, 'ESTADO_INVALIDO');
  }
  const { concepto, monto } = cobro;
  const ordenCompra = nuevaOrdenCompra();
  const { token, url } = await pasarela.crear({
    ordenCompra, sesion: s.id, monto, urlRetorno: `${urlApi}/pagos/webpay/retorno`,
  });

  await enTransaccion(async (db) => {
    // Un intento anterior que el cliente abandonó queda anulado. Es seguro: Webpay revierte
    // solo cualquier transacción que el comercio no confirme (commit).
    await db.query(
      `UPDATE pagos SET estado = 'anulado', respuesta = respuesta || '{"motivo": "reemplazado_por_nuevo_intento"}'::jsonb
        WHERE solicitud_id = $1 AND estado = 'iniciado'`, [s.id]);
    await db.query(
      `INSERT INTO pagos (solicitud_id, orden_compra, token_webpay, monto, concepto, respuesta)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [s.id, ordenCompra, token, monto, concepto, { url_webpay: url, volver_a: volverA }]);
  });

  return { url_pago: `${urlApi}/pagos/webpay/ir/${encodeURIComponent(token)}`, monto, concepto };
}

// Datos para armar el formulario que lleva al cliente a Webpay
export async function datosParaRedirigir(token) {
  const { rows } = await pool.query(
    "SELECT respuesta->>'url_webpay' AS url, estado FROM pagos WHERE token_webpay = $1", [token]);
  if (!rows[0] || rows[0].estado !== 'iniciado') throw new AppError('Pago no encontrado o ya procesado', 404, 'PAGO_NO_ENCONTRADO');
  return { url: rows[0].url, token };
}

// ------------------------------------------------------------------ HU-03: retorno desde Webpay
// Transbank devuelve al cliente con uno de estos casos:
//   · token_ws                        → el cliente completó el formulario: hay que confirmar (commit)
//   · TBK_TOKEN (+ orden y sesión)    → el cliente anuló el pago en Webpay
//   · solo TBK_ORDEN_COMPRA           → se agotó el tiempo para pagar
// Devuelve { destino, resultado } para redirigir al cliente de vuelta a la app.
export async function procesarRetorno(params) {
  const tokenWs = params.token_ws;
  const tokenAnulado = params.TBK_TOKEN;
  const ordenCompra = params.TBK_ORDEN_COMPRA;

  if (tokenAnulado || (!tokenWs && ordenCompra)) {
    const { rows } = await pool.query(
      `UPDATE pagos SET estado = 'anulado', respuesta = respuesta || $3::jsonb
        WHERE estado = 'iniciado' AND (token_webpay = $1 OR orden_compra = $2)
        RETURNING solicitud_id, respuesta->>'volver_a' AS volver_a`,
      [tokenAnulado ?? null, ordenCompra ?? null, { motivo: tokenAnulado ? 'anulado_por_cliente' : 'tiempo_agotado' }]);
    return { destino: rows[0]?.volver_a ?? null, resultado: 'cancelado' };
  }
  if (!tokenWs) throw new AppError('Retorno de Webpay sin datos', 400, 'RETORNO_INVALIDO');

  const { rows } = await pool.query(
    "SELECT id, solicitud_id, monto, concepto, orden_compra, estado, respuesta->>'volver_a' AS volver_a FROM pagos WHERE token_webpay = $1",
    [tokenWs]);
  const pago = rows[0];
  if (!pago) throw new AppError('Pago no encontrado', 404, 'PAGO_NO_ENCONTRADO');
  // Si el navegador repite el retorno (recarga), no se vuelve a confirmar
  if (pago.estado !== 'iniciado') {
    return { destino: pago.volver_a, resultado: pago.estado === 'autorizado' ? 'aprobado' : 'rechazado' };
  }

  let confirmacion;
  try {
    confirmacion = await pasarela.confirmar(tokenWs);
  } catch (err) {
    await pool.query("UPDATE pagos SET estado = 'rechazado', respuesta = respuesta || $2::jsonb WHERE id = $1",
      [pago.id, { error: err.message }]);
    return { destino: pago.volver_a, resultado: 'rechazado' };
  }

  // El pago solo vale si Transbank lo autorizó por el monto y la orden exactos que se crearon
  const autorizado = confirmacion.response_code === 0 && confirmacion.status === 'AUTHORIZED'
    && Number(confirmacion.amount) === pago.monto && confirmacion.buy_order === pago.orden_compra;
  if (!autorizado) {
    await pool.query("UPDATE pagos SET estado = 'rechazado', respuesta = respuesta || $2::jsonb WHERE id = $1",
      [pago.id, { confirmacion }]);
    return { destino: pago.volver_a, resultado: 'rechazado' };
  }

  const resultado = await enTransaccion(async (db) => {
    const { rows: [s] } = await db.query(
      'SELECT id, estado, prestador_id FROM solicitudes WHERE id = $1 FOR UPDATE', [pago.solicitud_id]);

    if (s.estado !== ESTADO_ESPERADO[pago.concepto]) {
      // La solicitud cambió mientras el cliente pagaba (por ejemplo, la canceló): se devuelve el dinero
      await db.query("UPDATE pagos SET estado = 'anulado', respuesta = respuesta || $2::jsonb WHERE id = $1",
        [pago.id, { confirmacion, motivo: `solicitud_${s.estado}`, reembolso: 'solicitado' }]);
      return 'reembolsado';
    }

    await db.query("UPDATE pagos SET estado = 'autorizado', respuesta = respuesta || $2::jsonb WHERE id = $1",
      [pago.id, { confirmacion }]);
    // Aviso por correo al maestro: le pagaron la visita o el trabajo
    alConfirmar(db, () => avisar(s.id, pago.concepto === 'visita' ? 'visita_pagada' : 'pagada'));
    if (pago.concepto === 'visita') {
      // Visita pagada: queda retenida y el cliente recibe el código que dictará cuando llegue el prestador
      await db.query(
        "UPDATE solicitudes SET estado = 'visita_pagada', codigo_llegada = $2, intentos_codigo = 0 WHERE id = $1",
        [s.id, nuevoCodigoLlegada()]);
      await db.query(
        `INSERT INTO solicitud_eventos (solicitud_id, estado_anterior, estado_nuevo, detalle)
         VALUES ($1, 'visita_por_pagar', 'visita_pagada', $2)`,
        [s.id, `Webpay · visita · autorización ${confirmacion.authorization_code}`]);
    } else {
      await db.query("UPDATE solicitudes SET estado = 'pagada' WHERE id = $1", [s.id]);
      await db.query(
        `INSERT INTO solicitud_eventos (solicitud_id, estado_anterior, estado_nuevo, detalle)
         VALUES ($1, 'confirmada', 'pagada', $2)`,
        [s.id, `Webpay${pago.concepto === 'saldo' ? ' · saldo' : ''} · autorización ${confirmacion.authorization_code}`]);
    }

    // Ledger de garantía: el dinero queda "retenido" a favor del prestador hasta que se libere
    // (la visita, al llegar; el trabajo, en el cierre oficial). La comisión se cobra sobre cada pago.
    const comision = calcularComision(pago.monto);
    const { rows: [mov] } = await db.query(
      `INSERT INTO ledger_movimientos (solicitud_id, pago_id, prestador_id, monto_bruto, comision, monto_neto, concepto)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [s.id, pago.id, s.prestador_id, pago.monto, comision, pago.monto - comision, pago.concepto]);
    await db.query(
      `INSERT INTO ledger_eventos (movimiento_id, estado_anterior, estado_nuevo, monto)
       VALUES ($1, NULL, 'retenido', $2)`,
      [mov.id, pago.monto]);
    return 'aprobado';
  });

  if (resultado === 'reembolsado') {
    await pasarela.reembolsar(tokenWs, pago.monto).catch(() => {}); // se reintenta manualmente si falla
  }
  return { destino: pago.volver_a, resultado };
}
