import { StyleSheet, Text, View } from 'react-native';

// Etiqueta de color para cada estado de la máquina de estados de la solicitud.
// Los textos cambian según quién mira (cliente o prestador).
const ESTADOS = {
  creada: { cliente: 'Elige un prestador', prestador: 'Disponible', fondo: '#E0F2FE', color: '#075985' },
  asignada: { cliente: 'Esperando respuesta', prestador: 'Responde ahora', fondo: '#FEF3C7', color: '#92400E' },
  confirmada: { cliente: 'Lista para pagar', prestador: 'Esperando pago', fondo: '#DCFCE7', color: '#166534' },
  pagada: { cliente: 'Pagada', prestador: 'Pagada', fondo: '#DCFCE7', color: '#166534' },
  finalizada: { cliente: 'Por confirmar cierre', prestador: 'Finalizada', fondo: '#E0E7FF', color: '#3730A3' },
  cerrada: { cliente: 'Cerrada', prestador: 'Cerrada', fondo: '#F3F4F6', color: '#374151' },
  cancelada: { cliente: 'Cancelada', prestador: 'Cancelada', fondo: '#FEE2E2', color: '#991B1B' },
  en_disputa: { cliente: 'En revisión', prestador: 'En revisión', fondo: '#FEE2E2', color: '#991B1B' },
};

export function EstadoSolicitud({ estado, vista = 'cliente' }) {
  const e = ESTADOS[estado] ?? ESTADOS.cerrada;
  return (
    <View style={[estilos.etiqueta, { backgroundColor: e.fondo }]}>
      <Text style={[estilos.texto, { color: e.color }]}>{e[vista]}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  etiqueta: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  texto: { fontSize: 12, fontWeight: '700' },
});
