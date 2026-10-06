// Configuración centralizada. Falla al iniciar si falta una variable obligatoria,
// en vez de fallar más tarde en medio de una operación.

function requerida(nombre) {
  const valor = process.env[nombre];
  if (!valor) {
    throw new Error(`Falta la variable de entorno obligatoria ${nombre} (ver .env.example)`);
  }
  return valor;
}

const esTest = process.env.NODE_ENV === 'test';

export const config = {
  entorno: process.env.NODE_ENV ?? 'development',
  puerto: Number(process.env.PORT ?? 3000),
  // En pruebas unitarias la base de datos puede no existir; las pruebas que la usen la exigirán.
  databaseUrl: esTest ? process.env.DATABASE_URL : requerida('DATABASE_URL'),
  jwtSecret: esTest ? (process.env.JWT_SECRET ?? 'secreto-de-pruebas') : requerida('JWT_SECRET'),
  comisionPorcentaje: Number(process.env.COMISION_PORCENTAJE ?? 12),
};

if (config.comisionPorcentaje < 10 || config.comisionPorcentaje > 15) {
  throw new Error('COMISION_PORCENTAJE debe estar entre 10 y 15, según el modelo de negocio');
}
