import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { api, consulta } from '../lib/api';
import { useSesion } from '../context/sesion';
import { useCola } from '../context/cola';
import { Chip } from '../components/Chip';
import { SelectorComuna } from '../components/SelectorComuna';
import { TarjetaPrestador } from '../components/TarjetaPrestador';
import { Aviso } from '../components/Aviso';
import { colores, crearEstilos, espacio } from '../theme';
import { useTema } from '../context/tema';

const POR_PAGINA = 20;

// HU-01: catálogo de prestadores filtrable por categoría y comuna
export default function Catalogo() {
  useTema();   // vuelve a dibujarse al cambiar entre modo claro y oscuro
  const { usuario } = useSesion();
  const { items: enCola } = useCola();
  const [categorias, setCategorias] = useState([]);
  const [comunas, setComunas] = useState([]);
  const [categoria, setCategoria] = useState(null);
  const [comuna, setComuna] = useState(usuario?.comuna ?? null);
  const [prestadores, setPrestadores] = useState([]);
  const [paginacion, setPaginacion] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);

  // Listas para los filtros (una sola vez)
  useEffect(() => {
    Promise.all([api.get('/categorias'), api.get('/comunas')])
      .then(([c, m]) => { setCategorias(c.categorias); setComunas(m.comunas); })
      .catch((e) => setError(e.message));
  }, []);

  const cargar = useCallback(async (pagina = 1) => {
    setCargando(true);
    setError(null);
    try {
      const res = await api.get(`/prestadores${consulta({ categoria, comuna, pagina, limite: POR_PAGINA })}`);
      setPrestadores((prev) => (pagina === 1 ? res.prestadores : [...prev, ...res.prestadores]));
      setPaginacion(res.paginacion);
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  }, [categoria, comuna]);

  // Cada cambio de filtro recarga desde la primera página
  useEffect(() => { cargar(1); }, [cargar]);

  const hayMas = paginacion && paginacion.pagina < paginacion.paginas;
  const primerNombre = usuario?.nombre?.split(' ')[0];

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={() => router.push('/cuenta')} accessibilityRole="button" hitSlop={8} style={{ paddingHorizontal: espacio.m }}>
              <Text style={{ color: colores.primario, fontWeight: '600' }}>Mi cuenta</Text>
            </Pressable>
          ),
        }}
      />
      <FlatList
        data={prestadores}
        keyExtractor={(p) => p.id}
        contentContainerStyle={estilos.lista}
        ListHeaderComponent={
          <View>
            <Text style={estilos.saludo}>Hola{primerNombre ? `, ${primerNombre}` : ''} 👋</Text>
            <Text style={estilos.pregunta}>¿Qué necesitas hoy?</Text>

            {/* HU-08: pedir el servicio con tus propias palabras */}
            <Pressable style={estilos.pedir} onPress={() => router.push('/nueva-solicitud')} accessibilityRole="button">
              <Text style={estilos.pedirTitulo}>✍️  Escríbelo y lo resolvemos</Text>
              <Text style={estilos.pedirTexto}>“Se me quemó un enchufe…” · “Necesito podar un árbol…”</Text>
            </Pressable>
            {enCola.length ? (
              <Text style={estilos.pendientes} onPress={() => router.push('/solicitudes')}>
                📶 {enCola.length === 1 ? '1 solicitud guardada se enviará' : `${enCola.length} solicitudes guardadas se enviarán`} cuando haya señal
              </Text>
            ) : null}
            <Text style={estilos.enlace} onPress={() => router.push('/solicitudes')}>Ver mis solicitudes →</Text>

            <Text style={estilos.oExplora}>O explora prestadores</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={estilos.chips}>
              <Chip texto="Todas" activo={!categoria} onPress={() => setCategoria(null)} />
              {categorias.map((c) => (
                <Chip key={c.slug} texto={c.nombre} activo={categoria === c.slug} onPress={() => setCategoria(c.slug)} />
              ))}
            </ScrollView>

            <SelectorComuna comunas={comunas} valor={comuna} onCambio={setComuna} />

            {paginacion ? (
              <Text style={estilos.resultado}>
                {paginacion.total === 1 ? '1 prestador disponible' : `${paginacion.total} prestadores disponibles`}
              </Text>
            ) : null}
            <Aviso mensaje={error} />
          </View>
        }
        renderItem={({ item }) => (
          <TarjetaPrestador prestador={item} onPress={() => router.push(`/prestador/${item.id}`)} />
        )}
        ListEmptyComponent={
          !cargando && !error ? (
            <View style={estilos.vacio}>
              <Text style={estilos.vacioTitulo}>No hay prestadores disponibles</Text>
              <Text style={estilos.vacioTexto}>Prueba con otra comuna o categoría.</Text>
            </View>
          ) : null
        }
        ListFooterComponent={cargando ? <ActivityIndicator color={colores.primario} style={{ margin: espacio.l }} /> : null}
        onEndReached={() => { if (hayMas && !cargando) cargar(paginacion.pagina + 1); }}
        onEndReachedThreshold={0.4}
        refreshing={false}
        onRefresh={() => cargar(1)}
      />
    </View>
  );
}

const estilos = crearEstilos((colores) => ({
  lista: { padding: espacio.m, maxWidth: 720, width: '100%', alignSelf: 'center' },
  saludo: { fontSize: 15, color: colores.textoSuave },
  pregunta: { fontSize: 24, fontWeight: '800', color: colores.texto, marginBottom: espacio.m },
  pedir: { backgroundColor: colores.primario, borderRadius: 12, padding: espacio.m },
  pedirTitulo: { color: colores.sobrePrimario, fontSize: 17, fontWeight: '700' },
  pedirTexto: { color: colores.primarioSuave, fontSize: 13, marginTop: espacio.xs },
  enlace: { color: colores.primario, fontWeight: '600', fontSize: 15, marginTop: espacio.s, textAlign: 'right' },
  pendientes: { color: colores.avisoTexto, backgroundColor: colores.avisoFondo, borderRadius: 8, padding: espacio.s, marginTop: espacio.s, fontSize: 14 },
  oExplora: { fontSize: 15, fontWeight: '700', color: colores.texto, marginTop: espacio.m, marginBottom: espacio.s },
  chips: { marginBottom: espacio.m, flexGrow: 0 },
  resultado: { color: colores.textoSuave, fontSize: 14, marginVertical: espacio.m },
  vacio: { alignItems: 'center', padding: espacio.xl },
  vacioTitulo: { fontSize: 17, fontWeight: '700', color: colores.texto },
  vacioTexto: { fontSize: 15, color: colores.textoSuave, marginTop: espacio.xs },
}));
