import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link } from 'expo-router';
import { useSesion } from '../context/sesion';
import { Boton } from '../components/Boton';
import { Campo } from '../components/Campo';
import { Aviso } from '../components/Aviso';
import { ES_PRO, NOMBRE_APP } from '../lib/variante';
import { colores, crearEstilos, espacio } from '../theme';
import { useTema } from '../context/tema';

export default function Login() {
  useTema();   // vuelve a dibujarse al cambiar entre modo claro y oscuro
  const { iniciarSesion } = useSesion();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);

  async function enviar() {
    setError(null);
    if (!email.trim() || !password) {
      setError('Ingresa tu correo y tu contraseña.');
      return;
    }
    setEnviando(true);
    try {
      await iniciarSesion(email.trim(), password);
      // Al abrirse la sesión, la navegación muestra el catálogo automáticamente.
    } catch (e) {
      setError(e.message);
      setEnviando(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colores.fondo }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={estilos.contenido} keyboardShouldPersistTaps="handled">
          <View style={estilos.marca}>
            <View style={[estilos.logo, ES_PRO && { backgroundColor: colores.logoPro }]}>
              <Text style={[estilos.logoTexto, ES_PRO && { color: '#FFFFFF' }]}>D</Text>
            </View>
            <Text style={estilos.titulo}>{NOMBRE_APP}</Text>
            <Text style={estilos.subtitulo}>
              {ES_PRO
                ? 'Más clientes, cobro asegurado y tus finanzas en orden'
                : 'Maestros y trabajos de campo verificados en Chillán'}
            </Text>
          </View>

          <Aviso mensaje={error} />
          <Campo
            etiqueta="Correo"
            value={email}
            onChangeText={setEmail}
            placeholder="tucorreo@ejemplo.cl"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
          />
          <Campo
            etiqueta="Contraseña"
            value={password}
            onChangeText={setPassword}
            placeholder="Tu contraseña"
            secureTextEntry
            autoComplete="password"
            textContentType="password"
            onSubmitEditing={enviar}
          />
          <Boton titulo="Iniciar sesión" onPress={enviar} cargando={enviando} />
          <Link href="/recuperar" style={[estilos.enlace, estilos.olvido]}>¿Olvidaste tu contraseña?</Link>

          <View style={estilos.pie}>
            <Text style={estilos.pieTexto}>¿No tienes cuenta? </Text>
            <Link href="/registro" style={estilos.enlace}>Regístrate</Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const estilos = crearEstilos((colores) => ({
  contenido: { flexGrow: 1, justifyContent: 'center', padding: espacio.l, maxWidth: 480, width: '100%', alignSelf: 'center' },
  marca: { alignItems: 'center', marginBottom: espacio.xl },
  logo: {
    width: 64, height: 64, borderRadius: 18, backgroundColor: colores.primario,
    alignItems: 'center', justifyContent: 'center', marginBottom: espacio.m,
  },
  logoTexto: { color: colores.sobrePrimario, fontSize: 32, fontWeight: '800' },
  titulo: { fontSize: 28, fontWeight: '800', color: colores.texto },
  subtitulo: { fontSize: 15, color: colores.textoSuave, marginTop: espacio.xs, textAlign: 'center' },
  pie: { flexDirection: 'row', justifyContent: 'center', marginTop: espacio.l },
  pieTexto: { color: colores.textoSuave, fontSize: 15 },
  enlace: { color: colores.primario, fontSize: 15, fontWeight: '700' },
  olvido: { textAlign: 'center', marginTop: espacio.m },
}));
