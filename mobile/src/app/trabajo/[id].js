import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { api } from '../../lib/api';
import { pesos, fechaCorta, hora } from '../../lib/formato';
import { Aviso } from '../../components/Aviso';
import { Boton } from '../../components/Boton';
import { Campo } from '../../components/Campo';
import { EstadoSolicitud } from '../../components/EstadoSolicitud';
import { CuentaRegresiva } from '../../components/CuentaRegresiva';
import { SelectorEstrellas } from '../../components/SelectorEstrellas';
import { GastosDelTrabajo } from '../../components/GastosDelTrabajo';
import { FotosEvidencia } from '../../components/FotosEvidencia';
import { colores, crearEstilos, espacio, radio } from '../../theme';
import { useTema } from '../../context/tema';

// Pro: detalle de un trabajo asignado. HU-05: aceptar (con precio) o rechazar dentro del plazo.
export default function DetalleTrabajo() {
  useTema();   // vuelve a dibujarse al cambiar entre modo claro y oscuro
  const { id } = useLocalSearchParams();
  const [s, setS] = useState(null);
  const [precio, setPrecio] = useState('');
  const [errorPrecio, setErrorPrecio] = useState(null);
  const [error, setError] = useState(null);
  const [accion, setAccion] = useState(null);
  const [confirmarFin, setConfirmarFin] = useState(false);

  async function finalizar() {
    setError(null);
    setAccion('finalizar');
    try {
      setS((await api.post(`/solicitudes/${id}/finalizar`, {})).solicitud);
    } catch (e) {
      setError(e.message);
    } finally {
      setAccion(null);
      setConfirmarFin(false);
    }
  }

  const cargar = useCallback(async () => {
    try {
      setS((await api.get(`/solicitudes/${id}`)).solicitud);
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useFocusEffect(useCallback(() => { cargar(); }, [cargar]));

  async function responder(aceptar) {
    setError(null);
    setErrorPrecio(null);
    // "45.000" o "45000" → 45000
    const monto = Number(precio.replace(/\D/g, ''));
    if (aceptar && !monto) return setErrorPrecio('Indica cuánto cobrarás por el trabajo');
    setAccion(aceptar ? 'aceptar' : 'rechazar');
    try {
      const r = await api.post(`/solicitudes/${id}/responder`, aceptar ? { aceptar, precio: monto } : { aceptar });
      if (aceptar) setS(r.solicitud);
      else router.replace('/recibidas'); // al rechazar, la solicitud deja de ser suya
    } catch (e) {
      if (e.campos?.precio) setErrorPrecio(e.campos.precio);
      else setError(e.message);
      await cargar();
    } finally {
      setAccion(null);
    }
  }

  if (!s) {
    return error ? <View style={estilos.contenido}><Aviso mensaje={error} /></View>
      : <ActivityIndicator color={colores.primario} style={{ marginTop: espacio.xl }} />;
  }

  return (
    <ScrollView contentContainerStyle={estilos.contenido} keyboardShouldPersistTaps="handled">
      <View style={estilos.tarjeta}>
        <View style={estilos.fila}>
          <Text style={estilos.categoria}>{s.categoria_nombre}</Text>
          <EstadoSolicitud estado={s.estado} vista="prestador" />
        </View>
        <Text style={estilos.descripcion}>“{s.descripcion}”</Text>
        <Text style={estilos.suave}>Cliente: {s.cliente.nombre} · 📍 {s.comuna}</Text>
        <Text style={estilos.suave}>Publicada: {fechaCorta(s.creado_en)}</Text>
      </View>

      <Aviso mensaje={error} />

      {/* HU-04: chat con el cliente (por ejemplo, para aclarar el trabajo antes de dar un precio) */}
      <View style={{ marginBottom: espacio.m }}>
        <Boton titulo={`💬 Chat con ${s.cliente.nombre}`} variante="secundario" onPress={() => router.push(`/chat/${s.id}`)} />
      </View>

      {s.estado === 'asignada' ? (
        <View style={[estilos.tarjeta, estilos.responder]}>
          <Text style={estilos.titulo}>{s.cliente.nombre} te eligió para este trabajo</Text>
          <Text style={estilos.texto}>
            Responde antes de las {hora(s.responder_antes_de)} · quedan{' '}
            <CuentaRegresiva hasta={s.responder_antes_de} alVencer={cargar} />
          </Text>
          <View style={{ marginTop: espacio.m }}>
            <Campo
              etiqueta="¿Cuánto cobrarás? (CLP)"
              value={precio}
              onChangeText={setPrecio}
              error={errorPrecio}
              placeholder="Ej.: 45000"
              keyboardType="number-pad"
              ayuda="El cliente paga este monto en la app y queda retenido hasta el cierre del trabajo."
            />
          </View>
          <Boton titulo="Aceptar trabajo" onPress={() => responder(true)} cargando={accion === 'aceptar'} deshabilitado={Boolean(accion)} />
          <View style={{ marginTop: espacio.s }}>
            <Boton titulo="Rechazar" variante="secundario" onPress={() => responder(false)}
              cargando={accion === 'rechazar'} deshabilitado={Boolean(accion)} />
          </View>
        </View>
      ) : null}

      {s.estado === 'confirmada' ? (
        <View style={[estilos.tarjeta, estilos.confirmada]}>
          <Text style={estilos.titulo}>Aceptaste por {pesos(s.precio_acordado)}</Text>
          <Text style={estilos.texto}>
            Cuando {s.cliente.nombre} pague, el dinero quedará retenido en DeliMaster y se te transferirá al cerrar el trabajo.
          </Text>
        </View>
      ) : null}

      {s.estado === 'pagada' ? (
        <View style={[estilos.tarjeta, estilos.confirmada]}>
          <Text style={estilos.titulo}>🔒 {s.cliente.nombre} pagó {pesos(s.precio_acordado)}</Text>
          <Text style={estilos.texto}>
            El dinero está retenido en DeliMaster. Haz el trabajo y, cuando el cliente confirme el cierre, se te transferirá
            el monto menos la comisión de la plataforma. Ya pueden compartir datos de contacto en el chat.
          </Text>
          <View style={{ marginTop: espacio.m, gap: espacio.s }}>
            {confirmarFin ? (
              <>
                <Text style={estilos.texto}>¿Terminaste el trabajo? El cliente podrá confirmar el cierre o reportar un problema; si no responde, se cerrará automáticamente.</Text>
                <Boton titulo="Sí, lo terminé" onPress={finalizar} cargando={accion === 'finalizar'} />
                <Boton titulo="Todavía no" variante="secundario" onPress={() => setConfirmarFin(false)} />
              </>
            ) : (
              <Boton titulo="Marcar trabajo como terminado" onPress={() => setConfirmarFin(true)} />
            )}
          </View>
        </View>
      ) : null}

      {s.estado === 'finalizada' ? (
        <View style={[estilos.tarjeta, estilos.responder]}>
          <Text style={estilos.titulo}>Esperando que {s.cliente.nombre} confirme el cierre</Text>
          <Text style={estilos.texto}>
            Si no responde, el trabajo se cerrará automáticamente el {fechaCorta(s.cierre_automatico_en)} y se liberará tu pago.
          </Text>
        </View>
      ) : null}

      {s.estado === 'cerrada' ? (
        <View style={[estilos.tarjeta, estilos.confirmada]}>
          <Text style={estilos.titulo}>
            {s.estado_pago === 'transferido' ? '✔ Trabajo cerrado: pago transferido' : '✔ Trabajo cerrado: pago liberado'}
          </Text>
          {s.monto_neto ? (
            <Text style={estilos.texto}>
              {s.estado_pago === 'transferido'
                ? `Te transferimos ${pesos(s.monto_neto)} el ${fechaCorta(s.transferido_en)} (${pesos(s.precio_acordado)} menos ${pesos(s.comision)} de comisión).`
                : `Recibirás ${pesos(s.monto_neto)} por transferencia dentro de 48 horas hábiles (${pesos(s.precio_acordado)} menos ${pesos(s.comision)} de comisión).`}
            </Text>
          ) : null}
          {s.resena ? (
            <View style={{ marginTop: espacio.m }}>
              <Text style={estilos.suave}>Calificación de {s.cliente.nombre}</Text>
              <SelectorEstrellas valor={s.resena.estrellas} soloLectura tamano={24} />
              {s.resena.comentario ? <Text style={estilos.texto}>“{s.resena.comentario}”</Text> : null}
            </View>
          ) : <Text style={[estilos.suave, { marginTop: espacio.s }]}>{s.cliente.nombre} aún no deja su calificación.</Text>}
        </View>
      ) : null}

      {s.estado === 'en_disputa' ? (
        <View style={[estilos.tarjeta, estilos.responder]}>
          <Text style={estilos.titulo}>{s.cliente.nombre} reportó un problema</Text>
          {s.motivo_disputa ? <Text style={estilos.texto}>“{s.motivo_disputa}”</Text> : null}
          <Text style={estilos.suave}>El equipo DeliMaster revisará el caso. El pago sigue retenido mientras tanto.</Text>
        </View>
      ) : null}

      {/* HU-16: fotos del trabajo terminado, como respaldo si el cliente reclama */}
      {['pagada', 'finalizada', 'en_disputa', 'cerrada'].includes(s.estado) ? (
        <FotosEvidencia solicitudId={s.id} titulo="Fotos del trabajo"
          ayuda="Sube fotos del trabajo terminado: son tu respaldo si el cliente reporta un problema." />
      ) : null}

      {/* HU-09: panel contable del trabajo (desde que el prestador aceptó) */}
      {['confirmada', 'pagada', 'finalizada', 'cerrada', 'en_disputa'].includes(s.estado) ? (
        <GastosDelTrabajo solicitudId={s.id} />
      ) : null}

      {s.estado === 'cancelada' ? (
        <View style={estilos.tarjeta}>
          <Text style={estilos.texto}>
            {s.estado_pago === 'reembolsado'
              ? 'El equipo DeliMaster revisó el reclamo del cliente y le devolvió el pago. Puedes ver el detalle en el historial.'
              : 'El cliente canceló esta solicitud.'}
          </Text>
        </View>
      ) : null}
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
  titulo: { fontSize: 16, fontWeight: '700', color: colores.texto, marginBottom: espacio.xs },
  texto: { fontSize: 15, color: colores.texto },
  suave: { fontSize: 13, color: colores.textoSuave, marginTop: espacio.xs },
  responder: { backgroundColor: colores.avisoFondo, borderColor: colores.avisoBorde },
  confirmada: { backgroundColor: colores.exitoFondo, borderColor: colores.exitoBorde },
}));
