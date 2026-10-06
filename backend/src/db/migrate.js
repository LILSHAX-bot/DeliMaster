// Aplica, en orden, los archivos .sql de db/migrations que aún no se han ejecutado.
// Cada migración corre en su propia transacción: o se aplica completa o no se aplica.
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { pool } from './pool.js';

const carpeta = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

async function migrar() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      nombre      TEXT PRIMARY KEY,
      aplicada_en TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);

  const { rows } = await pool.query('SELECT nombre FROM schema_migrations');
  const aplicadas = new Set(rows.map((r) => r.nombre));
  const archivos = (await readdir(carpeta)).filter((f) => f.endsWith('.sql')).sort();

  let nuevas = 0;
  for (const archivo of archivos) {
    if (aplicadas.has(archivo)) continue;
    const sql = await readFile(path.join(carpeta, archivo), 'utf8');
    const cliente = await pool.connect();
    try {
      await cliente.query('BEGIN');
      await cliente.query(sql);
      await cliente.query('INSERT INTO schema_migrations (nombre) VALUES ($1)', [archivo]);
      await cliente.query('COMMIT');
      console.log(`✔ ${archivo}`);
      nuevas++;
    } catch (err) {
      await cliente.query('ROLLBACK');
      console.error(`✘ ${archivo}: ${err.message}`);
      throw err;
    } finally {
      cliente.release();
    }
  }
  console.log(nuevas ? `${nuevas} migración(es) aplicada(s).` : 'La base de datos ya está al día.');
}

migrar()
  .catch(() => { process.exitCode = 1; })
  .finally(() => pool.end());
