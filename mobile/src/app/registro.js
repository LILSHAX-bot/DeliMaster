import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text } from 'react-native';
import { router } from 'expo-router';
import { Casilla } from '../components/Casilla';
import { useSesion } from '../context/sesion';
import { Boton } from '../components/Boton';
import { Campo } from '../components/Campo';
import { Aviso } from '../components/Aviso';
import { ES_PRO, ROL_APP } from '../lib/variante';
import { colores, crearEstilos, espacio } from '../theme';
import { useTema } from '../context/tema';

// Lite registra clientes; Pro registra prestadores (que luego completan su ficha).
export default function Registro() {
  useTema();   // vuelve a dibujarse al cambiar entre modo claro y oscuro
  const { registrar } = useSesion();
  const [datos, setDatos] = useState({ nombre: '', email: '', telefono: '', comuna: '', password: '' });
  const [errores, setErrores] = useState({});
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [acepta, setAcepta] = useState(false);

  const cambiar = (campo) => (valor) => setDatos((d) => ({ ...d, [campo]: valor }));

  async function enviar() {
    setError(null);
    setErrores({});
    setEnviando(true);
    try {
      // Los campos opcionales vacíos no se envían
      const cuerpo = Object.fromEntries(Object.entries(datos).filter(([, v]) => v.trim() !== ''));
      await registrar({ ...cuerpo, rol: ROL_APP, acepta_terminos: acepta });
    } catch (e) {
      setErrores(e.campos);
      setError(Object.keys(e.campos).length ? 'Revisa los campos marcados.' : e.message);
      setEnviando(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={estilos.contenido} keyboardShouldPersistTaps="handled">
        <Text style={estilos.intro}>
          {ES_PRO
            ? 'Crea tu cuenta de prestador. Después completarás tu ficha y, si tu oficio es regulado, tu verificación.'
            : 'Crea tu cuenta para contratar maestros verificados con pago protegido.'}
        </Text>
        <Aviso mensaje={error} />
        <Campo etiqueta={ES_PRO ? 'Nombre completo o de tu empresa' : 'Nombre completo'} value={datos.nombre}
          onChangeText={cambiar('nombre')} error={errores.nombre} autoComplete="name" textContentType="name" />
        <Campo etiqueta="Correo" value={datos.email} onChangeText={cambiar('email')} error={errores.email}
          keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
        <Campo etiqueta="Celular (opcional)" value={datos.telefono} onChangeText={cambiar('telefono')}
          error={errores.telefono} placeholder="9 1234 5678" keyboardType="phone-pad"
          ayuda={ES_PRO ? 'Nunca se muestra a los clientes.' : 'Nunca se muestra a los prestadores.'} />
        <Campo etiqueta="Comuna (opcional)" value={datos.comuna} onChangeText={cambiar('comuna')}
          error={errores.comuna} placeholder="Chillán" />
        <Campo etiqueta="Contraseña" value={datos.password} onChangeText={cambiar('password')}
          error={errores.password} secureTextEntry autoComplete="new-password" textContentType="newPassword"
          ayuda="Mínimo 8 caracteres, con letras y números." />
        <Casilla marcada={acepta} onCambio={setAcepta} error={errores.acepta_terminos}>
          Acepto los{' '}
          <Text style={estilos.enlace} onPress={() => router.push('/terminos')}>Términos de uso</Text>
          {' '}y la{' '}
          <Text style={estilos.enlace} onPress={() => router.push('/privacidad')}>Política de privacidad</Text>
          {' '}de DeliMaster.
        </Casilla>
        <Boton titulo="Crear cuenta" onPress={enviar} cargando={enviando} deshabilitado={!acepta} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const estilos = crearEstilos((colores) => ({
  contenido: { padding: espacio.l, maxWidth: 480, width: '100%', alignSelf: 'center' },
  intro: { fontSize: 15, color: colores.textoSuave, marginBottom: espacio.l },
  enlace: { color: colores.primario, fontWeight: '700', textDecorationLine: 'underline' },
}));
