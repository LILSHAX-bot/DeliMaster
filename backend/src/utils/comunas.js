import { z } from 'zod';

// Las 21 comunas de la Región de Ñuble (alcance geográfico del proyecto).
export const COMUNAS_NUBLE = [
  'Bulnes', 'Chillán', 'Chillán Viejo', 'Cobquecura', 'Coelemu', 'Coihueco', 'El Carmen',
  'Ninhue', 'Ñiquén', 'Pemuco', 'Pinto', 'Portezuelo', 'Quillón', 'Quirihue', 'Ránquil',
  'San Carlos', 'San Fabián', 'San Ignacio', 'San Nicolás', 'Treguaco', 'Yungay',
];

// "CHILLAN", "chillán" o " Chillán " → misma clave
export function clave(texto) {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().replace(/\s+/g, ' ').toLowerCase();
}

const porClave = new Map(COMUNAS_NUBLE.map((c) => [clave(c), c]));

// Devuelve el nombre oficial de la comuna, o null si no pertenece a Ñuble.
export function normalizarComuna(texto) {
  return typeof texto === 'string' ? (porClave.get(clave(texto)) ?? null) : null;
}

export const esquemaComuna = z.string()
  .transform(normalizarComuna)
  .refine((c) => c !== null, 'La comuna debe pertenecer a la Región de Ñuble');
