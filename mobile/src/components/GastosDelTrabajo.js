import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { api } from '../lib/api';
import { pesos } from '../lib/formato';
import { Boton } from './Boton';
import { Campo } from './Campo';
import { Aviso } from './Aviso';
import { colores, crearEstilos, espacio, radio } from '../theme';

const aEntero = (texto) => Number(String(texto).replace(/\D/g, '')) || 0;

// HU-09: gastos de un trabajo y ganancia neta (DeliMaster Pro).
// El prestador fotografía la boleta, el sistema propone el total y él lo confirma o corrige.
export function GastosDelTrabajo({ solicitudId }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [modo, setModo] = useState(null);            // null | 'leyendo' | 'confirmar' | 'manual'
  const [propuesta, setPropuesta] = useState(null);  // respuesta del OCR
  const [monto, setMonto] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setDatos(await api.get(`/solicitudes/${solicitudId}/gastos`));
    } catch (e) {
      setError(e.message);
    }
  }, [solicitudId]);

  useEffect(() => { cargar(); }, [cargar]);

  function reiniciar() {
    setModo(null);
    setPropuesta(null);
    setMonto('');
    setDescripcion('');
  }

  async function elegirFoto(desdeCamara) {
    setError(null);
    const opciones = { mediaTypes: ['images'], quality: 0.6, base64: true };
    // En web no hay cámara directa: se usa el selector de archivos (en el celular ofrece la cámara)
    if (desdeCamara && Platform.OS !== 'web') {
      const permiso = await ImagePicker.requestCameraPermissionsAsync();
      if (!permiso.granted) return setError('Necesitamos permiso para usar la cámara.');
    }
    const r = desdeCamara && Platform.OS !== 'web'
      ? await ImagePicker.launchCameraAsync(opciones)
      : await ImagePicker.launchImageLibraryAsync(opciones);
    if (r.canceled || !r.assets?.[0]?.base64) return;

    setModo('leyendo');
    try {
      const p = await api.post(`/solicitudes/${solicitudId}/boletas`, { imagen_base64: r.assets[0].base64 });
      setPropuesta(p);
      setMonto(p.monto_propuesto ? String(p.monto_propuesto) : '');
      setModo('confirmar');
    } catch (e) {
      setError(e.message);
      setModo(null);
    }
  }

  async function guardar() {
    const valor = aEntero(monto);
    if (!valor) return setError('Indica el monto del gasto.');
    setGuardando(true);
    setError(null);
    try {
      setDatos(await api.post(`/solicitudes/${solicitudId}/gastos`, {
        monto: valor,
        ...(descripcion.trim() ? { descripcion: descripcion.trim() } : {}),
        ...(propuesta ? { boleta_id: propuesta.boleta_id } : {}),
      }));
      reiniciar();
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  }

  async function eliminar(id) {
    try {
      await api.delete(`/gastos/${id}`);
      await cargar();
    } catch (e) {
      setError(e.message);
    }
  }

  if (!datos) return error ? <Aviso mensaje={error} /> : <ActivityIndicator color={colores.primario} />;
  const { resumen, gastos } = datos;

  return (
    <View style={estilos.tarjeta}>
      <Text style={estilos.titulo}>💰 Gastos y ganancia de este trabajo</Text>

      {/* Resumen: precio → comisión → ingreso neto → gastos → ganancia */}
      <View style={estilos.resumen}>
        <Fila etiqueta="Precio cobrado" valor={pesos(resumen.precio)} />
        <Fila etiqueta="Comisión DeliMaster" valor={`− ${pesos(resumen.comision)}`} suave />
        <Fila etiqueta="Gastos en materiales" valor={`− ${pesos(resumen.gastos)}`} suave />
        <View style={estilos.separador} />
        <Fila etiqueta="Tu ganancia neta" valor={pesos(resumen.ganancia_neta)} destacado />
        {!resumen.ingreso_confirmado ? (
          <Text style={estilos.nota}>Estimado: se confirma cuando el cliente pague.</Text>
        ) : null}
      </View>

      <Aviso mensaje={error} />

      {gastos.map((g) => (
        <View key={g.id} style={estilos.gasto}>
          {g.imagen_url ? <Image source={{ uri: g.imagen_url }} style={estilos.miniatura} /> : (
            <View style={[estilos.miniatura, estilos.sinFoto]}><Text>✍️</Text></View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={estilos.gastoMonto}>{pesos(g.monto)}</Text>
            <Text style={estilos.suave} numberOfLines={1}>
              {g.descripcion ?? 'Sin descripción'} · {g.origen === 'ocr' ? 'leído de la boleta' : 'ingresado a mano'}
            </Text>
          </View>
          <Pressable onPress={() => eliminar(g.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Eliminar gasto">
            <Text style={{ color: colores.error, fontSize: 13, fontWeight: '600' }}>Eliminar</Text>
          </Pressable>
        </View>
      ))}

      {modo === 'leyendo' ? (
        <View style={estilos.leyendo}>
          <ActivityIndicator color={colores.primario} />
          <Text style={estilos.texto}>Leyendo la boleta…</Text>
        </View>
      ) : null}

      {modo === 'confirmar' || modo === 'manual' ? (
        <View style={estilos.formulario}>
          {propuesta ? (
            <>
              <Image source={{ uri: propuesta.imagen_url }} style={estilos.vistaBoleta} resizeMode="contain" />
              <Text style={[estilos.texto, propuesta.revisar && { color: colores.avisoTexto }]}>
                {propuesta.monto_propuesto == null
                  ? 'No pudimos leer el total. Escríbelo a mano.'
                  : propuesta.revisar
                    ? `Leímos ${pesos(propuesta.monto_propuesto)}, pero no estamos seguros. Revísalo.`
                    : `Leímos un total de ${pesos(propuesta.monto_propuesto)}. Confírmalo o corrígelo.`}
              </Text>
            </>
          ) : null}
          <Campo etiqueta="Monto (CLP)" value={monto} onChangeText={setMonto} keyboardType="number-pad" placeholder="Ej.: 14780" />
          <Campo etiqueta="Descripción (opcional)" value={descripcion} onChangeText={setDescripcion}
            placeholder="Ej.: cable y enchufes" maxLength={200} />
          <Boton titulo="Guardar gasto" onPress={guardar} cargando={guardando} />
          <View style={{ marginTop: espacio.s }}>
            <Boton titulo="Cancelar" variante="secundario" onPress={reiniciar} />
          </View>
        </View>
      ) : null}

      {!modo ? (
        <View style={{ gap: espacio.s, marginTop: espacio.s }}>
          <Boton titulo={Platform.OS === 'web' ? '📷 Subir foto de boleta' : '📷 Fotografiar boleta'} onPress={() => elegirFoto(true)} />
          {Platform.OS !== 'web' ? (
            <Boton titulo="🖼️ Elegir de la galería" variante="secundario" onPress={() => elegirFoto(false)} />
          ) : null}
          <Boton titulo="✍️ Ingresar gasto a mano" variante="secundario" onPress={() => { setPropuesta(null); setModo('manual'); }} />
        </View>
      ) : null}
    </View>
  );
}

function Fila({ etiqueta, valor, suave, destacado }) {
  return (
    <View style={estilos.fila}>
      <Text style={[estilos.texto, suave && { color: colores.textoSuave }, destacado && estilos.destacado]}>{etiqueta}</Text>
      <Text style={[estilos.texto, suave && { color: colores.textoSuave }, destacado && estilos.destacado]}>{valor}</Text>
    </View>
  );
}

const estilos = crearEstilos((colores) => ({
  tarjeta: {
    backgroundColor: colores.superficie, boxShadow: colores.sombra, borderRadius: radio.m, padding: espacio.m,
    marginBottom: espacio.m, borderWidth: 1, borderColor: colores.bordeTarjeta,
  },
  titulo: { fontSize: 16, fontWeight: '700', color: colores.texto, marginBottom: espacio.s },
  resumen: { backgroundColor: colores.fondo, borderRadius: radio.s, padding: espacio.m, marginBottom: espacio.m, gap: 4 },
  fila: { flexDirection: 'row', justifyContent: 'space-between' },
  separador: { height: 1, backgroundColor: colores.borde, marginVertical: 4 },
  destacado: { fontWeight: '800', fontSize: 17, color: colores.primarioOscuro },
  nota: { fontSize: 12, color: colores.textoSuave, marginTop: 4 },
  texto: { fontSize: 15, color: colores.texto },
  suave: { fontSize: 13, color: colores.textoSuave },
  gasto: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, paddingVertical: espacio.s, borderTopWidth: 1, borderTopColor: colores.fondo },
  miniatura: { width: 44, height: 44, borderRadius: 6, backgroundColor: colores.fondo },
  sinFoto: { alignItems: 'center', justifyContent: 'center' },
  gastoMonto: { fontSize: 15, fontWeight: '700', color: colores.texto },
  leyendo: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, padding: espacio.m },
  formulario: { marginTop: espacio.s, gap: espacio.xs },
  vistaBoleta: { width: '100%', height: 220, borderRadius: radio.s, backgroundColor: colores.fondo, marginBottom: espacio.s },
}));
