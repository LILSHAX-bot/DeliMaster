import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SesionProvider, useSesion } from '../context/sesion';
import { colores } from '../theme';

function Navegacion() {
  const { usuario, cargando } = useSesion();

  // Mientras se revisa si hay una sesión guardada
  if (cargando) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colores.fondo }}>
        <ActivityIndicator size="large" color={colores.primario} />
      </View>
    );
  }

  const conSesion = Boolean(usuario);
  return (
    <Stack
      screenOptions={{
        headerTintColor: colores.primario,
        headerTitleStyle: { color: colores.texto, fontWeight: '700' },
        contentStyle: { backgroundColor: colores.fondo },
      }}
    >
      {/* Sin sesión: solo inicio de sesión y registro */}
      <Stack.Protected guard={!conSesion}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="registro" options={{ title: 'Crear cuenta' }} />
      </Stack.Protected>

      {/* Con sesión: catálogo (HU-01) y perfil del prestador (HU-02) */}
      <Stack.Protected guard={conSesion}>
        <Stack.Screen name="index" options={{ title: 'DeliMaster' }} />
        <Stack.Screen name="prestador/[id]" options={{ title: 'Perfil del prestador' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SesionProvider>
      <StatusBar style="dark" />
      <Navegacion />
    </SesionProvider>
  );
}
