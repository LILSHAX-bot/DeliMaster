import { z } from 'zod';
import { esquemaComuna } from '../../utils/comunas.js';

const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/, 'Categoría no válida');

// HU-01: filtros del catálogo
export const esquemaCatalogo = z.object({
  categoria: slug.optional(),
  comuna: esquemaComuna.optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(50).default(20),
});

// Ficha que edita el propio prestador
export const esquemaFicha = z.object({
  descripcion: z.string().trim().max(600, 'La descripción no puede superar 600 caracteres').optional(),
  comunas_atendidas: z.array(esquemaComuna)
    .min(1, 'Indica al menos una comuna')
    .max(21)
    .transform((cs) => [...new Set(cs)])
    .optional(),
  categorias: z.array(slug)
    .min(1, 'Indica al menos una categoría')
    .max(10)
    .transform((cs) => [...new Set(cs)])
    .optional(),
  disponible: z.boolean().optional(),
}).refine((f) => Object.keys(f).length > 0, 'No hay cambios que guardar');
