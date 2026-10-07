import { z } from 'zod';
import { esquemaComuna } from '../../utils/comunas.js';

const descripcion = z.string().trim()
  .min(8, 'Cuéntanos un poco más de lo que necesitas')
  .max(1000, 'La descripción no puede superar 1000 caracteres');

const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/, 'Categoría no válida');

export const esquemaInterpretar = z.object({ descripcion });

export const esquemaCrear = z.object({
  // UUID generado en el celular: permite reenviar sin duplicar (HU-12)
  id: z.uuid('El identificador de la solicitud no es válido'),
  descripcion,
  // Si el cliente corrigió lo que entendió el sistema, manda las categorías elegidas
  categorias: z.array(slug).min(1).max(5).transform((cs) => [...new Set(cs)]).optional(),
  comuna: esquemaComuna.optional(),
  latitud: z.number().min(-90).max(90).optional(),
  longitud: z.number().min(-180).max(180).optional(),
  creado_en_dispositivo: z.iso.datetime({ offset: true }).optional(),
});

export const esquemaAsignar = z.object({
  prestador_id: z.uuid('Prestador no válido'),
});

export const esquemaResponder = z.object({
  aceptar: z.boolean({ error: 'Indica si aceptas o rechazas el trabajo' }),
  // Precio en pesos chilenos (enteros) que el prestador propone al aceptar
  precio: z.number().int('El precio debe ser un número entero de pesos')
    .min(1000, 'El precio mínimo es $1.000').max(10_000_000, 'El precio es demasiado alto').optional(),
}).refine((r) => !r.aceptar || r.precio !== undefined, {
  path: ['precio'],
  message: 'Indica el precio del trabajo para aceptarlo',
});

export const esquemaCancelar = z.object({
  motivo: z.string().trim().max(300).optional(),
});

export const esquemaListado = z.object({
  estado: z.enum(['creada', 'asignada', 'confirmada', 'pagada', 'finalizada', 'cerrada', 'cancelada', 'en_disputa']).optional(),
});

export const esquemaReportar = z.object({
  motivo: z.string().trim().min(10, 'Cuéntanos qué pasó (al menos 10 caracteres)').max(500),
});

// HU-06: calificación de 1 a 5 estrellas con comentario opcional
export const esquemaResena = z.object({
  estrellas: z.number().int('La calificación debe ser un número entero').min(1, 'Mínimo 1 estrella').max(5, 'Máximo 5 estrellas'),
  comentario: z.string().trim().max(500, 'El comentario no puede superar 500 caracteres').optional(),
});
