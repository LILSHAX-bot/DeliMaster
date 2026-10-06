import { z } from 'zod';
import { esquemaComuna } from '../../utils/comunas.js';

// Contraseña: mínimo 8 caracteres con al menos una letra y un número.
// Máximo 72 porque Bcrypt ignora lo que sigue a los 72 bytes.
export const esquemaPassword = z.string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(72, 'La contraseña no puede superar los 72 caracteres')
  .regex(/[A-Za-zÁÉÍÓÚáéíóúÑñ]/, 'La contraseña debe incluir al menos una letra')
  .regex(/\d/, 'La contraseña debe incluir al menos un número');

const email = z.string().trim().toLowerCase()
  .pipe(z.email('El correo no es válido').max(254));

// Teléfono chileno: se aceptan formatos como +56912345678, 912345678 o "9 1234 5678".
const telefono = z.string().trim()
  .transform((t) => t.replace(/[\s-]/g, ''))
  .pipe(z.string().regex(/^(\+?56)?9\d{8}$/, 'El teléfono debe ser un celular chileno válido'));

export const esquemaRegistro = z.object({
  // El rol admin nunca se puede crear desde el registro público.
  rol: z.enum(['cliente', 'prestador'], { error: 'El rol debe ser cliente o prestador' }),
  nombre: z.string().trim().min(2, 'El nombre es muy corto').max(100),
  email,
  password: esquemaPassword,
  telefono: telefono.optional(),
  comuna: esquemaComuna.optional(),
});

export const esquemaLogin = z.object({
  email,
  password: z.string().min(1, 'Ingresa tu contraseña').max(72),
});
