import { Router } from 'express';
import { validar } from '../../middlewares/validar.js';
import { autenticar } from '../../middlewares/autenticacion.js';
import { limiteAutenticacionIp, limiteLoginCuenta } from '../../middlewares/limites.js';
import { esquemaRegistro, esquemaLogin } from './auth.esquemas.js';
import * as servicio from './auth.servicio.js';

export const rutasAuth = Router();

// Freno contra fuerza bruta (OWASP API2): por IP y, en el inicio de sesión, también por cuenta
// HU-10: registro de cliente o prestador
rutasAuth.post('/registro', limiteAutenticacionIp, validar(esquemaRegistro), async (req, res) => {
  const resultado = await servicio.registrar(req.body);
  res.status(201).json(resultado);
});

// HU-10: inicio de sesión
rutasAuth.post('/login', limiteAutenticacionIp, limiteLoginCuenta, validar(esquemaLogin), async (req, res) => {
  res.json(await servicio.iniciarSesion(req.body));
});

// Datos del usuario de la sesión actual (la app lo usa al abrirse)
rutasAuth.get('/yo', autenticar, async (req, res) => {
  res.json({ usuario: await servicio.obtenerPerfil(req.usuario.id) });
});
