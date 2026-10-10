import { screen, userEvent } from 'expo-router/testing-library';
import DetalleSolicitud from '../src/app/solicitud/[id]';
import DetalleTrabajo from '../src/app/trabajo/[id]';
import { abrirApp, simularApi, errorApi, sesionGuardada, usarVariante, cliente, prestador } from './ayudas';

// Modalidad "visita + cotización" en las pantallas del cliente (Lite) y del prestador (Pro)
const ID = '11111111-2222-4333-8444-555555555555';
const base = {
  id: ID, categoria: 'electricidad', categoria_nombre: 'Electricidad', descripcion: 'Saltó el automático y no vuelve',
  comuna: 'Chillán', creado_en: '2026-10-10T12:00:00Z', modalidad: 'visita', tarifa_visita: 25_000,
  visita_programada_en: '2026-10-11T13:00:00Z', cliente: { id: 'c1', nombre: 'Valentina' },
  prestador: { id: 'p1', nombre: 'María González' }, eventos: [],
};
const cotizacion = { id: 'q1', mano_obra: 100_000, materiales: 20_000, total: 120_000, detalle: 'Cambio de tablero y dos automáticos', estado: 'pendiente' };

async function abrirComoCliente(solicitud, extra = {}) {
  sesionGuardada();
  const llamadas = simularApi({ 'GET /auth/yo': { usuario: cliente }, [`GET /solicitudes/${ID}`]: { solicitud }, ...extra });
  await abrirApp({ ruta: `/solicitud/${ID}`, pantallas: { 'solicitud/[id]': DetalleSolicitud } });
  return llamadas;
}

async function abrirComoPrestador(solicitud, extra = {}) {
  usarVariante('pro');
  sesionGuardada();
  const llamadas = simularApi({ 'GET /auth/yo': { usuario: prestador }, [`GET /solicitudes/${ID}`]: { solicitud }, ...extra });
  await abrirApp({ ruta: `/trabajo/${ID}`, pantallas: { 'trabajo/[id]': DetalleTrabajo } });
  return llamadas;
}

describe('Cliente (Lite)', () => {
  test('con la visita por pagar, ofrece pagar la tarifa y explica que se descuenta del total', async () => {
    await abrirComoCliente({ ...base, estado: 'visita_por_pagar' });
    expect(await screen.findByRole('button', { name: 'Pagar visita $25.000 con Webpay' })).toBeOnTheScreen();
    expect(screen.getByText(/la visita se descuenta del total/)).toBeOnTheScreen();
  });

  test('con la visita pagada muestra el código de llegada dígito por dígito', async () => {
    await abrirComoCliente({ ...base, estado: 'visita_pagada', codigo_llegada: '4821', reclamo_no_llego_desde: '2099-01-01T00:00:00Z' });
    expect(await screen.findByLabelText('Código de llegada 4 8 2 1')).toBeOnTheScreen();
    expect(screen.getByText('8')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'No llegó: devolverme la visita' })).not.toBeOnTheScreen();
  });

  test('pasada la tolerancia, puede pedir que le devuelvan la visita', async () => {
    const llamadas = await abrirComoCliente(
      { ...base, estado: 'visita_pagada', codigo_llegada: '4821', reclamo_no_llego_desde: '2020-01-01T00:00:00Z' },
      { [`POST /solicitudes/${ID}/no-llego`]: { solicitud: { ...base, estado: 'cancelada', estado_visita: 'reembolsado' } } });
    await userEvent.setup().press(await screen.findByRole('button', { name: 'No llegó: devolverme la visita' }));
    expect(await screen.findByText('Te devolvimos la visita')).toBeOnTheScreen();
    expect(llamadas.some((l) => l.ruta === `/solicitudes/${ID}/no-llego`)).toBe(true);
  });

  test('revisa la cotización con el saldo descontado y la acepta', async () => {
    const llamadas = await abrirComoCliente({ ...base, estado: 'cotizada', cotizacion }, {
      [`POST /solicitudes/${ID}/cotizacion/respuesta`]: {
        solicitud: { ...base, estado: 'confirmada', precio_acordado: 120_000, monto_por_pagar: 95_000, cotizacion: { ...cotizacion, estado: 'aceptada' } },
      },
    });
    expect(await screen.findByText('Saldo por pagar')).toBeOnTheScreen();
    expect(screen.getByText('−$25.000')).toBeOnTheScreen();
    expect(screen.getByText('$95.000')).toBeOnTheScreen();

    await userEvent.setup().press(screen.getByRole('button', { name: 'Aceptar y pagar $95.000' }));
    expect(await screen.findByRole('button', { name: 'Pagar $95.000 con Webpay' })).toBeOnTheScreen();
    expect(llamadas.find((l) => l.metodo === 'POST').cuerpo).toEqual({ aceptar: true });
  });

  test('rechazar la cotización pide confirmación y avisa que la visita queda para el prestador', async () => {
    const llamadas = await abrirComoCliente({ ...base, estado: 'cotizada', cotizacion }, {
      [`POST /solicitudes/${ID}/cotizacion/respuesta`]: { solicitud: { ...base, estado: 'cancelada', cotizacion: { ...cotizacion, estado: 'rechazada' } } },
    });
    const user = userEvent.setup();
    await user.press(await screen.findByRole('button', { name: 'Rechazar' }));
    expect(screen.getByText(/la visita queda para María por el diagnóstico/)).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Sí, rechazar la cotización' }));
    expect(await screen.findByText('Rechazaste la cotización')).toBeOnTheScreen();
    expect(llamadas.find((l) => l.metodo === 'POST').cuerpo).toEqual({ aceptar: false });
  });
});

describe('Prestador (Pro)', () => {
  test('al aceptar con visita exige tarifa y horario, y envía la modalidad elegida', async () => {
    const llamadas = await abrirComoPrestador(
      { ...base, modalidad: 'precio_cerrado', tarifa_visita: null, estado: 'asignada',
        responder_antes_de: '2099-01-01T00:00:00Z', rango_visita: { min: 15_000, max: 35_000, zona: 'urbana' } },
      { [`POST /solicitudes/${ID}/responder`]: { solicitud: { ...base, estado: 'visita_por_pagar' } } });
    const user = userEvent.setup();
    expect(await screen.findByText(/entre \$15\.000 y \$35\.000/)).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: '🔍 Visita + cotización' })).toBeChecked();

    await user.press(screen.getByRole('button', { name: 'Aceptar trabajo' }));
    expect(screen.getByText('Indica cuánto cobras por la visita')).toBeOnTheScreen();
    expect(screen.getByText('Elige el día y la hora de la visita')).toBeOnTheScreen();

    await user.type(screen.getByLabelText('Tarifa de la visita (CLP)'), '25000');
    await user.press(screen.getByRole('button', { name: 'Mañana' }));
    await user.press(screen.getByRole('button', { name: '10:00' }));
    await user.press(screen.getByRole('button', { name: 'Aceptar trabajo' }));

    expect(await screen.findByText(/Esperando que Valentina pague la visita/)).toBeOnTheScreen();
    const cuerpo = llamadas.find((l) => l.metodo === 'POST').cuerpo;
    expect(cuerpo).toMatchObject({ aceptar: true, modalidad: 'visita', tarifa_visita: 25_000 });
    expect(new Date(cuerpo.visita_programada_en).getHours()).toBe(10);
  });

  test('ingresa el código del cliente para confirmar la llegada; un código incorrecto se explica junto al campo', async () => {
    let intentos = 0;
    const llamadas = await abrirComoPrestador({ ...base, estado: 'visita_pagada' }, {
      [`POST /solicitudes/${ID}/llegada`]: () => (++intentos === 1
        ? errorApi(422, 'CODIGO_INCORRECTO', 'Código incorrecto', { codigo: 'Código incorrecto. Te quedan 4 intentos.' })
        : { solicitud: { ...base, estado: 'en_diagnostico' } }),
    });
    const user = userEvent.setup();
    const campo = await screen.findByLabelText('Código del cliente');
    await user.type(campo, '12a345');
    expect(campo).toHaveDisplayValue('1234');                 // solo 4 dígitos
    await user.press(screen.getByRole('button', { name: 'Confirmar llegada' }));
    expect(await screen.findByText('Código incorrecto. Te quedan 4 intentos.')).toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Confirmar llegada' }));
    expect(await screen.findByText(/la visita \(\$25\.000\) ya es tuya/)).toBeOnTheScreen();
    expect(llamadas.filter((l) => l.metodo === 'POST').map((l) => l.cuerpo)).toEqual([{ codigo: '1234' }, { codigo: '1234' }]);
  });

  test('arma la cotización viendo el saldo que pagará el cliente y la envía', async () => {
    const llamadas = await abrirComoPrestador({ ...base, estado: 'en_diagnostico' }, {
      [`POST /solicitudes/${ID}/cotizacion`]: { solicitud: { ...base, estado: 'cotizada', cotizacion } },
    });
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Mano de obra (CLP)'), '100000');
    await user.type(screen.getByLabelText('Materiales (CLP, opcional)'), '20.000');
    await user.type(screen.getByLabelText('¿Qué incluye el trabajo?'), 'Cambio de tablero y dos automáticos');
    expect(screen.getByText('$95.000')).toBeOnTheScreen();    // 120.000 − 25.000 de visita
    await user.press(screen.getByRole('button', { name: 'Enviar cotización' }));

    expect(await screen.findByText(/Cotización enviada · esperando a Valentina/)).toBeOnTheScreen();
    expect(llamadas.find((l) => l.metodo === 'POST').cuerpo).toEqual({
      mano_obra: 100_000, materiales: 20_000, detalle: 'Cambio de tablero y dos automáticos',
    });
  });
});
