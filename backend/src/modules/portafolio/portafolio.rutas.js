import { Router } from 'express';
import express from 'express';
import { z } from 'zod';
import { validar } from '../../middlewares/validar.js';
import { autenticar, autorizar } from '../../middlewares/autenticacion.js';
import { limiteFotos } from '../../middlewares/limites.js';
import { AppError } from '../../utils/AppError.js';
import { urlApi } from '../../utils/seguridad.js';
import * as servicio from './portafolio.servicio.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fotoId = (valor) => {
  if (!UUID.test(valor)) throw new AppError('Foto no encontrada', 404, 'FOTO_NO_ENCONTRADA');
  return valor;
};

// ------------------------------------------------------------------ /api/prestadores/yo/portafolio
// Se monta antes del lector JSON general para aceptar fotos de hasta ~6 MB solo en esta ruta.
export const rutasPortafolio = Router();
rutasPortafolio.use(autenticar, autorizar('prestador'));

rutasPortafolio.get('/', async (req, res) => {
  res.json(await servicio.listar(req.usuario.id, urlApi(req)));
});

rutasPortafolio.post('/', limiteFotos, express.json({ limit: '9mb' }),
  validar(z.object({
    imagen_base64: z.string().min(100, 'Falta la foto'),
    descripcion: z.string().trim().max(120, 'La descripción no puede superar 120 caracteres').optional(),
  })),
  async (req, res) => {
    res.status(201).json(await servicio.agregar(req.usuario.id, req.body, urlApi(req)));
  });

rutasPortafolio.delete('/:fotoId', async (req, res) => {
  res.json(await servicio.eliminar(req.usuario.id, fotoId(req.params.fotoId), urlApi(req)));
});

// ------------------------------------------------------------------ /api/portafolio/:id/imagen
// Públicas, como el perfil del maestro
export const rutasImagenPortafolio = Router();
rutasImagenPortafolio.get('/:id/imagen', async (req, res) => {
  const { buffer, mime } = await servicio.imagen(fotoId(req.params.id));
  res.set('Cross-Origin-Resource-Policy', 'cross-origin');
  res.set('Cache-Control', 'public, max-age=86400').type(mime).send(buffer);
});
