import { Pressable, Text, View } from 'react-native';
import { colores, crearEstilos, espacio } from '../theme';

// Lista de opciones que se marcan y desmarcan (comunas, categorías).
// opciones: [{ valor, etiqueta }]   seleccion: array de valores
export function SeleccionMultiple({ opciones, seleccion, onCambio }) {
  const alternar = (valor) =>
    onCambio(seleccion.includes(valor) ? seleccion.filter((v) => v !== valor) : [...seleccion, valor]);

  return (
    <View style={estilos.contenedor}>
      {opciones.map(({ valor, etiqueta }) => {
        const activo = seleccion.includes(valor);
        return (
          <Pressable
            key={valor}
            onPress={() => alternar(valor)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: activo }}
            style={[estilos.opcion, activo && estilos.activa]}
          >
            <Text style={[estilos.texto, activo && estilos.textoActivo]}>{activo ? '✓ ' : ''}{etiqueta}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const estilos = crearEstilos((colores) => ({
  contenedor: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s },
  opcion: {
    paddingHorizontal: 14,
    height: 36,
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colores.borde,
    backgroundColor: colores.superficie,
  },
  activa: { backgroundColor: colores.primarioSuave, borderColor: colores.primario },
  texto: { color: colores.texto, fontSize: 14 },
  textoActivo: { color: colores.primarioOscuro, fontWeight: '600' },
}));
