import pg from 'pg';
import { config } from '../config/env.js';

export const pool = new pg.Pool(config.db);

// Ejecuta `fn` dentro de una transacción: si algo falla, se revierte todo.
// Se usa en cada operación que escribe en más de una tabla (y en todo lo que mueva dinero).
export async function enTransaccion(fn) {
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const resultado = await fn(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (err) {
    await cliente.query('ROLLBACK');
    throw err;
  } finally {
    cliente.release();
  }
}
