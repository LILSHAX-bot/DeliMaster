import { describe, test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import request from 'supertest';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { hayBaseDeDatos, motivoOmision, prepararBase, limpiarBase, partirNombre } from './helpers/db.js';
import { revisarFoto } from '../src/utils/imagenes.js';

// Las fotos de prueba se guardan en carpetas temporales, no en backend/uploads
process.env.CARPETA_EVIDENCIAS = path.join(os.tmpdir(), `delimaster-fotos-${process.pid}`);
process.env.CARPETA_PORTAFOLIO = path.join(os.tmpdir(), `delimaster-portafolio-${process.pid}`);

// Una foto JPEG real de 2000×1500, con o sin datos de cámara
async function foto({ exif } = {}) {
  let img = sharp({ create: { width: 2000, height: 1500, channels: 3, background: { r: 90, g: 140, b: 60 } } });
  if (exif) img = img.withExif({ IFD0: exif });
  return (await img.jpeg({ quality: 70 }).toBuffer()).toString('base64');
}
const DIA = 86_400_000;
const CHILLAN = { latitud: -36.6066, longitud: -72.1034 };
const SANTIAGO = { latitud: -33.4489, longitud: -70.6693 };

describe('Fotos en WebP, revisión de datos de cámara y límite al pedir', { skip: !hayBaseDeDatos && motivoOmision }, () => {
  let app, pool;
  let n = 0;
  let cliente, prestador, solicitudId, FOTO;

  before(async () => {
    pool = await prepararBase();
    const { crearApp } = await import('../src/app.js');
    app = crearApp();
    FOTO = await foto();
  });
  // La conexión se cierra al final del archivo (la usa también el portafolio)

  async function registrar(rol, nombre) {
    n++;
    const { body } = await request(app).post('/api/auth/registro')
      .send({ rol, ...partirNombre(nombre), email: `f${n}@test.cl`, password: 'clave1234', acepta_terminos: true, comuna: 'Chillán' });
    return { id: body.usuario.id, token: body.token };
  }
  const como = (u) => (req) => req.set('Authorization', `Bearer ${u.token}`);
  const subir = (u, cuerpo = { imagen_base64: FOTO }) =>
    como(u)(request(app).post(`/api/solicitudes/${solicitudId}/fotos`)).send(cuerpo);
  const listar = async (u) => (await como(u)(request(app).get(`/api/solicitudes/${solicitudId}/fotos`))).body;
  const estado = (e) => pool.query('UPDATE solicitudes SET estado = $2 WHERE id = $1', [solicitudId, e]);

  beforeEach(async () => {
    await limpiarBase(pool);
    cliente = await registrar('cliente', 'Ana Pérez');
    prestador = await registrar('prestador', 'Luis Poda');
    await como(prestador)(request(app).put('/api/prestadores/yo')).send({ categorias: ['poda-altura'], comunas_atendidas: ['Chillán'] });
    solicitudId = randomUUID();
    await como(cliente)(request(app).post('/api/solicitudes')).send({
      id: solicitudId, descripcion: 'Necesito podar un árbol alto', comuna: 'Chillán', direccion: 'Av. Libertad 1234', ...CHILLAN,
    });
    await como(cliente)(request(app).post(`/api/solicitudes/${solicitudId}/asignar`)).send({ prestador_id: prestador.id });
  });

  test('la foto se guarda en WebP de hasta 1600 px y sin metadatos', async () => {
    const res = await subir(cliente, { imagen_base64: await foto({ exif: { Make: 'Samsung', Model: 'SM-A546E' } }) });
    assert.equal(res.status, 201);
    const { rows: [f] } = await pool.query('SELECT archivo FROM evidencias WHERE solicitud_id = $1', [solicitudId]);
    assert.match(f.archivo, /\.webp$/);
    const meta = await sharp(await readFile(path.join(process.env.CARPETA_EVIDENCIAS, f.archivo))).metadata();
    assert.equal(meta.format, 'webp');
    assert.equal(meta.width, 1600);
    assert.equal(meta.exif, undefined, 'el archivo guardado no conserva los datos de cámara');
    const imagen = await request(app).get(new URL(res.body.fotos[0].url).pathname + new URL(res.body.fotos[0].url).search);
    assert.equal(imagen.headers['content-type'], 'image/webp');
  });

  test('al pedir el trabajo el cliente adjunta hasta 2 fotos; con el trabajo en curso puede enviar más', async () => {
    assert.equal((await subir(cliente)).status, 201);
    assert.equal((await subir(cliente)).status, 201);
    const tercera = await subir(cliente);
    assert.equal(tercera.status, 409);
    assert.equal(tercera.body.error.codigo, 'LIMITE_FOTOS');
    assert.match(tercera.body.error.mensaje, /hasta 2 fotos/);
    assert.equal((await listar(cliente)).maximo_por_persona, 2);
    // El chat también cuenta mientras espera al maestro
    const chat = await como(cliente)(request(app).post(`/api/solicitudes/${solicitudId}/mensajes/foto`)).send({ imagen_base64: FOTO });
    assert.equal(chat.status, 409);

    await estado('pagada');
    assert.equal((await listar(cliente)).maximo_por_persona, 6);
    for (let i = 0; i < 4; i++) assert.equal((await subir(cliente)).status, 201);
    assert.equal((await subir(cliente)).status, 409, 'máximo 6 por persona');
  });

  test('una captura sin datos de cámara queda marcada para el maestro, no para quien la subió', async () => {
    await subir(cliente);
    const delMaestro = (await listar(prestador)).fotos[0];
    assert.deepEqual(delMaestro.revision.alertas, ['sin_datos_de_camara']);
    assert.equal((await listar(cliente)).fotos[0].revision, undefined);
  });

  test('una foto antigua o tomada lejos del lugar del trabajo levanta alertas (la ubicación no se guarda)', async () => {
    const res = await subir(cliente, {
      imagen_base64: FOTO,
      metadatos: { marca: 'motorola', modelo: 'moto g54', fecha: new Date(Date.now() - 60 * DIA).toISOString(), ...SANTIAGO },
    });
    assert.equal(res.status, 201);
    const { revision } = (await listar(prestador)).fotos[0];
    assert.equal(revision.fuente, 'dispositivo');
    assert.equal(revision.camara, 'motorola moto g54');
    assert.deepEqual(revision.alertas, ['foto_antigua', 'lejos_del_lugar']);
    assert.ok(revision.distancia_m > 300_000);
    assert.equal(revision.latitud, undefined);
    const { rows: [{ r }] } = await pool.query('SELECT revision::text AS r FROM evidencias');
    assert.doesNotMatch(r, /-33\.4/, 'la ubicación de la foto no queda en la base');
  });

  test('los datos de cámara del archivo se leen antes de convertirlo y detectan programas de edición', async () => {
    await subir(cliente, { imagen_base64: await foto({ exif: { Make: 'Apple', Model: 'iPhone 13', Software: 'Adobe Photoshop 25.0' } }) });
    const { revision } = (await listar(prestador)).fotos[0];
    assert.equal(revision.fuente, 'archivo');
    assert.equal(revision.camara, 'Apple iPhone 13');
    assert.deepEqual(revision.alertas, ['editada']);
  });

  test('una foto reciente, de cámara y en el lugar no tiene alertas', async () => {
    await subir(cliente, {
      imagen_base64: FOTO,
      metadatos: { marca: 'samsung', modelo: 'SM-A146M', fecha: new Date().toISOString(), latitud: -36.607, longitud: -72.104 },
    });
    const { revision } = (await listar(prestador)).fotos[0];
    assert.deepEqual(revision.alertas, []);
    assert.ok(revision.distancia_m < 200);
  });

  test('las fotos del chat también se revisan', async () => {
    await estado('pagada');
    const res = await como(prestador)(request(app).post(`/api/solicitudes/${solicitudId}/mensajes/foto`))
      .send({ imagen_base64: FOTO, metadatos: { marca: 'Xiaomi', modelo: 'Redmi 12', fecha: new Date().toISOString() } });
    assert.equal(res.status, 201);
    const { revision } = (await listar(cliente)).fotos[0];
    assert.equal(revision.camara, 'Xiaomi Redmi 12');
  });
});

describe('Revisión de una foto (reglas)', () => {
  const ahora = new Date('2026-11-12T12:00:00Z');
  test('sin datos', () => assert.deepEqual(revisarFoto({ fuente: null }, {}, ahora).alertas, ['sin_datos_de_camara']));
  test('sin ubicación del lugar no se calcula distancia', () => {
    const r = revisarFoto({ fuente: 'dispositivo', camara: 'x', tomada_en: ahora.toISOString(), ...SANTIAGO }, {}, ahora);
    assert.equal(r.distancia_m, null);
    assert.deepEqual(r.alertas, []);
  });
  test('29 días no es antigua; 31 sí', () => {
    const de = (dias) => revisarFoto({ fuente: 'archivo', tomada_en: new Date(ahora - dias * DIA).toISOString() }, {}, ahora).alertas;
    assert.deepEqual(de(29), []);
    assert.deepEqual(de(31), ['foto_antigua']);
  });
});

describe('Portafolio del maestro (fotos de trabajos hechos)', { skip: !hayBaseDeDatos && motivoOmision }, () => {
  let app, pool, FOTO;
  let n = 0;
  let maestro, otro, cliente;

  before(async () => {
    pool = await prepararBase();
    const { crearApp } = await import('../src/app.js');
    app = crearApp();
    FOTO = await foto();
  });
  after(() => pool.end());

  async function registrar(rol, nombre) {
    n++;
    const { body } = await request(app).post('/api/auth/registro')
      .send({ rol, ...partirNombre(nombre), email: `p${n}@test.cl`, password: 'clave1234', acepta_terminos: true, comuna: 'Chillán' });
    return { id: body.usuario.id, token: body.token };
  }
  const como = (u) => (req) => req.set('Authorization', `Bearer ${u.token}`);
  const agregar = (u, descripcion) => como(u)(request(app).post('/api/prestadores/yo/portafolio')).send({ imagen_base64: FOTO, descripcion });
  const ruta = (url) => new URL(url).pathname;

  beforeEach(async () => {
    await limpiarBase(pool);
    maestro = await registrar('prestador', 'Luis Poda');
    otro = await registrar('prestador', 'Pedro Corte');
    cliente = await registrar('cliente', 'Ana Pérez');
  });

  test('el maestro arma su portafolio y aparece en su perfil público, con fotos públicas en WebP', async () => {
    assert.equal((await agregar(maestro, 'Poda de un roble de 15 m')).status, 201);
    const res = await agregar(maestro, 'Despeje de cables');
    assert.equal(res.body.portafolio.length, 2);
    assert.equal(res.body.portafolio[0].descripcion, 'Despeje de cables', 'la más reciente primero');

    const perfil = (await request(app).get(`/api/prestadores/${maestro.id}`)).body.prestador;
    assert.equal(perfil.portafolio.length, 2);
    const imagen = await request(app).get(ruta(perfil.portafolio[1].url));   // sin sesión
    assert.equal(imagen.status, 200);
    assert.equal(imagen.headers['content-type'], 'image/webp');
  });

  test('solo el maestro dueño puede agregar o quitar fotos', async () => {
    assert.equal((await agregar(cliente)).status, 403);
    const { body } = await agregar(maestro);
    const id = body.portafolio[0].id;
    assert.equal((await como(otro)(request(app).delete(`/api/prestadores/yo/portafolio/${id}`))).status, 404);
    const borrar = await como(maestro)(request(app).delete(`/api/prestadores/yo/portafolio/${id}`));
    assert.equal(borrar.status, 200);
    assert.equal(borrar.body.portafolio.length, 0);
    assert.equal((await request(app).get(`/api/portafolio/${id}/imagen`)).status, 404);
  });

  test('máximo 12 fotos y descripción corta', async () => {
    assert.equal((await agregar(maestro, 'x'.repeat(121))).status, 422);
    await pool.query(
      `INSERT INTO portafolio (prestador_id, archivo) SELECT $1, 'no-existe.webp' FROM generate_series(1, 12)`, [maestro.id]);
    const otra = await agregar(maestro);
    assert.equal(otra.status, 409);
    assert.equal(otra.body.error.codigo, 'LIMITE_FOTOS');
  });

  test('si la cuenta del maestro se desactiva, sus fotos dejan de mostrarse', async () => {
    const { body } = await agregar(maestro);
    await pool.query('UPDATE usuarios SET activo = false WHERE id = $1', [maestro.id]);
    assert.equal((await request(app).get(ruta(body.portafolio[0].url))).status, 404);
  });
});
