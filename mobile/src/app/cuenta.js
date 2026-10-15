import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { guardarTarjeta } from '../lib/pago';
import { ES_PRO } from '../lib/variante';
import { api } from '../lib/api';
import { useSesion } from '../context/sesion';
import { Aviso } from '../components/Aviso';
import { Boton } from '../components/Boton';
import { Campo } from '../components/Campo';
import { SelectorComuna } from '../components/SelectorComuna';
import { colores, crearEstilos, espacio, radio } from '../theme';
import { useTema } from '../context/tema';

// Mi cuenta (ambas apps): datos personales, apariencia, cambio de contraseña, documentos legales y cierre de sesión
export default function Cuenta() {
  useTema();   // vuelve a dibujarse al cambiar entre modo claro y oscuro
  const { usuario, actualizarUsuario, abrirSesion, cerrarSesion } = useSesion();

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={estilos.contenido} keyboardShouldPersistTaps="handled">
        <MisDatos usuario={usuario} alGuardar={actualizarUsuario} />
        <Apariencia />
        {ES_PRO ? null : <TarjetaGuardada />}
        <CambiarPassword alCambiar={abrirSesion} />

        <View style={estilos.tarjeta}>
          <Text style={estilos.titulo}>Documentos</Text>
          <Enlace texto="Términos de uso" onPress={() => router.push('/terminos')} />
          <Enlace texto="Política de privacidad" onPress={() => router.push('/privacidad')} />
        </View>

        <Boton titulo="Cerrar sesión" variante="secundario" onPress={cerrarSesion} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// Modo claro u oscuro: el cambio se ve de inmediato y queda guardado en este dispositivo
const OPCIONES_TEMA = [
  ['sistema', 'Automático', '📱'],
  ['claro', 'Claro', '☀️'],
  ['oscuro', 'Oscuro', '🌙'],
];

function Apariencia() {
  const { preferencia, cambiarPreferencia } = useTema();
  return (
    <View style={estilos.tarjeta}>
      <Text style={estilos.titulo}>Apariencia</Text>
      <View style={estilos.opcionesTema} accessibilityRole="radiogroup">
        {OPCIONES_TEMA.map(([valor, nombre, icono]) => {
          const elegida = preferencia === valor;
          return (
            <Pressable key={valor} onPress={() => cambiarPreferencia(valor)} accessibilityRole="radio"
              accessibilityState={{ checked: elegida }} accessibilityLabel={`Modo ${nombre.toLowerCase()}`}
              style={[estilos.opcionTema, elegida && estilos.opcionTemaElegida]}>
              <Text style={estilos.opcionIcono}>{icono}</Text>
              <Text style={[estilos.opcionTexto, elegida && estilos.opcionTextoElegida]}>{nombre}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={estilos.ayudaTema}>
        {preferencia === 'sistema'
          ? 'Cambia sola según el modo claro u oscuro de tu teléfono.'
          : 'Queda guardado en este dispositivo.'}
      </Text>
    </View>
  );
}

// Lite: la tarjeta guardada para pagar sin volver a ingresarla (Webpay Oneclick)
function TarjetaGuardada() {
  const { pago } = useLocalSearchParams();   // al volver de Transbank (versión web)
  const [tarjeta, setTarjeta] = useState(undefined);
  const [accion, setAccion] = useState(null);
  const [confirmar, setConfirmar] = useState(false);
  const [mensaje, setMensaje] = useState(pago === 'tarjeta_guardada' ? '✔ Tu tarjeta quedó guardada.' : null);
  const [error, setError] = useState(null);

  const cargar = useCallback(() => {
    api.get('/pagos/tarjeta').then((r) => setTarjeta(r.tarjeta)).catch((e) => setError(e.message));
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  async function cambiar() {
    setError(null);
    setMensaje(null);
    setAccion('guardar');
    try {
      const r = await guardarTarjeta();   // en web la página se va a Transbank y vuelve aquí
      if (r === 'tarjeta_guardada') setMensaje('✔ Tu tarjeta quedó guardada.');
      if (r) cargar();
    } catch (e) {
      setError(e.message);
    } finally {
      setAccion(null);
    }
  }

  async function quitar() {
    setError(null);
    setAccion('quitar');
    try {
      setTarjeta((await api.delete('/pagos/tarjeta')).tarjeta);
      setMensaje('Quitamos tu tarjeta guardada.');
      setConfirmar(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setAccion(null);
    }
  }

  if (tarjeta === undefined) return error ? <Aviso mensaje={error} /> : null;
  return (
    <View style={estilos.tarjeta}>
      <Text style={estilos.titulo}>💳 Tarjeta guardada</Text>
      {mensaje ? <Text style={estilos.ok}>{mensaje}</Text> : null}
      <Aviso mensaje={error} />
      {tarjeta ? (
        <Text style={estilos.ayudaTema}>
          <Text style={{ fontWeight: '700', color: colores.texto }}>{tarjeta.tipo ?? 'Tarjeta'} •••• {tarjeta.ultimos4}</Text>
          {'  '}· la usas para pagar con un toque. Transbank la guarda; DeliMaster solo ve los últimos 4 dígitos.
        </Text>
      ) : (
        <Text style={estilos.ayudaTema}>
          No tienes una tarjeta guardada. Guárdala para pagar el saldo y tus próximos trabajos sin volver a ingresarla
          (Transbank hace un pequeño cobro de validación que se devuelve).
        </Text>
      )}
      <View style={{ gap: espacio.s, marginTop: espacio.s }}>
        <Boton titulo={tarjeta ? 'Cambiar tarjeta' : 'Guardar una tarjeta'} variante={tarjeta ? 'secundario' : 'primario'}
          onPress={cambiar} cargando={accion === 'guardar'} deshabilitado={Boolean(accion)} />
        {tarjeta ? (
          confirmar ? (
            <>
              <Text style={estilos.ayudaTema}>¿Quitar la tarjeta •••• {tarjeta.ultimos4}? En el próximo pago tendrás que ingresarla en Webpay.</Text>
              <Boton titulo="Sí, quitar la tarjeta" variante="secundario" onPress={quitar} cargando={accion === 'quitar'} />
              <Boton titulo="Volver" variante="secundario" onPress={() => setConfirmar(false)} />
            </>
          ) : <Boton titulo="Quitar tarjeta" variante="secundario" onPress={() => setConfirmar(true)} deshabilitado={Boolean(accion)} />
        ) : null}
      </View>
    </View>
  );
}

function Enlace({ texto, onPress }) {
  return (
    <Pressable onPress={onPress} style={estilos.enlaceFila} accessibilityRole="link">
      <Text style={estilos.enlace}>{texto}</Text>
      <Text style={estilos.enlace}>→</Text>
    </Pressable>
  );
}

function MisDatos({ usuario, alGuardar }) {
  const [datos, setDatos] = useState({
    nombre: usuario.nombre, telefono: usuario.telefono ?? '', comuna: usuario.comuna ?? '',
  });
  const [errores, setErrores] = useState({});
  const [error, setError] = useState(null);
  const [exito, setExito] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const cambiar = (campo) => (valor) => { setDatos((d) => ({ ...d, [campo]: valor })); setExito(null); };

  async function guardar() {
    setGuardando(true);
    setError(null);
    setErrores({});
    try {
      const cuerpo = { nombre: datos.nombre.trim(), telefono: datos.telefono.trim() };
      if (datos.comuna.trim()) cuerpo.comuna = datos.comuna.trim();
      const { usuario: u } = await api.put('/auth/yo', cuerpo);
      alGuardar(u);
      setDatos({ nombre: u.nombre, telefono: u.telefono ?? '', comuna: u.comuna ?? '' });
      setExito('Datos guardados.');
    } catch (e) {
      setErrores(e.campos ?? {});
      setError(Object.keys(e.campos ?? {}).length ? 'Revisa los campos marcados.' : e.message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <View style={estilos.tarjeta}>
      <Text style={estilos.titulo}>Mis datos</Text>
      <Aviso mensaje={error} />
      {exito ? <Text style={estilos.exito}>{exito}</Text> : null}
      <Campo etiqueta="Nombre" value={datos.nombre} onChangeText={cambiar('nombre')} error={errores.nombre} autoComplete="name" />
      <Text style={estilos.etiqueta}>Correo</Text>
      <Text style={estilos.fijo}>{usuario.email}</Text>
      <Campo etiqueta="Celular (opcional)" value={datos.telefono} onChangeText={cambiar('telefono')} error={errores.telefono}
        placeholder="9 1234 5678" keyboardType="phone-pad" ayuda="Nunca se muestra a la otra parte. Déjalo vacío para quitarlo." />
      <SelectorComuna etiqueta="Comuna" valor={datos.comuna || null} onCambio={(c) => cambiar('comuna')(c ?? '')}
        error={errores.comuna} />
      <Boton titulo="Guardar datos" onPress={guardar} cargando={guardando} deshabilitado={datos.nombre.trim().length < 2} />
    </View>
  );
}

function CambiarPassword({ alCambiar }) {
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetir, setRepetir] = useState('');
  const [errores, setErrores] = useState({});
  const [error, setError] = useState(null);
  const [exito, setExito] = useState(null);
  const [guardando, setGuardando] = useState(false);

  async function cambiar() {
    setError(null);
    setErrores({});
    setExito(null);
    if (nueva !== repetir) {
      setErrores({ repetir: 'Las contraseñas no coinciden' });
      return;
    }
    setGuardando(true);
    try {
      // La API cierra las demás sesiones y entrega un token nuevo para seguir en esta
      await alCambiar(await api.put('/auth/password', { actual, nueva }));
      setActual(''); setNueva(''); setRepetir('');
      setExito('Contraseña cambiada. Se cerraron tus sesiones en otros dispositivos.');
    } catch (e) {
      setErrores(e.campos ?? {});
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <View style={estilos.tarjeta}>
      <Text style={estilos.titulo}>Cambiar contraseña</Text>
      <Aviso mensaje={error} />
      {exito ? <Text style={estilos.exito}>{exito}</Text> : null}
      <Campo etiqueta="Contraseña actual" value={actual} onChangeText={setActual} error={errores.actual}
        secureTextEntry autoComplete="current-password" textContentType="password" />
      <Campo etiqueta="Nueva contraseña" value={nueva} onChangeText={setNueva} error={errores.nueva}
        secureTextEntry autoComplete="new-password" textContentType="newPassword" ayuda="Mínimo 8 caracteres, con letras y números." />
      <Campo etiqueta="Repite la nueva contraseña" value={repetir} onChangeText={setRepetir} error={errores.repetir}
        secureTextEntry autoComplete="new-password" textContentType="newPassword" />
      <Boton titulo="Cambiar contraseña" onPress={cambiar} cargando={guardando} deshabilitado={!actual || !nueva || !repetir} />
    </View>
  );
}

const estilos = crearEstilos((colores) => ({
  contenido: { padding: espacio.m, paddingBottom: espacio.xl, maxWidth: 720, width: '100%', alignSelf: 'center' },
  tarjeta: {
    backgroundColor: colores.superficie, boxShadow: colores.sombra, borderRadius: radio.m, padding: espacio.m,
    marginBottom: espacio.m, borderWidth: 1, borderColor: colores.bordeTarjeta,
  },
  titulo: { fontSize: 17, fontWeight: '700', color: colores.texto, marginBottom: espacio.m },
  etiqueta: { fontSize: 14, fontWeight: '600', color: colores.texto, marginBottom: espacio.xs },
  fijo: { fontSize: 16, color: colores.textoSuave, marginBottom: espacio.m },
  exito: { color: colores.verificado, fontSize: 14, fontWeight: '600', marginBottom: espacio.m },
  enlaceFila: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: espacio.s },
  enlace: { color: colores.primario, fontWeight: '700', fontSize: 15 },
  opcionesTema: { flexDirection: 'row', gap: espacio.s },
  opcionTema: {
    flex: 1, alignItems: 'center', gap: espacio.xs, paddingVertical: espacio.m, borderRadius: radio.m,
    borderWidth: 1.5, borderColor: colores.borde, backgroundColor: colores.fondo,
  },
  opcionTemaElegida: { borderColor: colores.primario, backgroundColor: colores.primarioSuave },
  opcionIcono: { fontSize: 22, color: colores.texto },
  opcionTexto: { fontSize: 14, fontWeight: '600', color: colores.texto },
  opcionTextoElegida: { color: colores.primarioOscuro },
  ayudaTema: { fontSize: 13, color: colores.textoSuave, marginTop: espacio.s },
  ok: { color: colores.exitoTexto, fontWeight: '700', fontSize: 14, marginBottom: espacio.xs },
}));
