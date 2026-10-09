import { useState } from 'react';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colores, crearEstilos, espacio, radio } from '../theme';

// Botón que abre una lista con las comunas de Ñuble. valor = null significa "todas".
export function SelectorComuna({ comunas, valor, onCambio }) {
  const [abierto, setAbierto] = useState(false);
  const elegir = (c) => {
    onCambio(c);
    setAbierto(false);
  };
  return (
    <>
      <Pressable style={estilos.boton} onPress={() => setAbierto(true)} accessibilityRole="button"
        accessibilityLabel={`Comuna: ${valor ?? 'todas'}. Cambiar`}>
        <Text style={estilos.botonTexto}>📍 {valor ?? 'Todas las comunas'}</Text>
        <Text style={estilos.cambiar}>Cambiar</Text>
      </Pressable>

      <Modal visible={abierto} animationType="slide" onRequestClose={() => setAbierto(false)}>
        <SafeAreaView style={estilos.modal}>
          <View style={estilos.cabecera}>
            <Text style={estilos.titulo}>Elige tu comuna</Text>
            <Pressable onPress={() => setAbierto(false)} accessibilityRole="button">
              <Text style={estilos.cerrar}>Cerrar</Text>
            </Pressable>
          </View>
          <FlatList
            data={[null, ...comunas]}
            keyExtractor={(c) => c ?? 'todas'}
            renderItem={({ item }) => (
              <Pressable style={estilos.opcion} onPress={() => elegir(item)} accessibilityRole="button">
                <Text style={[estilos.opcionTexto, item === valor && estilos.opcionActiva]}>
                  {item ?? 'Todas las comunas'}{item === valor ? '  ✓' : ''}
                </Text>
              </Pressable>
            )}
          />
        </SafeAreaView>
      </Modal>
    </>
  );
}

const estilos = crearEstilos((colores) => ({
  boton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colores.superficie,
    borderWidth: 1,
    borderColor: colores.bordeTarjeta,
    borderRadius: radio.pildora,
    paddingHorizontal: espacio.m + 4,
    height: 48,
    boxShadow: colores.sombra,
  },
  botonTexto: { color: colores.texto, fontSize: 15 },
  cambiar: { color: colores.primarioOscuro, fontWeight: '700', backgroundColor: colores.primarioSuave, borderRadius: radio.pildora, paddingHorizontal: 12, paddingVertical: 4, overflow: 'hidden' },
  modal: { flex: 1, backgroundColor: colores.superficie },
  cabecera: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: espacio.m,
    borderBottomWidth: 1,
    borderBottomColor: colores.borde,
  },
  titulo: { fontSize: 18, fontWeight: '700', color: colores.texto },
  cerrar: { color: colores.primario, fontSize: 16, fontWeight: '600' },
  opcion: { paddingVertical: 14, paddingHorizontal: espacio.m, borderBottomWidth: 1, borderBottomColor: colores.fondo },
  opcionTexto: { fontSize: 16, color: colores.texto },
  opcionActiva: { color: colores.primario, fontWeight: '700' },
}));
