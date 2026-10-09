import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { api, consulta } from '../../lib/api';
import { pagarConWebpay } from '../../lib/pago';
import { pesos, fechaCorta, hora } from '../../lib/formato';
import { Aviso } from '../../components/Aviso';
import { Boton } from '../../components/Boton';
import { Estrellas } from '../../components/Estrellas';
import { EstadoSolicitud } from '../../components/EstadoSolicitud';
import { CuentaRegresiva } from '../../components/CuentaRegresiva';
import { SelectorEstrellas } from '../../components/SelectorEstrellas';
import { FotosEvidencia } from '../../components/FotosEvidencia';
import { Campo } from '../../components/Campo';
import { colores, crearEstilos, espacio, radio } from '../../theme';
import { useTema } from '../../context/tema';

const RESULTADOS = {
  aprobado: { texto: '✔ Pago aprobado. Tu dinero quedó protegido.', fondo: 'exitoFondo', borde: 'exitoBorde', color: 'exitoTexto' },
  rechazado: { texto: 'El pago fue rechazado. Puedes intentarlo de nuevo con otro medio de pago.', fondo: 'errorSuave', borde: 'errorBorde', color: 'errorTexto' },
  cancelado: { texto: 'Cancelaste el pago en Webpay. Puedes intentarlo de nuevo cuando quieras.', fondo: 'avisoFondo', borde: 'avisoBorde', color: 'avisoTexto' },
};

const NOMBRE_EVENTO = {
  creada: 'Solicitud publicada', asignada: 'Prestador elegido', confirmada: 'Prestador aceptó',
  cancelada: 'Solicitud cancelada', pagada: 'Pago realizado', finalizada: 'Prestador terminó el trabajo', cerrada: 'Cierre oficial · pago liberado',
  en_disputa: 'Problema reportado',
};

// Detalle de una solicitud del cliente: lo que se puede hacer depende del estado
export default function DetalleSolicitud() {
  useTema();   // vuelve a dibujarse al cambiar entre modo claro y oscuro
  const { id, pago: resultadoPagoUrl } = useLocalSearchParams();
  const [resultadoPago, setResultadoPago] = useState(resultadoPagoUrl ?? null);
  const [s, setS] = useState(null);
  const [error, setError] = useState(null);
  const [candidatos, setCandidatos] = useState(null);
  const [todasLasComunas, setTodasLasComunas] = useState(false);
  const [accion, setAccion] = useState(null);       // id del botón en curso
  const [confirmarCancelar, setConfirmarCancelar] = useState(false);
  const [reportando, setReportando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [estrellas, setEstrellas] = useState(0);
  const [comentario, setComentario] = useState('');

  const cargar = useCallback(async () => {
    try {
      setS((await api.get(`/solicitudes/${id}`)).solicitud);
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useFocusEffect(useCallback(() => { cargar(); }, [cargar]));

  // Mientras espera la respuesta del prestador, se revisa cada 10 segundos
  useEffect(() => {
    if (s?.estado !== 'asignada') return undefined;
    const t = setInterval(cargar, 10000);
    return () => clearInterval(t);
  }, [s?.estado, cargar]);

  // Prestadores disponibles para elegir (solo en estado "creada")
  useEffect(() => {
    if (s?.estado !== 'creada') return;
    setCandidatos(null);
    api.get(`/prestadores${consulta({ categoria: s.categoria, comuna: todasLasComunas ? null : s.comuna, limite: 20 })}`)
      .then((r) => setCandidatos(r.prestadores))
      .catch((e) => setError(e.message));
  }, [s?.estado, s?.categoria, s?.comuna, todasLasComunas]);

  async function ejecutar(nombre, fn) {
    setError(null);
    setAccion(nombre);
    try {
      setS((await fn()).solicitud);
    } catch (e) {
      setError(e.message);
      await cargar();
    } finally {
      setAccion(null);
      setConfirmarCancelar(false);
    }
  }

  if (!s) {
    return error ? <View style={estilos.contenido}><Aviso mensaje={error} /></View>
      : <ActivityIndicator color={colores.primario} style={{ marginTop: espacio.xl }} />;
  }

  const cancelable = ['creada', 'asignada', 'confirmada'].includes(s.estado);

  return (
    <ScrollView contentContainerStyle={estilos.contenido}>
      <View style={estilos.tarjeta}>
        <View style={estilos.fila}>
          <Text style={estilos.categoria}>{s.categoria_nombre}</Text>
          <EstadoSolicitud estado={s.estado} />
        </View>
        <Text style={estilos.descripcion}>“{s.descripcion}”</Text>
        <Text style={estilos.suave}>📍 {s.comuna} · {fechaCorta(s.creado_en)}</Text>
      </View>

      <Aviso mensaje={error} />

      {/* creada: elegir prestador */}
      {s.estado === 'creada' ? (
        <View>
          <Text style={estilos.subtitulo}>Elige quién lo hará</Text>
          {!candidatos ? <ActivityIndicator color={colores.primario} /> : candidatos.length ? candidatos.map((p) => (
            <View key={p.id} style={[estilos.tarjeta, estilos.fila]}>
              <Pressable style={{ flex: 1 }} onPress={() => router.push(`/prestador/${p.id}`)} accessibilityRole="button">
                <Text style={estilos.nombre}>{p.nombre}</Text>
                <Estrellas promedio={p.calificacion_promedio} total={p.total_resenas} />
                <Text style={estilos.suave} numberOfLines={1}>{p.comunas_atendidas.join(', ')}</Text>
              </Pressable>
              <View style={{ width: 96 }}>
                <Boton titulo="Elegir" cargando={accion === p.id} deshabilitado={Boolean(accion)}
                  onPress={() => ejecutar(p.id, () => api.post(`/solicitudes/${s.id}/asignar`, { prestador_id: p.id }))} />
              </View>
            </View>
          )) : (
            <View style={estilos.tarjeta}>
              <Text style={estilos.texto}>
                {todasLasComunas ? 'No hay prestadores disponibles para este servicio por ahora.'
                  : `No hay prestadores disponibles en ${s.comuna}.`}
              </Text>
            </View>
          )}
          {!todasLasComunas ? (
            <Text style={estilos.enlace} onPress={() => setTodasLasComunas(true)}>Ver prestadores de otras comunas</Text>
          ) : null}
        </View>
      ) : null}

      {/* asignada: esperando respuesta */}
      {s.estado === 'asignada' ? (
        <View style={[estilos.tarjeta, estilos.esperando]}>
          <Text style={estilos.nombre}>Esperando que {s.prestador.nombre} responda</Text>
          <Text style={estilos.texto}>
            Tiene hasta las {hora(s.responder_antes_de)} para aceptar. Quedan{' '}
            <CuentaRegresiva hasta={s.responder_antes_de} alVencer={cargar} />
          </Text>
          <Text style={estilos.suave}>Si no responde a tiempo, podrás elegir a otro prestador.</Text>
        </View>
      ) : null}

      {/* Resultado al volver de Webpay */}
      {resultadoPago && RESULTADOS[resultadoPago] && !(resultadoPago === 'aprobado' && s.estado !== 'pagada') ? (
        <View style={[estilos.tarjeta, { backgroundColor: colores[RESULTADOS[resultadoPago].fondo], borderColor: colores[RESULTADOS[resultadoPago].borde] }]}>
          <Text style={[estilos.texto, { color: colores[RESULTADOS[resultadoPago].color], fontWeight: '700' }]}>
            {RESULTADOS[resultadoPago].texto}
          </Text>
        </View>
      ) : null}

      {/* confirmada: pagar con Webpay (HU-03) */}
      {s.estado === 'confirmada' ? (
        <View style={[estilos.tarjeta, estilos.confirmada]}>
          <Text style={estilos.nombre}>{s.prestador.nombre} aceptó el trabajo</Text>
          <Text style={estilos.precio}>{pesos(s.precio_acordado)}</Text>
          <Boton titulo={`Pagar ${pesos(s.precio_acordado)} con Webpay`} cargando={accion === 'pagar'} deshabilitado={Boolean(accion)}
            onPress={async () => {
              setError(null);
              setAccion('pagar');
              try {
                const r = await pagarConWebpay(s.id);   // en web la página se va a Webpay y no vuelve aquí
                if (r) { setResultadoPago(r); await cargar(); }
              } catch (e) {
                setError(e.message);
              } finally {
                setAccion(null);
              }
            }} />
          <Text style={estilos.suave}>
            🔒 Tu pago queda retenido por DeliMaster y solo se libera al prestador cuando confirmes que el trabajo terminó.
          </Text>
        </View>
      ) : null}

      {/* pagada: dinero retenido en garantía */}
      {s.estado === 'pagada' ? (
        <View style={[estilos.tarjeta, estilos.confirmada]}>
          <Text style={estilos.nombre}>🔒 Pago protegido</Text>
          <Text style={estilos.precio}>{pesos(s.precio_acordado)}</Text>
          <Text style={estilos.texto}>
            DeliMaster retiene tu pago. {s.prestador.nombre.split(' ')[0]} lo recibirá cuando el trabajo termine y tú confirmes el cierre.
          </Text>
        </View>
      ) : null}

      {/* finalizada: el prestador terminó; el cliente confirma o reporta un problema */}
      {s.estado === 'finalizada' ? (
        <View style={[estilos.tarjeta, estilos.esperando, { gap: espacio.s }]}>
          <Text style={estilos.nombre}>{s.prestador.nombre.split(' ')[0]} marcó el trabajo como terminado</Text>
          <Text style={estilos.texto}>¿Quedó bien? Al confirmar, se libera el pago de {pesos(s.precio_acordado)} al prestador.</Text>
          {!reportando ? (
            <>
              <Boton titulo="Sí, quedó bien: cerrar y liberar el pago" cargando={accion === 'cerrar'} deshabilitado={Boolean(accion)}
                onPress={() => ejecutar('cerrar', () => api.post(`/solicitudes/${s.id}/cerrar`, {}))} />
              <Boton titulo="Tengo un problema" variante="secundario" onPress={() => setReportando(true)} />
            </>
          ) : (
            <>
              <Campo etiqueta="¿Qué pasó?" value={motivo} onChangeText={setMotivo} multiline maxLength={500}
                placeholder="Ej.: quedaron ramas sobre el techo" ayuda="Tu pago seguirá retenido mientras el equipo DeliMaster revisa." />
              <Boton titulo="Enviar reporte" cargando={accion === 'reportar'} deshabilitado={motivo.trim().length < 10 || Boolean(accion)}
                onPress={() => ejecutar('reportar', () => api.post(`/solicitudes/${s.id}/reportar`, { motivo: motivo.trim() }))} />
              <Boton titulo="Volver" variante="secundario" onPress={() => setReportando(false)} />
            </>
          )}
          <Text style={estilos.suave}>Si no respondes, se cerrará automáticamente el {fechaCorta(s.cierre_automatico_en)}</Text>
        </View>
      ) : null}

      {/* cerrada: trabajo terminado y pago liberado; reseña (HU-06) */}
      {s.estado === 'cerrada' ? (
        <View style={[estilos.tarjeta, estilos.confirmada, { gap: espacio.s }]}>
          <Text style={estilos.nombre}>✔ Trabajo cerrado</Text>
          <Text style={estilos.texto}>El pago fue liberado a {s.prestador.nombre.split(' ')[0]}. ¡Gracias por usar DeliMaster!</Text>
          {s.resena ? (
            <View style={{ marginTop: espacio.s }}>
              <Text style={estilos.suave}>Tu calificación</Text>
              <SelectorEstrellas valor={s.resena.estrellas} soloLectura tamano={24} />
              {s.resena.comentario ? <Text style={estilos.texto}>“{s.resena.comentario}”</Text> : null}
            </View>
          ) : (
            <View style={{ marginTop: espacio.s, gap: espacio.s }}>
              <Text style={estilos.nombre}>¿Cómo lo hizo {s.prestador.nombre.split(' ')[0]}?</Text>
              <SelectorEstrellas valor={estrellas} onCambio={setEstrellas} />
              <Campo etiqueta="Comentario (opcional)" value={comentario} onChangeText={setComentario} multiline maxLength={500}
                placeholder="Cuéntale a otros clientes cómo fue el trabajo" />
              <Boton titulo="Enviar calificación" cargando={accion === 'resena'} deshabilitado={!estrellas || Boolean(accion)}
                onPress={() => ejecutar('resena', () => api.post(`/solicitudes/${s.id}/resena`,
                  { estrellas, ...(comentario.trim() ? { comentario: comentario.trim() } : {}) }))} />
              <Text style={estilos.suave}>Tu opinión ayuda a otros clientes y solo se publica tu primer nombre.</Text>
            </View>
          )}
        </View>
      ) : null}

      {/* en_disputa: el cliente reportó un problema */}
      {s.estado === 'en_disputa' ? (
        <View style={[estilos.tarjeta, estilos.esperando]}>
          <Text style={estilos.nombre}>Reportaste un problema</Text>
          {s.motivo_disputa ? <Text style={estilos.texto}>“{s.motivo_disputa}”</Text> : null}
          <Text style={estilos.suave}>El equipo DeliMaster lo revisará. Tu pago sigue retenido mientras tanto.</Text>
        </View>
      ) : null}

      {/* HU-16: el equipo resolvió el reclamo a favor del cliente y Webpay devolvió el pago */}
      {s.estado === 'cancelada' && s.estado_pago === 'reembolsado' ? (
        <View style={[estilos.tarjeta, estilos.confirmada]}>
          <Text style={estilos.nombre}>Te devolvimos tu pago</Text>
          <Text style={estilos.texto}>
            El equipo DeliMaster revisó tu reclamo y te reembolsó {pesos(s.precio_acordado)} a la tarjeta con que pagaste.
            El banco puede tardar unos días en reflejarlo.
          </Text>
        </View>
      ) : null}

      {/* HU-16: fotos de evidencia (desde el pago); sirven si hay que reportar un problema */}
      {['pagada', 'finalizada', 'en_disputa', 'cerrada'].includes(s.estado) ? (
        <FotosEvidencia solicitudId={s.id} titulo="Fotos"
          ayuda="Si algo quedó mal, sube una foto: ayuda al equipo a resolver tu reclamo." />
      ) : null}

      {/* HU-04: chat con el prestador asignado */}
      {s.prestador ? (
        <View style={{ marginBottom: espacio.m }}>
          <Boton titulo={`💬 Chat con ${s.prestador.nombre.split(' ')[0]}`} variante="secundario"
            onPress={() => router.push(`/chat/${s.id}`)} />
        </View>
      ) : null}

      {cancelable ? (
        confirmarCancelar ? (
          <View style={[estilos.tarjeta, { gap: espacio.s }]}>
            <Text style={estilos.texto}>¿Seguro que quieres cancelar esta solicitud?</Text>
            <Boton titulo="Sí, cancelar" cargando={accion === 'cancelar'}
              onPress={() => ejecutar('cancelar', () => api.post(`/solicitudes/${s.id}/cancelar`, {}))} />
            <Boton titulo="No, volver" variante="secundario" onPress={() => setConfirmarCancelar(false)} />
          </View>
        ) : (
          <Text style={[estilos.enlace, { color: colores.error }]} onPress={() => setConfirmarCancelar(true)}>
            Cancelar solicitud
          </Text>
        )
      ) : null}

      <Text style={estilos.subtitulo}>Historial</Text>
      <View style={estilos.tarjeta}>
        {s.eventos.map((e, i) => (
          <View key={i} style={estilos.evento}>
            <Text style={estilos.texto}>{NOMBRE_EVENTO[e.estado_nuevo] ?? e.estado_nuevo}
              {e.estado_anterior === 'asignada' && e.estado_nuevo === 'creada' ? ' (sin respuesta del prestador)' : ''}
            </Text>
            <Text style={estilos.suave}>{fechaCorta(e.creado_en)}{e.detalle ? ` · ${e.detalle}` : ''}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const estilos = crearEstilos((colores) => ({
  contenido: { padding: espacio.m, paddingBottom: espacio.xl, maxWidth: 720, width: '100%', alignSelf: 'center' },
  tarjeta: {
    backgroundColor: colores.superficie, boxShadow: colores.sombra, borderRadius: radio.m, padding: espacio.m,
    marginBottom: espacio.m, borderWidth: 1, borderColor: colores.bordeTarjeta,
  },
  fila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espacio.s },
  categoria: { fontSize: 18, fontWeight: '800', color: colores.texto, flex: 1 },
  descripcion: { fontSize: 15, color: colores.texto, marginVertical: espacio.s, fontStyle: 'italic' },
  subtitulo: { fontSize: 17, fontWeight: '700', color: colores.texto, marginVertical: espacio.s },
  nombre: { fontSize: 16, fontWeight: '700', color: colores.texto, marginBottom: 2 },
  texto: { fontSize: 15, color: colores.texto },
  suave: { fontSize: 13, color: colores.textoSuave, marginTop: espacio.xs },
  precio: { fontSize: 32, fontWeight: '800', color: colores.primarioOscuro, marginVertical: espacio.s },
  esperando: { backgroundColor: colores.avisoFondo, borderColor: colores.avisoBorde },
  confirmada: { backgroundColor: colores.exitoFondo, borderColor: colores.exitoBorde, gap: espacio.xs },
  enlace: { color: colores.primario, fontWeight: '600', fontSize: 15, textAlign: 'center', marginVertical: espacio.m },
  evento: { paddingVertical: espacio.s, borderBottomWidth: 1, borderBottomColor: colores.fondo },
}));
