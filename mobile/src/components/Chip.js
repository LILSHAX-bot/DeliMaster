import { Pressable, Text } from 'react-native';
import { colores, crearEstilos, espacio } from '../theme';

export function Chip({ texto, activo, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: activo }}
      onPress={onPress}
      style={[estilos.chip, activo && estilos.activo]}
    >
      <Text style={[estilos.texto, activo && estilos.textoActivo]} numberOfLines={1}>{texto}</Text>
    </Pressable>
  );
}

const estilos = crearEstilos((colores) => ({
  chip: {
    paddingHorizontal: espacio.m,
    height: 36,
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colores.borde,
    backgroundColor: colores.superficie,
    marginRight: espacio.s,
  },
  activo: { backgroundColor: colores.primario, borderColor: colores.primario },
  texto: { color: colores.texto, fontSize: 14 },
  textoActivo: { color: colores.sobrePrimario, fontWeight: '600' },
}));
