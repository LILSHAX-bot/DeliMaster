import { StyleSheet, Text, View } from 'react-native';

// Etiqueta de color según el estado de una verificación (HU-11, HU-17)
const ESTADOS = {
  aprobada: { texto: '✓ Verificado', fondo: '#ECFDF5', color: '#047857' },
  pendiente: { texto: '⏳ En revisión', fondo: '#FEF3C7', color: '#92400E' },
  rechazada: { texto: '✕ Rechazada', fondo: '#FEE2E2', color: '#B91C1C' },
  vencida: { texto: '⚠ Vencida', fondo: '#FEE2E2', color: '#B91C1C' },
  sin_solicitar: { texto: 'Sin verificar', fondo: '#F3F4F6', color: '#4B5563' },
};

export function EstadoVerificacion({ estado }) {
  const e = ESTADOS[estado ?? 'sin_solicitar'] ?? ESTADOS.sin_solicitar;
  return (
    <View style={[estilos.etiqueta, { backgroundColor: e.fondo }]}>
      <Text style={[estilos.texto, { color: e.color }]}>{e.texto}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  etiqueta: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  texto: { fontSize: 12, fontWeight: '700' },
});
