// Utilidades para pruebas que usan la base de datos de pruebas (DB_NAME_TEST).
process.env.NODE_ENV = 'test';

const password = process.env.DB_PASSWORD;
export const hayBaseDeDatos = Boolean(password) && !password.startsWith('ESCRIBE_AQUI');
export const motivoOmision = 'Sin DB_PASSWORD en .env: se omiten las pruebas con base de datos';

export async function prepararBase() {
  const { pool } = await import('../../src/db/pool.js');
  const { migrar } = await import('../../src/db/migrate.js');
  await migrar(pool, { silencioso: true });
  return pool;
}

// Deja las tablas de datos vacías entre pruebas (las categorías iniciales se conservan).
export async function limpiarBase(pool) {
  await pool.query('TRUNCATE usuarios RESTART IDENTITY CASCADE');
}
