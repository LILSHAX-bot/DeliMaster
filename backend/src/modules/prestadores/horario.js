import { z } from 'zod';

// Horario de atención del maestro: días (1 = lunes … 7 = domingo) y hora de inicio y fin
const hora = z.string({ error: 'Indica la hora' }).regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora con formato HH:MM');

export const esquemaHorario = z.object({
  dias: z.array(z.number().int().min(1).max(7), { error: 'Elige los días que trabajas' })
    .min(1, 'Elige al menos un día')
    .transform((ds) => [...new Set(ds)].sort()),
  desde: hora,
  hasta: hora,
}).refine((h) => h.hasta > h.desde, { path: ['hasta'], message: 'La hora de término debe ser después de la de inicio' });

// SQL que arma el horario de un prestador (alias p) para las respuestas de la API
export const sqlHorario = (p = 'p') => `json_build_object(
  'dias', ${p}.dias_atencion,
  'desde', to_char(${p}.hora_inicio, 'HH24:MI'),
  'hasta', to_char(${p}.hora_fin, 'HH24:MI'))`;
