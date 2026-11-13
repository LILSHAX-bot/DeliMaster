import { screen, userEvent } from 'expo-router/testing-library';
import * as ImagePicker from 'expo-image-picker';

jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn(), Accuracy: { High: 4 },
}));
import DetalleSolicitud from '../src/app/solicitud/[id]';
import NuevaSolicitud from '../src/app/nueva-solicitud';
import Maestros from '../src/app/maestros';
import PerfilMaestro from '../src/app/prestador/[id]';
import Portafolio from '../src/app/portafolio';
import Panel from '../src/app/panel';
import { desdeExif } from '../src/lib/fotos';
import { abrirApp, simularApi, sesionGuardada, usarVariante, cliente, prestador } from './ayudas';

// Recomendaciones del profesor: plazo de un día hábil con cambio de maestro, una solicitud activa por tipo,
// datos de cámara de las fotos, apartado de maestros nuevos y portafolio del maestro.
const solicitud = (estado, extra = {}) => ({
  id: 's1', estado, categoria_nombre: 'Poda en altura', descripcion: 'Podar un árbol', comuna: 'Chillán',
  creado_en: '2026-11-12T12:00:00Z', prestador: { id: 'p1', nombre: 'Juan Soto' }, precio_acordado: null, eventos: [], ...extra,
});
const maestro = (id, nombre, extra = {}) => ({
  id, nombre, descripcion: null, comunas_atendidas: ['Chillán'], calificacion_promedio: 0, total_resenas: 0,
  categorias: [{ slug: 'poda-altura', nombre: 'Poda en altura', verificada: false }], horario: null, es_nuevo: false, ...extra,
});

beforeEach(() => { usarVariante('lite'); sesionGuardada(); });

describe('Plazo de un día hábil y cambio de maestro', () => {
  test('el cliente ve hasta cuándo puede responder el maestro y puede elegir a otro sin esperar', async () => {
    const llamadas = simularApi({
      'GET /auth/yo': { usuario: cliente },
      'GET /solicitudes/s1': { solicitud: solicitud('asignada', { responder_antes_de: new Date(Date.now() + 20 * 3600_000).toISOString() }) },
      'POST /solicitudes/s1/cambiar-maestro': { solicitud: solicitud('creada', { prestador: null }) },
      'GET /prestadores?comuna=Chill%C3%A1n&limite=20': { prestadores: [], paginacion: { total: 0, pagina: 1, paginas: 0 } },
    });
    await abrirApp({ ruta: '/solicitud/s1', pantallas: { 'solicitud/[id]': DetalleSolicitud } });
    expect(await screen.findByText(/para aceptar \(un día hábil\)/)).toBeOnTheScreen();
    expect(screen.getByText(/^19 h 5\d min$|^20 h 0 min$/)).toBeOnTheScreen();

    await userEvent.setup().press(screen.getByRole('button', { name: 'Elegir otro maestro' }));
    expect(llamadas.some((l) => l.metodo === 'POST' && l.ruta === '/solicitudes/s1/cambiar-maestro')).toBe(true);
    expect(await screen.findByText('Elige un maestro')).toBeOnTheScreen();
    expect(screen.queryByText(/Esperando que Juan Soto responda/)).not.toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Elegir otro maestro' })).not.toBeOnTheScreen();
  });
});

describe('Una solicitud activa por tipo de trabajo', () => {
  test('si ya tiene una del mismo tipo en curso, se lo dice y le ofrece abrirla', async () => {
    simularApi({
      'GET /auth/yo': { usuario: cliente },
      'GET /categorias': { categorias: [{ slug: 'poda-altura', nombre: 'Poda en altura' }] },
      'GET /comunas': { comunas: ['Chillán', 'Coihueco'] },
      'POST /solicitudes/interpretar': { categorias: [{ slug: 'poda-altura' }], no_disponibles: [], comuna: null },
      'POST /solicitudes': {
        __status: 409,
        error: {
          codigo: 'SOLICITUD_ACTIVA', mensaje: 'Ya tienes una solicitud de Poda en altura en curso. Revísala en Tus solicitudes antes de pedir otra.',
          solicitudes_activas: [{ id: 's9', estado: 'asignada', categoria: 'Poda en altura' }],
        },
      },
    });
    const app = await abrirApp({ ruta: '/nueva-solicitud', pantallas: { 'nueva-solicitud': NuevaSolicitud } });
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Describe lo que necesitas'), 'Necesito podar un árbol alto');
    await user.press(screen.getByRole('button', { name: 'Continuar' }));
    await user.type(await screen.findByLabelText('Dirección exacta'), 'Av. Libertad 1234');
    await user.press(screen.getByRole('button', { name: 'Publicar solicitud' }));

    expect(await screen.findByText(/Ya tienes una solicitud de Poda en altura en curso/)).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Ver mi solicitud en curso' }));
    expect(await screen.findByText('Pantalla solicitud/[id]')).toBeOnTheScreen();
    expect(app.ruta()).toBe('/solicitud/s9');
  });
});

describe('Datos de cámara de las fotos', () => {
  test('se leen en el formato de Android y de iPhone, con el hemisferio sur y oeste', () => {
    expect(desdeExif({
      Make: 'samsung', Model: 'SM-A146M', DateTimeOriginal: '2026:11:12 10:00:00',
      GPSLatitude: 36.6066, GPSLatitudeRef: 'S', GPSLongitude: 72.1034, GPSLongitudeRef: 'W',
    })).toEqual({ marca: 'samsung', modelo: 'SM-A146M', fecha: '2026:11:12 10:00:00', software: null, latitud: -36.6066, longitud: -72.1034 });
    expect(desdeExif({
      '{TIFF}': { Make: 'Apple', Model: 'iPhone 13', Software: '18.1' }, '{Exif}': { DateTimeOriginal: '2026:11:12 10:00:00' },
      '{GPS}': { Latitude: 36.6, LatitudeRef: 'S', Longitude: 72.1, LongitudeRef: 'W' },
    })).toMatchObject({ marca: 'Apple', modelo: 'iPhone 13', software: '18.1', latitud: -36.6, longitud: -72.1 });
    expect(desdeExif({})).toBeNull();
    expect(desdeExif(null)).toBeNull();
  });

  test('las fotos de la solicitud se suben con sus datos de cámara', async () => {
    const rutas = {
      'GET /auth/yo': { usuario: cliente },
      'GET /categorias': { categorias: [{ slug: 'poda-altura', nombre: 'Poda en altura' }] },
      'GET /comunas': { comunas: ['Chillán'] },
      'POST /solicitudes/interpretar': { categorias: [{ slug: 'poda-altura' }], no_disponibles: [], comuna: null },
      'POST /solicitudes': (cuerpo) => {
        rutas[`POST /solicitudes/${cuerpo.id}/fotos`] = { fotos: [], puede_subir: true, maximo_por_persona: 2 };
        return { solicitudes: [{ id: cuerpo.id, estado: 'creada' }] };
      },
    };
    const llamadas = simularApi(rutas);
    ImagePicker.launchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ base64: 'FOTO-ARBOL', uri: 'file://arbol.jpg', exif: { Make: 'motorola', Model: 'moto g54', DateTimeOriginal: '2026:11:12 09:30:00' } }],
    });
    await abrirApp({ ruta: '/nueva-solicitud', pantallas: { 'nueva-solicitud': NuevaSolicitud } });
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Describe lo que necesitas'), 'Necesito podar un árbol alto');
    await user.press(screen.getByRole('button', { name: '🖼️ Galería' }));
    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith(expect.objectContaining({ exif: true }));
    await user.press(await screen.findByRole('button', { name: 'Continuar' }));
    await user.type(await screen.findByLabelText('Dirección exacta'), 'Av. Libertad 1234');
    await user.press(screen.getByRole('button', { name: 'Publicar solicitud' }));
    expect(await screen.findByText('Pantalla solicitud/[id]')).toBeOnTheScreen();
    const foto = llamadas.find((l) => /\/fotos$/.test(l.ruta));
    expect(foto.cuerpo).toMatchObject({
      imagen_base64: 'FOTO-ARBOL', metadatos: { marca: 'motorola', modelo: 'moto g54', fecha: '2026:11:12 09:30:00' },
    });
  });
});

describe('Maestros nuevos y portafolio', () => {
  test('el catálogo tiene un apartado de nuevos y un filtro para verlos todos', async () => {
    const llamadas = simularApi({
      'GET /auth/yo': { usuario: cliente },
      'GET /categorias': { categorias: [{ slug: 'poda-altura', nombre: 'Poda en altura' }] },
      'GET /comunas': { comunas: ['Chillán'] },
      'GET /prestadores?comuna=Chill%C3%A1n&orden=reputacion&pagina=1&limite=20': {
        prestadores: [maestro('p1', 'Juan Soto', { total_resenas: 12, calificacion_promedio: 4.8 }), maestro('p2', 'Rosa Díaz', { es_nuevo: true })],
        paginacion: { total: 2, pagina: 1, paginas: 1 },
      },
      'GET /prestadores?comuna=Chill%C3%A1n&nuevos=true&limite=10': { prestadores: [maestro('p2', 'Rosa Díaz', { es_nuevo: true })], paginacion: { total: 1 } },
      'GET /prestadores?comuna=Chill%C3%A1n&orden=reputacion&nuevos=true&pagina=1&limite=20': {
        prestadores: [maestro('p2', 'Rosa Díaz', { es_nuevo: true })], paginacion: { total: 1, pagina: 1, paginas: 1 },
      },
    });
    await abrirApp({ ruta: '/maestros', pantallas: { maestros: Maestros } });
    expect(await screen.findByText('🌱 Nuevos en DeliMaster')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Ver perfil de Rosa Díaz, nuevo en DeliMaster' })).toBeOnTheScreen();
    expect(screen.getByText('🌱 Nuevo en DeliMaster')).toBeOnTheScreen();   // en la tarjeta del catálogo

    await userEvent.setup().press(screen.getByRole('button', { name: 'Ver todos' }));
    expect(await screen.findByText('1 maestro nuevo')).toBeOnTheScreen();
    expect(llamadas.some((l) => l.ruta.includes('nuevos=true&pagina=1'))).toBe(true);
    expect(screen.queryByText('🌱 Nuevos en DeliMaster')).not.toBeOnTheScreen();
  });

  test('el perfil del maestro muestra sus trabajos realizados', async () => {
    simularApi({
      'GET /auth/yo': { usuario: cliente },
      'GET /prestadores/p2': { prestador: {
        ...maestro('p2', 'Rosa Díaz', { es_nuevo: true }), disponible: true, trabajos_cerrados: 0, miembro_desde: '2026-11-01T12:00:00Z',
        resenas: [], verificaciones: [],
        portafolio: [{ id: 'f1', url: 'https://x/api/portafolio/f1/imagen', descripcion: 'Poda de un roble', creado_en: '2026-11-02T12:00:00Z' }],
      } },
    });
    await abrirApp({ ruta: '/prestador/p2', pantallas: { 'prestador/[id]': PerfilMaestro } });
    expect(await screen.findByText('Trabajos realizados')).toBeOnTheScreen();
    expect(screen.getByRole('imagebutton', { name: 'Trabajo: Poda de un roble' })).toBeOnTheScreen();
    expect(screen.getByText('🌱 Nuevo en DeliMaster')).toBeOnTheScreen();
  });

  test('en Pro el maestro sube fotos de sus trabajos con una descripción y puede quitarlas', async () => {
    usarVariante('pro');
    const foto = (id, descripcion) => ({ id, url: `https://x/api/portafolio/${id}/imagen`, descripcion, creado_en: '2026-11-12T12:00:00Z' });
    const llamadas = simularApi({
      'GET /auth/yo': { usuario: prestador },
      'GET /prestadores/yo/portafolio': { portafolio: [], maximo: 12 },
      'POST /prestadores/yo/portafolio': { portafolio: [foto('f1', 'Cambio de tablero')], maximo: 12 },
      'DELETE /prestadores/yo/portafolio/f1': { portafolio: [], maximo: 12 },
    });
    ImagePicker.launchImageLibraryAsync.mockResolvedValueOnce({ canceled: false, assets: [{ base64: 'FOTO-TABLERO', uri: 'file://t.jpg' }] });
    await abrirApp({ ruta: '/portafolio', pantallas: { portafolio: Portafolio } });
    const user = userEvent.setup();
    expect(await screen.findByText(/Aún no tienes fotos/)).toBeOnTheScreen();
    await user.type(screen.getByLabelText('¿Qué trabajo es? (opcional)'), 'Cambio de tablero');
    await user.press(screen.getByRole('button', { name: '🖼️ Galería' }));
    expect(await screen.findByRole('imagebutton', { name: 'Trabajo: Cambio de tablero' })).toBeOnTheScreen();
    expect(llamadas.find((l) => l.metodo === 'POST').cuerpo).toEqual({ imagen_base64: 'FOTO-TABLERO', descripcion: 'Cambio de tablero' });
    expect(screen.getByText(/1 de 12 fotos/)).toBeOnTheScreen();

    await user.press(screen.getByRole('imagebutton', { name: 'Trabajo: Cambio de tablero' }));
    await user.press(await screen.findByRole('button', { name: 'Quitar del portafolio' }));
    expect(await screen.findByText(/Aún no tienes fotos/)).toBeOnTheScreen();
    expect(llamadas.some((l) => l.metodo === 'DELETE')).toBe(true);
  });

  test('un maestro recién registrado ve sus primeros pasos en el panel', async () => {
    usarVariante('pro');
    simularApi({
      'GET /auth/yo': { usuario: prestador },
      'GET /notificaciones': { notificaciones: [], no_leidas: 0 },
      'GET /prestadores/yo': { ficha: {
        disponible: true, categorias: [], comunas_atendidas: [], total_resenas: 0, trabajos_cerrados: 0, calificacion_promedio: 0,
      } },
      'GET /solicitudes?estado=asignada': { solicitudes: [] },
      'GET /prestadores/yo/datos-pago': { datos_pago: { completos: false } },
      'GET /prestadores/yo/dinero': { retenido: 0, por_transferir: 0, transferido: 0, transferencias: [] },
      'GET /prestadores/yo/portafolio': { portafolio: [], maximo: 12 },
    });
    const app = await abrirApp({ ruta: '/panel', pantallas: { panel: Panel } });
    expect(await screen.findByText('🚀 Primeros pasos')).toBeOnTheScreen();
    expect(await screen.findByText(/Te faltan 3 pasos/)).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Completa tu ficha' }));
    expect(await screen.findByText('Pantalla ficha')).toBeOnTheScreen();
    expect(app.ruta()).toBe('/ficha');
  });
});
