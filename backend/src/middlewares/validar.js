import { AppError } from '../utils/AppError.js';

// Valida req.body contra un esquema zod y deja el resultado limpio en req.body.
// Los mensajes de error se devuelven por campo para que la app los muestre en el formulario.
export function validar(esquema) {
  return (req, _res, next) => {
    const resultado = esquema.safeParse(req.body ?? {});
    if (!resultado.success) {
      const campos = {};
      for (const issue of resultado.error.issues) {
        const campo = issue.path.join('.') || '_';
        campos[campo] ??= issue.message;
      }
      const err = new AppError('Hay datos inválidos en la solicitud', 422, 'DATOS_INVALIDOS');
      err.campos = campos;
      return next(err);
    }
    req.body = resultado.data;
    next();
  };
}
