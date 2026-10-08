import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SesionProvider, useSesion } from '../context/sesion';
import { ColaProvider } from '../context/cola';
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
        <Stack.Screen name="recibidas" options={{ title: 'Solicitudes recibidas' }} />
        <Stack.Screen name="trabajo/[id]" options={{ title: 'Detalle del trabajo' }} />
        <Stack.Screen name="finanzas" options={{ title: 'Mis finanzas' }} />
        <Stack.Screen name="datos-pago" options={{ title: 'Datos para recibir pagos' }} />
      </Stack.Protected>

      {/* DeliMaster Lite (cliente): catálogo (HU-01) y perfil del prestador (HU-02) */}
      <Stack.Protected guard={conSesion && !ES_PRO}>
        <Stack.Screen name="index" options={{ title: 'DeliMaster' }} />
        <Stack.Screen name="prestador/[id]" options={{ title: 'Perfil del prestador' }} />
        <Stack.Screen name="nueva-solicitud" options={{ title: 'Pedir un servicio' }} />
        <Stack.Screen name="solicitudes" options={{ title: 'Mis solicitudes' }} />
        <Stack.Screen name="solicitud/[id]" options={{ title: 'Mi solicitud' }} />
      </Stack.Protected>

      {/* Compartido por ambas apps: chat de una solicitud (HU-04) */}
      <Stack.Protected guard={conSesion}>
        <Stack.Screen name="chat/[id]" options={{ title: 'Chat' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SesionProvider>
      {/* HU-12: la cola sin conexión necesita la sesión para saber de quién son las solicitudes */}
      <ColaProvider>
        <StatusBar style="dark" />
        <Navegacion />
      </ColaProvider>
    </SesionProvider>
  );
}
