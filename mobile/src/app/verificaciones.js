import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '../lib/api';
import { Aviso } from '../components/Aviso';
import { Boton } from '../components/Boton';
import { Campo } from '../components/Campo';
import { Chip } from '../components/Chip';
import { EstadoVerificacion } from '../components/EstadoVerificacion';
import { colores, espacio, radio } from '../theme';

const fecha = (iso) => new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });

// DeliMaster Pro: solicitud y seguimiento de verificaciones oficiales (HU-11)
export default function Verificaciones() {
  const [reguladas, setReguladas] = useState(null);
  const [lista, setLista] = useState([]);
  const [categoria, setCategoria] = useState(null);
  const [numero, setNumero] = useState('');
  const [errores, setErrores] = useState({});
  const [error, setError] = useState(null);
  const [exito, setExito] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const cargarLista = useCallback(
    () => api.get('/prestadores/yo/verificaciones').then((r) => setLista(r.verificaciones)),
    [],
  );

  useEffect(() => {
    Promise.all([api.get('/categorias'), cargarLista()])
      .then(([cat]) => {
        const r = cat.categorias.filter((c) => c.requiere_verificacion);
        setReguladas(r);
        if (r.length) setCategoria(r[0].slug);
      })
      .catch((e) => setError(e.message));
  }, [cargarLista]);

  async function solicitar() {
    setError(null);
    setErrores({});
    setExito(null);
    setEnviando(true);
    try {
      await api.post('/prestadores/yo/verificaciones', { categoria, numero_registro: numero.trim() });
      setNumero('');
      setExito('Solicitud enviada. Te avisaremos cuando el equipo la revise.');
      await cargarLista();
    } catch (e) {
      setErrores(e.campos);
      setError(e.message);
    } finally {
      setEnviando(false);
    }
  }

  if (!reguladas) {
    return error ? <View style={estilos.contenido}><Aviso mensaje={error} /></View>
      : <ActivityIndicator color={colores.primario} style={{ marginTop: espacio.xl }} />;
  }

  const seleccionada = reguladas.find((c) => c.slug === categoria);

  return (
    <ScrollView contentContainerStyle={estilos.contenido} keyboardShouldPersistTaps="handled">
      <View style={estilos.tarjeta}>
        <Text style={estilos.titulo}>Solicitar verificación</Text>
        <Text style={estilos.ayuda}>
          Los oficios regulados solo se muestran a los clientes cuando verificamos tu registro en el organismo oficial.
        </Text>

        <View style={estilos.chips}>
          {reguladas.map((c) => (
            <Chip key={c.slug} texto={`${c.nombre} · ${c.organismo}`} activo={categoria === c.slug}
              onPress={() => setCategoria(c.slug)} />
          ))}
        </View>

        <Aviso mensaje={error} />
        {exito ? <Text style={estilos.exito}>{exito}</Text> : null}

        <Campo
          etiqueta={`N.º de registro ${seleccionada?.organismo ?? ''}`}
          value={numero}
          onChangeText={setNumero}
          error={errores.numero_registro}
          placeholder={seleccionada?.organismo === 'SEC' ? 'Ej.: número de licencia SEC' : 'Número de registro'}
          autoCapitalize="characters"
          ayuda="Lo revisamos en el buscador público del organismo."
        />
        <Boton titulo="Enviar solicitud" onPress={solicitar} cargando={enviando} deshabilitado={!numero.trim()} />
      </View>

      <Text style={estilos.subtitulo}>Mis solicitudes</Text>
      {lista.length ? lista.map((v) => (
        <View key={v.id} style={estilos.tarjeta}>
          <View style={estilos.fila}>
            <Text style={estilos.nombre}>{v.categoria_nombre} · {v.organismo}</Text>
            <EstadoVerificacion estado={v.estado} />
          </View>
          <Text style={estilos.suave}>N.º {v.numero_registro} · enviada el {fecha(v.creado_en)}</Text>
          {v.estado === 'rechazada' && v.observacion ? (
            <Text style={estilos.motivo}>Motivo: {v.observacion}</Text>
          ) : null}
        </View>
      )) : <Text style={estilos.suave}>Aún no has enviado solicitudes.</Text>}
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  contenido: { padding: espacio.m, paddingBottom: espacio.xl, maxWidth: 720, width: '100%', alignSelf: 'center' },
  tarjeta: {
    backgroundColor: colores.superficie, borderRadius: radio.m, padding: espacio.m,
    marginBottom: espacio.m, borderWidth: 1, borderColor: colores.borde,
  },
  titulo: { fontSize: 17, fontWeight: '700', color: colores.texto },
  subtitulo: { fontSize: 17, fontWeight: '700', color: colores.texto, marginVertical: espacio.s },
  ayuda: { fontSize: 14, color: colores.textoSuave, marginTop: espacio.xs, marginBottom: espacio.m },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, marginBottom: espacio.m },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: espacio.s },
  nombre: { fontSize: 15, fontWeight: '700', color: colores.texto, flex: 1 },
  suave: { fontSize: 14, color: colores.textoSuave, marginTop: espacio.xs },
  motivo: { fontSize: 14, color: colores.error, marginTop: espacio.s },
  exito: { color: colores.verificado, fontSize: 14, marginBottom: espacio.m, fontWeight: '600' },
});
