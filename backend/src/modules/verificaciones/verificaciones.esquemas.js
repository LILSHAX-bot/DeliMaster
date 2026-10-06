import { z } from 'zod';

export const esquemaSolicitud = z.object({
  categoria: z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/, 'Categoría no válida'),
  numero_registro: z.string().trim()
    .min(3, 'Ingresa el número de registro o licencia')
    .max(40, 'El número de registro es demasiado largo'),
});

export const esquemaFiltroAdmin = z.object({
  estado: z.enum(['pendiente', 'aprobada', 'rechazada']).default('pendiente'),
});

export const esquemaResolucion = z.object({
  decision: z.enum(['aprobada', 'rechazada'], { error: 'La decisión debe ser aprobada o rechazada' }),
  fuente_url: z.url('La fuente debe ser una URL válida').max(500).optional(),
  observacion: z.string().trim().min(5, 'La observación es muy corta').max(500).optional(),
}).refine((r) => r.decision !== 'rechazada' || r.observacion, {
  path: ['observacion'],
  message: 'Indica al prestador el motivo del rechazo',
});
