import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { pool, enTransaccion } from '../../db/pool.js';
import { config } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { HORARIO_POR_DEFECTO } from '../prestadores/horario.js';
import { registrarEventoSeguridad, ocultarCorreo } from '../../utils/seguridad.js';
import { enviarCorreo } from '../../utils/correo.js';

const COSTO_BCRYPT = 12;
// Hash de referencia: se compara contra él cuando el correo no existe, para que la respuesta
// tarde lo mismo y no revele qué correos están registrados.
const HASH_FICTICIO = bcrypt.hashSync('contraseña-ficticia-para-tiempos', COSTO_BCRYPT);

// Versión vigente de los Términos de uso y la Política de privacidad. Al publicar una nueva,
// las apps vuelven a pedir la aceptación a cada persona.
export const VERSION_TERMINOS = '1.2';

// Recuperación de contraseña: código de 6 dígitos, 15 minutos de vigencia y 5 intentos
const MINUTOS_CODIGO = 15;
const INTENTOS_CODIGO = 5;

// Datos que se pueden devolver al propio usuario. Nunca incluye password_hash.
const COLUMNAS_PUBLICAS = 'id, rol, nombre, email, telefono, comuna, creado_en, terminos_version';

const publico = (u) => ({ ...u, terminos_pendientes: u.terminos_version !== VERSION_TERMINOS });

export function firmarToken(usuario) {
  return jwt.sign({ rol: usuario.rol }, config.jwtSecret, {
    subject: usuario.id,
    // La sesión de administración dura menos (8 h por defecto) que la de las apps (7 días)
    expiresIn: usuario.rol === 'admin' ? config.jwtExpiraAdmin : config.jwtExpira,
    algorithm: 'HS256',
  });
}

export async function registrar({ rol, nombre, email, password, telefono, comuna, horario }) {
  const passwordHash = await bcrypt.hash(password, COSTO_BCRYPT);
  try {
    const usuario = await enTransaccion(async (db) => {
      const { rows } = await db.query(
        `INSERT INTO usuarios (rol, nombre, email, telefono, password_hash, comuna, terminos_version, terminos_aceptados_en)
         VALUES ($1, $2, $3, $4, $5, $6, $7, now())
         RETURNING ${COLUMNAS_PUBLICAS}`,
        [rol, nombre, email, telefono ?? null, passwordHash, comuna ?? null, VERSION_TERMINOS],
      );
      // Un prestador tiene además su ficha profesional (se completa después en su perfil).
      if (rol === 'prestador') {
        // Días y horario de atención: los que eligió o, si no, todos los días de 08:00 a medianoche
        const h = { ...HORARIO_POR_DEFECTO, ...horario };
        await db.query(
          `INSERT INTO prestadores (usuario_id, dias_atencion, hora_inicio, hora_fin) VALUES ($1, $2, $3, $4)`,
          [rows[0].id, h.dias, h.desde, h.hasta]);
      }
      return rows[0];
    });
    return { usuario: publico(usuario), token: firmarToken(usuario) };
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
  return { usuario: publico(usuario), token: firmarToken(usuario) };
}

export async function obtenerPerfil(id) {
  const { rows } = await pool.query(
    `SELECT ${COLUMNAS_PUBLICAS} FROM usuarios WHERE id = $1 AND activo`,
    [id],
  );
  if (!rows[0]) throw new AppError('La cuenta no existe o fue desactivada', 401, 'SESION_INVALIDA');
  return publico(rows[0]);
}

// ------------------------------------------------------------------ términos y perfil
export async function aceptarTerminos(id, { version }) {
  if (version !== VERSION_TERMINOS) {
    throw new AppError('Hay una versión más reciente de los términos; vuelve a abrirlos', 409, 'TERMINOS_DESACTUALIZADOS');
  }
  await pool.query(
    'UPDATE usuarios SET terminos_version = $2, terminos_aceptados_en = now() WHERE id = $1', [id, version]);
  return obtenerPerfil(id);
}

// Nombre, celular y comuna (el correo identifica la cuenta y no se cambia aquí)
export async function actualizarPerfil(id, datos) {
  const campos = [];
  const valores = [id];
  for (const columna of ['nombre', 'telefono', 'comuna']) {
    if (columna in datos) {
      valores.push(datos[columna]);
      campos.push(`${columna} = $${valores.length}`);
    }
  }
  await pool.query(`UPDATE usuarios SET ${campos.join(', ')} WHERE id = $1`, valores);
  return obtenerPerfil(id);
}

// ------------------------------------------------------------------ contraseña
// Guarda la nueva contraseña y cierra todas las sesiones anteriores (los tokens emitidos antes
// dejan de valer). Devuelve un token nuevo para que quien la cambió siga con su sesión.
async function guardarPassword(db, id, nueva) {
  const hash = await bcrypt.hash(nueva, COSTO_BCRYPT);
  const { rows } = await db.query(
    `UPDATE usuarios SET password_hash = $2, sesiones_desde = date_trunc('second', now())
      WHERE id = $1 RETURNING ${COLUMNAS_PUBLICAS}`, [id, hash]);
  return { usuario: publico(rows[0]), token: firmarToken(rows[0]) };
}

export async function cambiarPassword(id, { actual, nueva }) {
  const { rows } = await pool.query('SELECT password_hash FROM usuarios WHERE id = $1', [id]);
  if (!rows[0] || !(await bcrypt.compare(actual, rows[0].password_hash))) {
    registrarEventoSeguridad('cambio_password_fallido', { usuario: id });
    const err = new AppError('La contraseña actual no es correcta', 422, 'DATOS_INVALIDOS');
    err.campos = { actual: 'La contraseña actual no es correcta' };
    throw err;
  }
  const resultado = await guardarPassword(pool, id, nueva);
  registrarEventoSeguridad('password_cambiada', { usuario: id });
  return resultado;
}

const hashCodigo = (usuarioId, codigo) => createHash('sha256').update(`${usuarioId}:${codigo}`).digest('hex');

// Paso 1: se envía un código al correo. La respuesta es siempre la misma, exista o no la cuenta.
export async function solicitarRecuperacion({ email }) {
  const { rows } = await pool.query('SELECT id, nombre FROM usuarios WHERE lower(email) = $1 AND activo', [email]);
  const usuario = rows[0];
  registrarEventoSeguridad('recuperacion_solicitada', { email: ocultarCorreo(email), cuenta_existe: Boolean(usuario) });
  if (!usuario) return;

  // Un código nuevo anula los anteriores
  await pool.query('UPDATE codigos_recuperacion SET usado_en = now() WHERE usuario_id = $1 AND usado_en IS NULL', [usuario.id]);
  const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await pool.query(
    `INSERT INTO codigos_recuperacion (usuario_id, codigo_hash, expira_en)
     VALUES ($1, $2, now() + make_interval(mins => $3))`, [usuario.id, hashCodigo(usuario.id, codigo), MINUTOS_CODIGO]);
  try {
    await enviarCorreo({
      para: email,
      asunto: `Tu código de DeliMaster: ${codigo}`,
      texto: `Hola ${usuario.nombre.split(' ')[0]}:\n\nTu código para crear una nueva contraseña es ${codigo}.\n`
        + `Vence en ${MINUTOS_CODIGO} minutos y solo se puede usar una vez.\n\n`
        + 'Si no lo pediste, ignora este correo: tu contraseña no cambia.\n\nEquipo DeliMaster',
    });
  } catch (err) {
    registrarEventoSeguridad('correo_no_enviado', { usuario: usuario.id, error: err.message });
  }
}

// Paso 2: con el código y la nueva contraseña se recupera la cuenta (y se inicia sesión)
export async function restablecerPassword({ email, codigo, nueva }) {
  const invalido = () => new AppError('El código no es válido o ya venció. Pide uno nuevo.', 400, 'CODIGO_INVALIDO');
  const { rows: [usuario] } = await pool.query('SELECT id FROM usuarios WHERE lower(email) = $1 AND activo', [email]);
  if (!usuario) throw invalido();
  const { rows: [registro] } = await pool.query(
    `SELECT id, codigo_hash, intentos FROM codigos_recuperacion
      WHERE usuario_id = $1 AND usado_en IS NULL AND expira_en > now()
      ORDER BY creado_en DESC LIMIT 1`, [usuario.id]);
  if (!registro) throw invalido();

  const esperado = Buffer.from(registro.codigo_hash);
  const recibido = Buffer.from(hashCodigo(usuario.id, codigo));
  if (!timingSafeEqual(esperado, recibido)) {
    // Cada intento fallido cuenta; al quinto, el código queda anulado
    await pool.query(
      `UPDATE codigos_recuperacion SET intentos = intentos + 1,
              usado_en = CASE WHEN intentos + 1 >= $2 THEN now() ELSE usado_en END
        WHERE id = $1`, [registro.id, INTENTOS_CODIGO]);
    registrarEventoSeguridad('codigo_recuperacion_incorrecto', { usuario: usuario.id, intento: registro.intentos + 1 });
    throw invalido();
  }

  return enTransaccion(async (db) => {
    // Marcar como usado y cambiar la contraseña en la misma transacción: el código sirve una sola vez
    const { rowCount } = await db.query(
      'UPDATE codigos_recuperacion SET usado_en = now() WHERE id = $1 AND usado_en IS NULL', [registro.id]);
    if (!rowCount) throw invalido();
    const resultado = await guardarPassword(db, usuario.id, nueva);
    registrarEventoSeguridad('password_restablecida', { usuario: usuario.id });
    return resultado;
  });
}
