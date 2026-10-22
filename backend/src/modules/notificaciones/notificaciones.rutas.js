import { Router } from 'express';
import { autenticar } from '../../middlewares/autenticacion.js';
import * as servicio from './notificaciones.servicio.js';

// /api/notificaciones: avisos de la persona (ambas apps)
export const rutasNotificaciones = Router();
rutasNotificaciones.use(autenticar);
rutasNotificaciones.get('/', async (req, res) => {
  res.json(await servicio.listar(req.usuario));
});
// Al abrir la lista de avisos, quedan todos como leídos
rutasNotificaciones.post('/leidas', async (req, res) => {
  res.json(await servicio.marcarLeidas(req.usuario));
});
