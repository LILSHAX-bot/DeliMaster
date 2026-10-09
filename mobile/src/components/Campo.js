import { Text, TextInput, View } from 'react-native';
import { colores, crearEstilos, espacio, radio } from '../theme';
import { useTema } from '../context/tema';

// Campo de formulario con etiqueta y mensaje de error (los errores vienen por campo desde la API).
export function Campo({ etiqueta, error, ayuda, ...props }) {
  const { esOscuro } = useTema();
  return (
    <View style={estilos.contenedor}>
      <Text style={estilos.etiqueta}>{etiqueta}</Text>
      <TextInput
        placeholderTextColor={colores.textoSuave}
        style={[estilos.input, error && estilos.inputError]}
        accessibilityLabel={etiqueta}
        keyboardAppearance={esOscuro ? 'dark' : 'light'}
        {...props}
      />
      {error ? <Text style={estilos.error}>{error}</Text> : ayuda ? <Text style={estilos.ayuda}>{ayuda}</Text> : null}
    </View>
  );
}

const estilos = crearEstilos((colores) => ({
  contenedor: { marginBottom: espacio.m },
  etiqueta: { fontSize: 14, fontWeight: '600', color: colores.texto, marginBottom: espacio.xs },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colores.borde,
    borderRadius: radio.s,
    paddingHorizontal: espacio.m,
    fontSize: 16,
    color: colores.texto,
    backgroundColor: colores.superficie,
  },
  inputError: { borderColor: colores.error },
  error: { color: colores.error, fontSize: 13, marginTop: espacio.xs },
  ayuda: { color: colores.textoSuave, fontSize: 13, marginTop: espacio.xs },
}));
