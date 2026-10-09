import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { api } from '../lib/api';
import { fechaCorta, pesos } from '../lib/formato';
import { Aviso } from '../components/Aviso';
import { Boton } from '../components/Boton';
import { EstadoSolicitud } from '../components/EstadoSolicitud';
import { PendientesDeEnvio } from '../components/PendientesDeEnvio';
import { useCola } from '../context/cola';
import { colores, crearEstilos, espacio, radio } from '../theme';
import { useTema } from '../context/tema';

// Lite: mis solicitudes (cliente)
export default function MisSolicitudes() {
  useTema();   // vuelve a dibujarse al cambiar entre modo claro y oscuro
  const { guardada } = useLocalSearchParams();
  const { items: enCola } = useCola();
  const [lista, setLista] = useState(null);
  const [error, setError] = useState(null);
  const [recargando, setRecargando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setLista((await api.get('/solicitudes')).solicitudes);
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useFocusEffect(useCallback(() => { cargar(); }, [cargar]));
  // Cuando una solicitud de la cola se envía, aparece en la lista del servidor
  useEffect(() => { cargar(); }, [enCola.length, cargar]);

  return (
    <FlatList
      data={lista ?? []}
      keyExtractor={(s) => s.id}
      contentContainerStyle={estilos.contenido}
      refreshing={recargando}
      onRefresh={async () => { setRecargando(true); await cargar(); setRecargando(false); }}
      ListHeaderComponent={
        <View>
          <PendientesDeEnvio recienGuardada={guardada === '1'} />
          {/* Sin señal, la lista del servidor no se puede actualizar: no se muestra el error si hay pendientes */}
          {enCola.length ? null : <Aviso mensaje={error} />}
        </View>
      }
      renderItem={({ item: s }) => (
        <Pressable style={estilos.tarjeta} onPress={() => router.push(`/solicitud/${s.id}`)} accessibilityRole="button">
          <View style={estilos.fila}>
            <Text style={estilos.categoria}>{s.categoria_nombre}</Text>
            <EstadoSolicitud estado={s.estado} />
          </View>
          <Text style={estilos.descripcion} numberOfLines={2}>{s.descripcion}</Text>
          <Text style={estilos.suave}>
            📍 {s.comuna} · {fechaCorta(s.creado_en)}
            {s.prestador ? ` · ${s.prestador.nombre}` : ''}
            {s.precio_acordado ? ` · ${pesos(s.precio_acordado)}` : ''}
          </Text>
        </Pressable>
      )}
      ListEmptyComponent={lista && !enCola.length ? (
        <View style={estilos.vacio}>
          <Text style={estilos.vacioTitulo}>Aún no tienes solicitudes</Text>
          <Text style={estilos.suave}>Cuéntanos qué necesitas y te conectamos con un prestador verificado.</Text>
          <View style={{ marginTop: espacio.m, alignSelf: 'stretch' }}>
            <Boton titulo="Pedir un servicio" onPress={() => router.push('/nueva-solicitud')} />
          </View>
        </View>
      ) : null}
    />
  );
}

const estilos = crearEstilos((colores) => ({
  contenido: { padding: espacio.m, maxWidth: 720, width: '100%', alignSelf: 'center' },
  tarjeta: {
    backgroundColor: colores.superficie, boxShadow: colores.sombra, borderRadius: radio.m, padding: espacio.m,
    marginBottom: espacio.m, borderWidth: 1, borderColor: colores.bordeTarjeta,
  },
  fila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espacio.s },
  categoria: { fontSize: 16, fontWeight: '700', color: colores.texto, flex: 1 },
  descripcion: { fontSize: 15, color: colores.texto, marginVertical: espacio.xs },
  suave: { fontSize: 13, color: colores.textoSuave, textAlign: 'left' },
  vacio: { alignItems: 'center', padding: espacio.l },
  vacioTitulo: { fontSize: 17, fontWeight: '700', color: colores.texto, marginBottom: espacio.xs },
}));
