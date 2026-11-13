import { describe, test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { hayBaseDeDatos, motivoOmision, prepararBase, limpiarBase, partirNombre } from './helpers/db.js';
import { analizarMensaje } from '../src/modules/mensajes/filtro.js';

describe('Plazo, cambio de maestro, límites y cobros (recomendaciones docentes)', { skip: !hayBaseDeDatos && motivoOmision }, () => {
  let app, pool;
  let n = 0;
  let cliente, podador, otroPodador;

  before(async () => {
    pool = await prepararBase();
    const { crearApp } = await import('../src/app.js');
    app = crearApp();
  });
  after(() => pool.end());

  async function registrar(rol, nombre) {
    n++;
    const { body } = await request(app).post('/api/auth/registro')
      .send({ rol, ...partirNombre(nombre), email: `r${n}@test.cl`, password: 'clave1234', acepta_terminos: true, comuna: 'Chillán' });
    return { id: body.usuario.id, token: body.token };
  }
  const como = (u) => (req) => req.set('Authorization', `Bearer ${u.token}`);
  const pedir = (descripcion = 'Necesito podar un árbol muy alto', extra = {}) => como(cliente)(request(app).post('/api/solicitudes'))
    .send({ id: randomUUID(), descripcion, comuna: 'Chillán', direccion: 'Av. Libertad 1234', ...extra });
  const avisos = async (u) => (await como(u)(request(app).get('/api/notificaciones'))).body.notificaciones;

  beforeEach(async () => {
    await limpiarBase(pool);
    cliente = await registrar('cliente', 'Ana Pérez');
    podador = await registrar('prestador', 'Luis Poda');
    otroPodador = await registrar('prestador', 'Pedro Corte');
    for (const p of [podador, otroPodador]) {
      await como(p)(request(app).put('/api/prestadores/yo')).send({ categorias: ['poda-altura'], comunas_atendidas: ['Chillán'] });
    }
  });

  async function asignada() {
    const { body } = await pedir();
    const id = body.solicitudes[0].id;
    await como(cliente)(request(app).post(`/api/solicitudes/${id}/asignar`)).send({ prestador_id: podador.id });
    return id;
  }

  // ---------------------------------------------------------- plazo de un día hábil
  test('el maestro tiene hasta un día hábil: viernes → lunes y fin de semana → lunes', async () => {
    const plazo = async (fecha) => (await pool.query(
      "SELECT to_char(plazo_respuesta($1::timestamptz) AT TIME ZONE 'America/Santiago', 'Dy DD HH24:MI') AS p", [fecha])).rows[0].p;
    assert.equal(await plazo('2026-11-11 10:00-03'), 'Thu 12 10:00');   // miércoles
    assert.equal(await plazo('2026-11-13 21:00-03'), 'Mon 16 21:00');   // viernes en la noche
    assert.equal(await plazo('2026-11-14 09:00-03'), 'Mon 16 09:00');   // sábado
    assert.equal(await plazo('2026-11-15 21:00-03'), 'Mon 16 21:00');   // domingo en la noche
  });

  test('antes del día hábil no se libera; después sí', async () => {
    const id = await asignada();
    await pool.query("UPDATE solicitudes SET asignada_en = now() - interval '2 hours' WHERE id = $1", [id]);
    const ver = async () => (await como(cliente)(request(app).get(`/api/solicitudes/${id}`))).body.solicitud;
    assert.equal((await ver()).estado, 'asignada');
    assert.ok((await ver()).responder_antes_de);
    await pool.query("UPDATE solicitudes SET asignada_en = now() - interval '5 days' WHERE id = $1", [id]);
    assert.equal((await ver()).estado, 'creada');
  });

  // ---------------------------------------------------------- el cliente puede cambiar de maestro
  test('el cliente puede retirarle la solicitud al maestro y elegir a otro sin esperar', async () => {
    const id = await asignada();
    const res = await como(cliente)(request(app).post(`/api/solicitudes/${id}/cambiar-maestro`)).send({});
    assert.equal(res.status, 200);
    assert.equal(res.body.solicitud.estado, 'creada');
    assert.match((await avisos(podador))[0].titulo, /eligió a otro maestro/);
    assert.equal((await como(podador)(request(app).get(`/api/solicitudes/${id}`))).status, 404, 'el maestro anterior ya no la ve');

    const otra = await como(cliente)(request(app).post(`/api/solicitudes/${id}/asignar`)).send({ prestador_id: otroPodador.id });
    assert.equal(otra.status, 200);
    assert.equal(otra.body.solicitud.estado, 'asignada');
  });

  test('solo el cliente puede cambiar de maestro, y solo mientras espera la respuesta', async () => {
    const id = await asignada();
    assert.equal((await como(podador)(request(app).post(`/api/solicitudes/${id}/cambiar-maestro`)).send({})).status, 403);
    await como(podador)(request(app).post(`/api/solicitudes/${id}/responder`)).send({ aceptar: true, precio: 25000 });
    const tarde = await como(cliente)(request(app).post(`/api/solicitudes/${id}/cambiar-maestro`)).send({});
    assert.equal(tarde.status, 409);
  });

  // ---------------------------------------------------------- una solicitud activa por tipo
  test('si ya tiene una solicitud activa del mismo tipo, se le muestra en vez de crear otra', async () => {
    const primera = await pedir();
    assert.equal(primera.status, 201);
    const segunda = await pedir('Otra vez el árbol, necesito podarlo');
    assert.equal(segunda.status, 409);
    assert.equal(segunda.body.error.codigo, 'SOLICITUD_ACTIVA');
    assert.match(segunda.body.error.mensaje, /Ya tienes una solicitud de Poda/);
    assert.equal(segunda.body.error.solicitudes_activas[0].id, primera.body.solicitudes[0].id);
  });

  test('puede pedir otro tipo de trabajo, y de una frase con dos servicios solo crea el que falta', async () => {
    await pedir();
    const doble = await pedir('Necesito podar un árbol y arreglar un enchufe quemado');
    assert.equal(doble.status, 201);
    assert.deepEqual(doble.body.solicitudes.map((s) => s.categoria.slug ?? s.categoria), ['electricidad']);
    assert.equal(doble.body.ya_activas.length, 1);
  });

  test('cerrada o cancelada la anterior, puede volver a pedir el mismo tipo', async () => {
    const { body } = await pedir();
    await como(cliente)(request(app).post(`/api/solicitudes/${body.solicitudes[0].id}/cancelar`)).send({});
    assert.equal((await pedir()).status, 201);
  });

  test('reenviar la misma solicitud desde la cola sin conexión no choca con el límite', async () => {
    const id = randomUUID();
    const datos = { id, descripcion: 'Necesito podar un árbol muy alto', comuna: 'Chillán', direccion: 'Av. Libertad 1234' };
    assert.equal((await como(cliente)(request(app).post('/api/solicitudes')).send(datos)).status, 201);
    const otra = await como(cliente)(request(app).post('/api/solicitudes')).send(datos);
    assert.equal(otra.status, 200);
    assert.equal(otra.body.creada, false);
  });

  // ---------------------------------------------------------- monto mínimo
  test('no se aceptan trabajos ni cotizaciones bajo el monto mínimo', async () => {
    const id = await asignada();
    const bajo = await como(podador)(request(app).post(`/api/solicitudes/${id}/responder`)).send({ aceptar: true, precio: 5000 });
    assert.equal(bajo.status, 422);
    assert.match(bajo.body.error.campos.precio, /monto mínimo .*\$10\.000/);
    const justo = await como(podador)(request(app).post(`/api/solicitudes/${id}/responder`)).send({ aceptar: true, precio: 10000 });
    assert.equal(justo.status, 200);
  });

  // ---------------------------------------------------------- malas prácticas en el chat
  test('al segundo mensaje bloqueado se le advierte que su cuenta puede bloquearse', async () => {
    const id = await asignada();
    const escribir = (contenido) => como(cliente)(request(app).post(`/api/solicitudes/${id}/mensajes`)).send({ contenido });
    const primero = await escribir('Te pago en efectivo cuando llegues');
    assert.equal(primero.body.mensaje.bloqueado, true);
    assert.doesNotMatch(primero.body.aviso, /bloquear tu cuenta/);
    const segundo = await escribir('Le cobro 500 por la plataforma y en persona me paga los 24.500');
    assert.equal(segundo.body.mensaje.bloqueado, true);
    assert.match(segundo.body.aviso, /bloquear tu cuenta/);
    const lista = await avisos(cliente);
    assert.equal(lista.filter((a) => /podría ser bloqueada/.test(a.titulo)).length, 1);
  });

  // ---------------------------------------------------------- apartado de maestros nuevos
  test('el catálogo marca a los maestros nuevos y tiene un apartado solo para ellos', async () => {
    await pool.query("UPDATE usuarios SET creado_en = now() - interval '1 year' WHERE id = $1", [otroPodador.id]);
    const todos = (await request(app).get('/api/prestadores?categoria=poda-altura')).body.prestadores;
    assert.equal(todos.length, 2);
    assert.equal(todos.find((p) => p.id === podador.id).es_nuevo, true);
    assert.equal(todos.find((p) => p.id === otroPodador.id).es_nuevo, false);
    const nuevos = (await request(app).get('/api/prestadores?categoria=poda-altura&nuevos=true')).body.prestadores;
    assert.deepEqual(nuevos.map((p) => p.id), [podador.id]);
    // Con 5 trabajos cerrados deja de ser nuevo aunque su cuenta sea reciente
    await pool.query('UPDATE prestadores SET trabajos_cerrados = 5 WHERE usuario_id = $1', [podador.id]);
    assert.equal((await request(app).get('/api/prestadores?nuevos=true')).body.prestadores.length, 0);
    assert.equal((await request(app).get(`/api/prestadores/${podador.id}`)).body.prestador.es_nuevo, false);
  });

  // ---------------------------------------------------------- carga rápida
  test('las respuestas viajan comprimidas', async () => {
    const res = await request(app).get('/api/categorias').set('Accept-Encoding', 'gzip');
    assert.equal(res.headers['content-encoding'], 'gzip');
  });
});

describe('Filtro: cobro dividido entre la plataforma y por fuera', () => {
  for (const m of [
    'le cobro 500 por la plataforma y en persona me paga los 24.500',
    'te cobro 5 lucas por la app y el resto me lo pasas en mano',
    'paga la visita en la aplicación y la diferencia en efectivo',
  ]) {
    test(`bloquea: «${m}»`, () => {
      const r = analizarMensaje(m);
      assert.equal(r.bloqueado, true);
      assert.deepEqual(r.motivos, ['pago_externo']);
      assert.equal(analizarMensaje(m, { trasPago: true }).bloqueado, true, 'también después del pago');
    });
  }
  for (const m of [
    'Ya pagué por la app, ¿a qué hora llegas?',
    'El precio incluye materiales, el resto es mano de obra',
    'Pago la visita por la app y cuando llegues vemos el problema',
  ]) {
    test(`deja pasar: «${m}»`, () => assert.equal(analizarMensaje(m).bloqueado, false));
  }
});
