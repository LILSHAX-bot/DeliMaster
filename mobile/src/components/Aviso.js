import { StyleSheet, Text, View } from 'react-native';
import { colores, espacio, radio } from '../theme';

// Mensaje de error general (por ejemplo, credenciales incorrectas o sin conexión).
export function Aviso({ mensaje }) {
  if (!mensaje) return null;
  return (
    <View style={estilos.caja} accessibilityRole="alert">
      <Text style={estilos.texto}>{mensaje}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  caja: {
    backgroundColor: colores.errorSuave,
    borderRadius: radio.s,
    padding: espacio.m,
    marginBottom: espacio.m,
  },
  texto: { color: colores.error, fontSize: 14 },
});
