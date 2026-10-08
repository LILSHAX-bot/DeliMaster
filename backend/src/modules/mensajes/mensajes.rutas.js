import { Router } from 'express';
import { z } from 'zod';
import { validar } from '../../middlewares/validar.js';
import { autenticar } from '../../middlewares/autenticacion.js';
import { AppError } from '../../utils/AppError.js';
import * as servicio from './mensajes.servicio.js';
import { limiteMensajes } from '../../middlewares/limites.js';

// Montado en /api/solicitudes/:id/mensajes
export const rutasMensajes = Router({ mergeParams: true });
rutasMensajes.use(autenticar);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function idValido(req) {
  if (!UUID.test(req.params.id)) throw new AppError('Solicitud no encontrada', 404, 'SOLICITUD_NO_ENCONTRADA');
  return req.params.id;
}

const esquemaMensaje = z.object({
  contenido: z.string().trim().min(1, 'Escribe un mensaje').max(1000, 'El mensaje es demasiado largo'),
});

rutasMensajes.get('/', async (req, res) => {
  res.json(await servicio.listar(req.usuario, idValido(req)));
});

// HU-04: enviar un mensaje (pasa por el filtro anti-fuga)
rutasMensajes.post('/', limiteMensajes, validar(esquemaMensaje), async (req, res) => {
  res.status(201).json(await servicio.enviar(req.usuario, idValido(req), req.body.contenido));
});
