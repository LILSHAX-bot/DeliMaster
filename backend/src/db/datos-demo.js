// Carga datos de demostración en la base de DESARROLLO (nunca en producción).
// Uso: npm run db:demo   ·   Todas las cuentas usan la contraseña CLAVE_DEMO.
import bcrypt from 'bcryptjs';
import { pool, enTransaccion } from './pool.js';

const CLAVE_DEMO = 'demo1234';

const prestadores = [
  { nombre: 'Juan Soto', email: 'juan.soto@demo.cl', descripcion: 'Electricista autorizado SEC clase D. Tableros, enchufes y fallas eléctricas.',
    comunas: ['Chillán', 'Chillán Viejo'], categorias: ['electricidad'], verificar: 'electricidad', promedio: 4.8, resenas: 32 },
  { nombre: 'María Fuentes', email: 'maria.fuentes@demo.cl', descripcion: 'Instalaciones eléctricas domiciliarias y certificación TE1.',
    comunas: ['Chillán', 'San Carlos'], categorias: ['electricidad'], verificar: 'electricidad', promedio: 4.9, resenas: 8 },
  { nombre: 'Pedro Muñoz', email: 'pedro.munoz@demo.cl', descripcion: 'Electricista (verificación SEC en trámite).',
    comunas: ['Chillán'], categorias: ['electricidad'], verificar: null, promedio: 0, resenas: 0 },
  { nombre: 'Luis Contreras', email: 'luis.contreras@demo.cl', descripcion: 'Poda de altura con equipo de seguridad y motosierra propia. Cuadrilla de 3 personas.',
    comunas: ['Coihueco', 'Pinto', 'Chillán'], categorias: ['poda-altura'], verificar: null, promedio: 4.6, resenas: 15 },
  { nombre: 'Agrícola Ñuble Sur', email: 'contacto@agricolanuble.demo.cl', descripcion: 'Contratista agrícola: poda y manejo de arboledas en predios rurales.',
    comunas: ['San Carlos', 'Ñiquén', 'San Fabián'], categorias: ['poda-altura'], verificar: null, promedio: 0, resenas: 0 },
];

async function cargar() {
  const hash = await bcrypt.hash(CLAVE_DEMO, 10);
  await enTransaccion(async (db) => {
    const existe = await db.query("SELECT 1 FROM usuarios WHERE email LIKE '%demo.cl' LIMIT 1");
    if (existe.rowCount) {
      console.log('• Los datos de demostración ya estaban cargados');
      return;
    }
    await db.query(
      `INSERT INTO usuarios (rol, nombre, email, password_hash, comuna)
       VALUES ('cliente', 'Ana Pérez', 'ana.perez@demo.cl', $1, 'Chillán'),
              ('admin', 'Administrador DeliMaster', 'admin@demo.cl', $1, 'Chillán')`, [hash]);

    for (const p of prestadores) {
      const { rows } = await db.query(
        `INSERT INTO usuarios (rol, nombre, email, telefono, password_hash, comuna)
         VALUES ('prestador', $1, $2, '912345678', $3, $4) RETURNING id`,
        [p.nombre, p.email, hash, p.comunas[0]]);
      const id = rows[0].id;
      await db.query(
        `INSERT INTO prestadores (usuario_id, descripcion, comunas_atendidas, calificacion_promedio, total_resenas, trabajos_cerrados)
         VALUES ($1, $2, $3, $4, $5, $5)`, [id, p.descripcion, p.comunas, p.promedio, p.resenas]);
      await db.query(
        `INSERT INTO prestador_categorias (prestador_id, categoria_id)
         SELECT $1, id FROM categorias WHERE slug = ANY ($2)`, [id, p.categorias]);
      if (p.verificar) {
        await db.query(
          `INSERT INTO verificaciones (prestador_id, categoria_id, organismo, numero_registro, codigo_certificado,
                                       estado, fuente_url, revisado_en, vence_en)
           SELECT $1, id, organismo, 'DEMO-0001', 'DEMO-QR-0001', 'aprobada', 'https://www.sec.cl', now(), current_date + 75
             FROM categorias WHERE slug = $2`,
          [id, p.verificar]);
      }
    }
    console.log(`✔ Cargados 1 cliente, 1 administrador y ${prestadores.length} prestadores (contraseña: ver CLAVE_DEMO en este archivo)`);
  });
}

try {
  await cargar();
} catch (err) {
  console.error(`✘ ${err.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
