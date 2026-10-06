import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SesionProvider, useSesion } from '../context/sesion';
import { ES_PRO, NOMBRE_APP } from '../lib/variante';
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
  // El orden importa: si una ruta queda bloqueada, Expo Router lleva a la primera disponible.
  return (
    <Stack
      screenOptions={{
        headerTintColor: colores.primario,
        headerTitleStyle: { color: colores.texto, fontWeight: '700' },
        contentStyle: { backgroundColor: colores.fondo },
      }}
    >
      {/* Sin sesión: inicio de sesión y registro */}
      <Stack.Protected guard={!conSesion}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="registro" options={{ title: 'Crear cuenta' }} />
      </Stack.Protected>

      {/* DeliMaster Pro (prestador): panel, ficha y verificaciones */}
      <Stack.Protected guard={conSesion && ES_PRO}>
        <Stack.Screen name="panel" options={{ title: NOMBRE_APP }} />
        <Stack.Screen name="ficha" options={{ title: 'Editar mi ficha' }} />
        <Stack.Screen name="verificaciones" options={{ title: 'Verificaciones' }} />
      </Stack.Protected>

      {/* DeliMaster Lite (cliente): catálogo (HU-01) y perfil del prestador (HU-02) */}
      <Stack.Protected guard={conSesion && !ES_PRO}>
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
