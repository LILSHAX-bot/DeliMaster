import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { colores, espacio, radio } from '../theme';

export function Boton({ titulo, onPress, cargando = false, variante = 'primario', deshabilitado = false }) {
  const inactivo = cargando || deshabilitado;
  const secundario = variante === 'secundario';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactivo, busy: cargando }}
      onPress={onPress}
      disabled={inactivo}
      style={({ pressed }) => [
        estilos.base,
        secundario ? estilos.secundario : estilos.primario,
        pressed && !inactivo && { opacity: 0.85 },
        inactivo && { opacity: 0.6 },
      ]}
    >
      {cargando ? (
        <ActivityIndicator color={secundario ? colores.primario : '#fff'} />
      ) : (
        <Text style={[estilos.texto, secundario && { color: colores.primario }]}>{titulo}</Text>
      )}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  base: {
    minHeight: 50,
    borderRadius: radio.m,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: espacio.l,
  },
  primario: { backgroundColor: colores.primario },
  secundario: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colores.primario },
  texto: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
