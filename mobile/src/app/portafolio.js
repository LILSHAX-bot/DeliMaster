import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { api } from '../lib/api';
import { elegirFoto } from '../lib/fotos';
import { Aviso } from '../components/Aviso';
import { BotonesFoto } from '../components/BotonesFoto';
import { Campo } from '../components/Campo';
import { GaleriaTrabajos } from '../components/GaleriaTrabajos';
import { colores, crearEstilos, espacio, radio } from '../theme';
import { useTema } from '../context/tema';

// DeliMaster Pro: el maestro sube fotos de trabajos que ya hizo. Se muestran en su perfil público,
// como un currículum visual, y ayudan a los clientes a elegirlo (sobre todo si aún no tiene reseñas).
export default function Portafolio() {
  useTema();
  const [datos, setDatos] = useState(null);
  const [descripcion, setDescripcion] = useState('');
  const [error, setError] = useState(null);
  const [subiendo, setSubiendo] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setDatos(await api.get('/prestadores/yo/portafolio'));
    } catch (e) {
      setError(e.message);
    }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  async function agregar(desdeCamara) {
    setError(null);
    try {
      const foto = await elegirFoto(desdeCamara);
      if (!foto) return;
      setSubiendo(true);
      setDatos(await api.post('/prestadores/yo/portafolio', {
        imagen_base64: foto.base64, ...(descripcion.trim() ? { descripcion: descripcion.trim() } : {}),
      }));
      setDescripcion('');
    } catch (e) {
      setError(e.message);
    } finally {
      setSubiendo(false);
    }
  }

  async function quitar(foto) {
    setError(null);
    try {
      setDatos(await api.delete(`/prestadores/yo/portafolio/${foto.id}`));
    } catch (e) {
      setError(e.message);
    }
  }

  if (!datos) return error ? <View style={estilos.contenido}><Aviso mensaje={error} /></View>
    : <ActivityIndicator color={colores.primario} style={{ marginTop: espacio.xl }} />;
  const lleno = datos.portafolio.length >= datos.maximo;

  return (
    <ScrollView contentContainerStyle={estilos.contenido} keyboardShouldPersistTaps="handled">
      <Text style={estilos.titulo}>Mis trabajos realizados</Text>
      <Text style={estilos.ayuda}>
        Sube fotos de trabajos que ya hiciste: aparecen en tu perfil y ayudan a que los clientes te elijan.
        No muestres caras, patentes ni direcciones de tus clientes.
      </Text>
      <Aviso mensaje={error} />

      <View style={estilos.tarjeta}>
        {lleno ? (
          <Text style={estilos.suave}>Ya tienes las {datos.maximo} fotos permitidas. Quita una para subir otra.</Text>
        ) : subiendo ? (
          <View style={estilos.fila}><ActivityIndicator color={colores.primario} /><Text style={estilos.suave}>Subiendo foto…</Text></View>
        ) : (
          <>
            <Campo etiqueta="¿Qué trabajo es? (opcional)" value={descripcion} onChangeText={setDescripcion} maxLength={120}
              placeholder="Ej.: Cambio de tablero eléctrico en Coihueco" />
            <BotonesFoto onElegir={agregar} variante="primario" web="📷 Agregar una foto"
              nota={`${datos.portafolio.length} de ${datos.maximo} fotos. Se guardan reducidas y sin datos de ubicación.`} />
          </>
        )}
      </View>

      <View style={estilos.tarjeta}>
        {datos.portafolio.length ? <GaleriaTrabajos fotos={datos.portafolio} alQuitar={quitar} />
          : <Text style={estilos.suave}>Aún no tienes fotos. Los maestros con fotos de su trabajo generan más confianza.</Text>}
      </View>
    </ScrollView>
  );
}

const estilos = crearEstilos((colores) => ({
  contenido: { padding: espacio.m, paddingBottom: espacio.xl, maxWidth: 720, width: '100%', alignSelf: 'center' },
  titulo: { fontSize: 24, fontWeight: '800', color: colores.texto, marginBottom: espacio.xs },
  ayuda: { fontSize: 16, color: colores.textoSuave, lineHeight: 23, marginBottom: espacio.m },
  tarjeta: {
    backgroundColor: colores.superficie, boxShadow: colores.sombra, borderRadius: radio.m, padding: espacio.m,
    marginBottom: espacio.m, borderWidth: 1, borderColor: colores.bordeTarjeta,
  },
  suave: { fontSize: 15, color: colores.textoSuave },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacio.s },
}));
