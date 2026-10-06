import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

// Exige un JWT válido en el encabezado "Authorization: Bearer <token>".
// Deja en req.usuario el id y el rol del usuario autenticado.
export function autenticar(req, _res, next) {
  const [tipo, token] = (req.headers.authorization ?? '').split(' ');
  if (tipo !== 'Bearer' || !token) {
    return next(new AppError('Debes iniciar sesión', 401, 'NO_AUTENTICADO'));
  }
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    req.usuario = { id: payload.sub, rol: payload.rol };
    next();
  } catch (err) {
    const expirado = err.name === 'TokenExpiredError';
    next(new AppError(expirado ? 'La sesión expiró, vuelve a iniciar sesión' : 'Sesión inválida',
      401, expirado ? 'SESION_EXPIRADA' : 'SESION_INVALIDA'));
  }
}

// Restringe una ruta a ciertos roles. Usar siempre después de autenticar.
export function autorizar(...roles) {
  return (req, _res, next) => {
    if (!roles.includes(req.usuario?.rol)) {
      return next(new AppError('No tienes permiso para esta acción', 403, 'SIN_PERMISO'));
    }
    next();
  };
}
