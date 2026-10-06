import { Router } from 'express';
import { pool } from '../../db/pool.js';
import { COMUNAS_NUBLE } from '../../utils/comunas.js';

export const rutasCategorias = Router();

// Categorías habilitadas en la fase actual (para los filtros del catálogo)
rutasCategorias.get('/', async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT slug, nombre, tipo, requiere_verificacion, organismo
       FROM categorias WHERE activa ORDER BY tipo, nombre`);
  res.json({ categorias: rows });
});

export const rutasComunas = Router();

rutasComunas.get('/', (_req, res) => {
  res.json({ comunas: COMUNAS_NUBLE });
});
