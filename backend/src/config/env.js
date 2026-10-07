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

// En producción (PaaS) el proveedor entrega DATABASE_URL; en local se usan las variables DB_*.
function configBaseDatos(nombreBase) {
  if (process.env.DATABASE_URL && !esTest) {
    return { connectionString: process.env.DATABASE_URL };
  }
  return {
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 5432),
    user: process.env.DB_USER ?? 'postgres',
    password: process.env.DB_PASSWORD,
    database: nombreBase,
  };
}

export const config = {
  entorno: process.env.NODE_ENV ?? 'development',
  esTest,
  puerto: Number(process.env.PORT ?? 3000),
  // Las pruebas usan una base separada para no borrar datos de desarrollo.
  db: configBaseDatos(esTest ? (process.env.DB_NAME_TEST ?? 'delimaster_test') : (process.env.DB_NAME ?? 'delimaster')),
  jwtSecret: esTest ? (process.env.JWT_SECRET ?? 'secreto-de-pruebas') : requerida('JWT_SECRET'),
  jwtExpira: process.env.JWT_EXPIRA ?? '7d',
  comisionPorcentaje: Number(process.env.COMISION_PORCENTAJE ?? 12),
  // HU-05: minutos que tiene el prestador para aceptar o rechazar una asignación
  plazoRespuestaMin: Number(process.env.PLAZO_RESPUESTA_MIN ?? 30),
  // Horas que tiene el cliente para confirmar el cierre; después se cierra solo (protege al prestador)
  plazoCierreHoras: Number(process.env.PLAZO_CIERRE_HORAS ?? 72),
};

if (config.comisionPorcentaje < 10 || config.comisionPorcentaje > 15) {
  throw new Error('COMISION_PORCENTAJE debe estar entre 10 y 15, según el modelo de negocio');
}
