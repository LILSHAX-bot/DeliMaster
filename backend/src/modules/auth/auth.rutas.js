import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { validar } from '../../middlewares/validar.js';
import { autenticar } from '../../middlewares/autenticacion.js';
import { config } from '../../config/env.js';
import { esquemaRegistro, esquemaLogin } from './auth.esquemas.js';
import * as servicio from './auth.servicio.js';

export const rutasAuth = Router();

// Freno contra ataques de fuerza bruta (OWASP): 10 intentos cada 15 minutos por IP.
const limitador = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skip: () => config.esTest,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { codigo: 'DEMASIADOS_INTENTOS', mensaje: 'Demasiados intentos, espera unos minutos' } },
});

// HU-10: registro de cliente o prestador
rutasAuth.post('/registro', limitador, validar(esquemaRegistro), async (req, res) => {
  const resultado = await servicio.registrar(req.body);
  res.status(201).json(resultado);
});

// HU-10: inicio de sesión
rutasAuth.post('/login', limitador, validar(esquemaLogin), async (req, res) => {
  res.json(await servicio.iniciarSesion(req.body));
});

// Datos del usuario de la sesión actual (la app lo usa al abrirse)
rutasAuth.get('/yo', autenticar, async (req, res) => {
  res.json({ usuario: await servicio.obtenerPerfil(req.usuario.id) });
});
