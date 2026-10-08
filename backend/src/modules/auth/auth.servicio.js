import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool, enTransaccion } from '../../db/pool.js';
import { config } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { registrarEventoSeguridad, ocultarCorreo } from '../../utils/seguridad.js';

const COSTO_BCRYPT = 12;
// Hash de referencia: se compara contra él cuando el correo no existe, para que la respuesta
// tarde lo mismo y no revele qué correos están registrados.
const HASH_FICTICIO = bcrypt.hashSync('contraseña-ficticia-para-tiempos', COSTO_BCRYPT);

// Datos que se pueden devolver al propio usuario. Nunca incluye password_hash.
const COLUMNAS_PUBLICAS = 'id, rol, nombre, email, telefono, comuna, creado_en';

export function firmarToken(usuario) {
  return jwt.sign({ rol: usuario.rol }, config.jwtSecret, {
    subject: usuario.id,
    // La sesión de administración dura menos (8 h por defecto) que la de las apps (7 días)
    expiresIn: usuario.rol === 'admin' ? config.jwtExpiraAdmin : config.jwtExpira,
    algorithm: 'HS256',
  });
}

export async function registrar({ rol, nombre, email, password, telefono, comuna }) {
  const passwordHash = await bcrypt.hash(password, COSTO_BCRYPT);
  try {
    const usuario = await enTransaccion(async (db) => {
      const { rows } = await db.query(
        `INSERT INTO usuarios (rol, nombre, email, telefono, password_hash, comuna)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING ${COLUMNAS_PUBLICAS}`,
        [rol, nombre, email, telefono ?? null, passwordHash, comuna ?? null],
      );
      // Un prestador tiene además su ficha profesional (se completa después en su perfil).
      if (rol === 'prestador') {
        await db.query('INSERT INTO prestadores (usuario_id) VALUES ($1)', [rows[0].id]);
      }
      return rows[0];
    });
    return { usuario, token: firmarToken(usuario) };
  } catch (err) {
    if (err.code === '23505') { // violación de índice único: el correo ya existe
      throw new AppError('Ya existe una cuenta con ese correo', 409, 'EMAIL_REGISTRADO');
    }
    throw err;
  }
}

export async function iniciarSesion({ email, password }) {
  const { rows } = await pool.query(
    `SELECT ${COLUMNAS_PUBLICAS}, password_hash, activo FROM usuarios WHERE lower(email) = $1`,
    [email],
  );
  const encontrado = rows[0];
  const coincide = await bcrypt.compare(password, encontrado?.password_hash ?? HASH_FICTICIO);

  // Mismo mensaje si el correo no existe o la contraseña es incorrecta (no revela cuentas).
  if (!encontrado || !coincide) {
    registrarEventoSeguridad('login_fallido', { email: ocultarCorreo(email), cuenta_existe: Boolean(encontrado) });
    throw new AppError('Correo o contraseña incorrectos', 401, 'CREDENCIALES_INVALIDAS');
  }
  if (!encontrado.activo) {
    registrarEventoSeguridad('login_cuenta_desactivada', { usuario: encontrado.id });
    throw new AppError('Esta cuenta está desactivada', 403, 'CUENTA_DESACTIVADA');
  }
  const { password_hash: _h, activo: _a, ...usuario } = encontrado;
  return { usuario, token: firmarToken(usuario) };
}

export async function obtenerPerfil(id) {
  const { rows } = await pool.query(
    `SELECT ${COLUMNAS_PUBLICAS} FROM usuarios WHERE id = $1 AND activo`,
    [id],
  );
  if (!rows[0]) throw new AppError('La cuenta no existe o fue desactivada', 401, 'SESION_INVALIDA');
  return rows[0];
}
