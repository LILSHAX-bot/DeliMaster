import { Router } from 'express';
import express from 'express';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { validar } from '../../middlewares/validar.js';
import { autenticar, autorizar } from '../../middlewares/autenticacion.js';
import { AppError } from '../../utils/AppError.js';
import * as servicio from './pagos.servicio.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// URL pública de la API tal como la llamó el cliente (sirve en cualquier red: casa, punto de acceso…)
const urlApi = (req) => `${req.protocol}://${req.get('host')}/api`;

// ------------------------------------------------------------------ /api/solicitudes/:id/pago
export const rutasPagoSolicitud = Router({ mergeParams: true });

const esquemaIniciar = z.object({
  volver_a: z.string().max(500, 'Dirección de retorno demasiado larga'),
});

rutasPagoSolicitud.post('/', autenticar, autorizar('cliente'), validar(esquemaIniciar), async (req, res) => {
  if (!UUID.test(req.params.id)) throw new AppError('Solicitud no encontrada', 404, 'SOLICITUD_NO_ENCONTRADA');
  if (!servicio.destinoPermitido(req.body.volver_a, req.get('host'))) {
    throw new AppError('Dirección de retorno no permitida', 422, 'RETORNO_NO_PERMITIDO');
  }
  res.status(201).json(await servicio.iniciar(req.usuario, req.params.id, { volverA: req.body.volver_a, urlApi: urlApi(req) }));
});

// ------------------------------------------------------------------ /api/pagos/webpay/...
export const rutasWebpay = Router();

// Página intermedia que envía al cliente al formulario de Webpay (Transbank exige un POST con token_ws)
rutasWebpay.get('/ir/:token', async (req, res) => {
  const { url, token } = await servicio.datosParaRedirigir(req.params.token);
  const nonce = randomBytes(16).toString('base64');
  // Política de seguridad específica: solo este script y solo enviar el formulario a Transbank
  res.setHeader('Content-Security-Policy',
    `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; form-action ${new URL(url).origin}`);
  const escapar = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  res.type('html').send(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Redirigiendo a Webpay…</title></head>
<body style="font-family:system-ui;text-align:center;padding:48px 16px;color:#1F2937">
  <p>Te estamos llevando a <strong>Webpay</strong> para pagar de forma segura…</p>
  <form id="f" method="post" action="${escapar(url)}">
    <input type="hidden" name="token_ws" value="${escapar(token)}">
    <button type="submit" style="padding:12px 24px;font-size:16px">Ir a pagar</button>
  </form>
  <script nonce="${nonce}">document.getElementById('f').submit();</script>
</body></html>`);
});

// Retorno desde Webpay: en integración llega por POST (formulario) y en producción puede llegar por GET
async function retorno(req, res) {
  const params = { ...req.query, ...(req.body ?? {}) };
  const { destino, resultado } = await servicio.procesarRetorno(params);
  if (!destino) {
    return res.type('html').send(`<p style="font-family:system-ui;padding:32px">Pago ${resultado}. Ya puedes volver a DeliMaster.</p>`);
  }
  const u = new URL(destino);
  u.searchParams.set('pago', resultado);
  res.redirect(303, u.toString());
}
rutasWebpay.post('/retorno', express.urlencoded({ extended: false }), retorno);
rutasWebpay.get('/retorno', retorno);
