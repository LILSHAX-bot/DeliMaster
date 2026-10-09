import { screen, userEvent } from 'expo-router/testing-library';
import * as almacenCola from '../src/lib/almacenCola';
import NuevaSolicitud from '../src/app/nueva-solicitud';
import { abrirApp, simularApi, SIN_CONEXION, sesionGuardada, cliente } from './ayudas';

// HU-08 (el cliente escribe con sus palabras) y HU-12 (sin señal se guarda en el celular)
const UUID = expect.stringMatching(/^[0-9a-f-]{36}$/);
const base = {
  'GET /auth/yo': { usuario: cliente },
  'GET /categorias': { categorias: [{ slug: 'electricidad', nombre: 'Electricidad' }, { slug: 'poda-altura', nombre: 'Poda en altura' }] },
  'GET /comunas': { comunas: ['Chillán', 'Coihueco'] },
};
const TEXTO = 'Se me quemó un enchufe y saltó el automático';

async function escribir(texto = TEXTO) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Describe lo que necesitas'), texto);
  await user.press(screen.getByRole('button', { name: 'Continuar' }));
  return user;
}

beforeEach(() => sesionGuardada());

describe('Pedir un servicio', () => {
  test('la app muestra lo que entendió y publica la solicitud con un id generado en el celular', async () => {
    const llamadas = simularApi({
      ...base,
      'POST /solicitudes/interpretar': { categorias: [{ slug: 'electricidad' }], no_disponibles: [], comuna: null },
      'POST /solicitudes': (cuerpo) => ({ solicitudes: [{ id: cuerpo.id, estado: 'creada' }] }),
    });
    const app = await abrirApp({ ruta: '/nueva-solicitud', pantallas: { 'nueva-solicitud': NuevaSolicitud } });
    const user = await escribir();

    expect(await screen.findByText('Entendimos que necesitas:')).toBeOnTheScreen();
    expect(screen.getByRole('checkbox', { name: /Electricidad/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Poda en altura/ })).not.toBeChecked();
    await user.press(screen.getByRole('button', { name: 'Publicar solicitud' }));

    expect(await screen.findByText('Pantalla solicitud/[id]')).toBeOnTheScreen();
    const publicada = llamadas.find((l) => l.ruta === '/solicitudes').cuerpo;
    expect(publicada).toEqual({
      id: UUID, descripcion: TEXTO, categorias: ['electricidad'], comuna: 'Chillán', creado_en_dispositivo: expect.any(String),
    });
    expect(app.ruta()).toBe(`/solicitud/${publicada.id}`);
  });

  test('si no ofrecemos el servicio lo avisa y pide elegir uno antes de publicar', async () => {
    const llamadas = simularApi({
      ...base,
      'POST /solicitudes/interpretar': { categorias: [], no_disponibles: [{ nombre: 'Carpintería' }], comuna: 'Coihueco' },
    });
    await abrirApp({ ruta: '/nueva-solicitud', pantallas: { 'nueva-solicitud': NuevaSolicitud } });
    const user = await escribir('Necesito un mueble de cocina a medida en Coihueco');

    expect(await screen.findByText('No identificamos el servicio. Elígelo:')).toBeOnTheScreen();
    expect(screen.getByText('Aún no ofrecemos carpintería. ¡Pronto!')).toBeOnTheScreen();
    expect(screen.getByText('📍 Coihueco')).toBeOnTheScreen();          // la comuna detectada en el texto
    await user.press(screen.getByRole('button', { name: 'Publicar solicitud' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Elige qué servicio necesitas.');
    expect(llamadas.some((l) => l.ruta === '/solicitudes')).toBe(false);
  });

  test('sin señal ofrece guardarla en el celular y se envía sola después', async () => {
    simularApi({ ...base, 'POST /solicitudes/interpretar': SIN_CONEXION });
    const app = await abrirApp({ ruta: '/nueva-solicitud', pantallas: { 'nueva-solicitud': NuevaSolicitud } });
    const user = await escribir();

    expect(await screen.findByText('📶 Estás sin conexión')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Guardar y enviar cuando haya señal' }));

    expect(await screen.findByText('Pantalla solicitudes')).toBeOnTheScreen();
    expect(app.ruta()).toBe('/solicitudes?guardada=1');
    const [item] = almacenCola.__todos();
    expect(item).toMatchObject({ usuario_id: 'c1', estado: 'pendiente', datos: { id: UUID, descripcion: TEXTO, comuna: 'Chillán' } });
    expect(item.datos).not.toHaveProperty('categorias');   // el servidor identificará el servicio al recibirla
  });

  test('si se corta la señal al publicar, se guarda con el servicio ya elegido', async () => {
    simularApi({
      ...base,
      'POST /solicitudes/interpretar': { categorias: [{ slug: 'electricidad' }], no_disponibles: [], comuna: null },
      'POST /solicitudes': SIN_CONEXION,
    });
    await abrirApp({ ruta: '/nueva-solicitud', pantallas: { 'nueva-solicitud': NuevaSolicitud } });
    const user = await escribir();
    await user.press(await screen.findByRole('button', { name: 'Publicar solicitud' }));

    expect(await screen.findByText('Pantalla solicitudes')).toBeOnTheScreen();
    expect(almacenCola.__todos()[0].datos).toMatchObject({ categorias: ['electricidad'], comuna: 'Chillán' });
  });
});
