import { describe, test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { hayBaseDeDatos, motivoOmision, prepararBase, limpiarBase } from './helpers/db.js';

describe('HU-11 · Verificación de prestadores', { skip: !hayBaseDeDatos && motivoOmision }, () => {
  let app;
  let pool;
  let firmarToken;
  let prestador;   // { id, token }
  let admin;       // { id, token }

  before(async () => {
    pool = await prepararBase();
    ({ firmarToken } = await import('../src/modules/auth/auth.servicio.js'));
    const { crearApp } = await import('../src/app.js');
    app = crearApp();
  });
  after(() => pool.end());

  beforeEach(async () => {
    await limpiarBase(pool);
    const { body } = await request(app).post('/api/auth/registro').send({
      rol: 'prestador', nombre: 'Juan Soto', email: 'juan@test.cl', password: 'clave1234',
    });
    prestador = { id: body.usuario.id, token: body.token };
    await request(app).put('/api/prestadores/yo').set('Authorization', `Bearer ${prestador.token}`)
      .send({ comunas_atendidas: ['Chillán'] });

    // Los administradores no se registran por la API; se crean directamente.
    const { rows } = await pool.query(
      "INSERT INTO usuarios (rol, nombre, email, password_hash) VALUES ('admin', 'Admin', 'admin@test.cl', 'x') RETURNING id, rol");
    admin = { id: rows[0].id, token: firmarToken(rows[0]) };
  });

  const comoPrestador = (req) => req.set('Authorization', `Bearer ${prestador.token}`);
  const comoAdmin = (req) => req.set('Authorization', `Bearer ${admin.token}`);
  const solicitar = (datos = { categoria: 'electricidad', numero_registro: 'SEC-12345' }) =>
    comoPrestador(request(app).post('/api/prestadores/yo/verificaciones')).send(datos);
  const enCatalogo = async () =>
    (await request(app).get('/api/prestadores?categoria=electricidad')).body.prestadores.map((p) => p.id);

  test('el prestador solicita verificación SEC y queda pendiente', async () => {
    const res = await solicitar();
    assert.equal(res.status, 201);
    assert.equal(res.body.verificacion.estado, 'pendiente');
    assert.equal(res.body.verificacion.organismo, 'SEC');

    const propias = await comoPrestador(request(app).get('/api/prestadores/yo/verificaciones'));
    assert.equal(propias.body.verificaciones.length, 1);
  });

  test('no permite dos solicitudes pendientes para la misma categoría', async () => {
    await solicitar();
    const res = await solicitar();
    assert.equal(res.status, 409);
    assert.equal(res.body.error.codigo, 'SOLICITUD_PENDIENTE');
  });

  test('rechaza categorías que no requieren verificación', async () => {
    const res = await solicitar({ categoria: 'poda-altura', numero_registro: '123' });
    assert.equal(res.status, 422);
    assert.equal(res.body.error.codigo, 'NO_REQUIERE_VERIFICACION');
  });

  test('flujo completo: al aprobarse, el prestador aparece en el catálogo', async () => {
    const { body } = await solicitar();
    assert.deepEqual(await enCatalogo(), []);   // pendiente: aún no aparece

    const pendientes = await comoAdmin(request(app).get('/api/admin/verificaciones'));
    assert.equal(pendientes.status, 200);
    assert.equal(pendientes.body.verificaciones[0].prestador_nombre, 'Juan Soto');
    assert.equal(pendientes.body.verificaciones[0].fuente_sugerida, 'https://www.sec.cl');

    const res = await comoAdmin(request(app).patch(`/api/admin/verificaciones/${body.verificacion.id}`))
      .send({ decision: 'aprobada' });
    assert.equal(res.status, 200);
    assert.equal(res.body.verificacion.estado, 'aprobada');
    assert.equal(res.body.verificacion.fuente_url, 'https://www.sec.cl');

    // Queda registro de quién revisó
    const { rows } = await pool.query('SELECT revisado_por, revisado_en FROM verificaciones WHERE id = $1', [body.verificacion.id]);
    assert.equal(rows[0].revisado_por, admin.id);
    assert.ok(rows[0].revisado_en);

    assert.deepEqual(await enCatalogo(), [prestador.id]);
  });

  test('un rechazo exige motivo y el prestador no aparece en el catálogo', async () => {
    const { body } = await solicitar();
    const sinMotivo = await comoAdmin(request(app).patch(`/api/admin/verificaciones/${body.verificacion.id}`))
      .send({ decision: 'rechazada' });
    assert.equal(sinMotivo.status, 422);
    assert.ok(sinMotivo.body.error.campos.observacion);

    const res = await comoAdmin(request(app).patch(`/api/admin/verificaciones/${body.verificacion.id}`))
      .send({ decision: 'rechazada', observacion: 'El número no figura en el buscador de la SEC' });
    assert.equal(res.status, 200);
    assert.deepEqual(await enCatalogo(), []);

    // Tras un rechazo puede volver a solicitar con otro número
    assert.equal((await solicitar({ categoria: 'electricidad', numero_registro: 'SEC-99999' })).status, 201);
  });

  test('una solicitud ya resuelta no se puede volver a resolver', async () => {
    const { body } = await solicitar();
    const url = `/api/admin/verificaciones/${body.verificacion.id}`;
    await comoAdmin(request(app).patch(url)).send({ decision: 'aprobada' });
    const res = await comoAdmin(request(app).patch(url))
      .send({ decision: 'rechazada', observacion: 'Cambio de opinión' });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.codigo, 'YA_RESUELTA');
  });

  test('si ya está verificado no puede volver a solicitar', async () => {
    const { body } = await solicitar();
    await comoAdmin(request(app).patch(`/api/admin/verificaciones/${body.verificacion.id}`)).send({ decision: 'aprobada' });
    const res = await solicitar();
    assert.equal(res.status, 409);
    assert.equal(res.body.error.codigo, 'YA_VERIFICADO');
  });

  test('solo un administrador puede ver y resolver solicitudes', async () => {
    const { body } = await solicitar();
    const ver = await comoPrestador(request(app).get('/api/admin/verificaciones'));
    assert.equal(ver.status, 403);
    const resolver = await comoPrestador(request(app).patch(`/api/admin/verificaciones/${body.verificacion.id}`))
      .send({ decision: 'aprobada' });
    assert.equal(resolver.status, 403);
    assert.equal((await request(app).get('/api/admin/verificaciones')).status, 401);
  });

  test('resolver una solicitud inexistente responde 404', async () => {
    const res = await comoAdmin(request(app).patch(`/api/admin/verificaciones/${randomUUID()}`))
      .send({ decision: 'aprobada' });
    assert.equal(res.status, 404);
  });
});
