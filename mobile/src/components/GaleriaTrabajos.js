import { useState } from 'react';
import { Image, Modal, Pressable, Text, View } from 'react-native';
import { crearEstilos, espacio, radio } from '../theme';

// Fotos de trabajos que el maestro ya hizo (su portafolio, como un currículum visual).
// En el perfil público solo se ven; en DeliMaster Pro el maestro puede quitarlas (`alQuitar`).
export function GaleriaTrabajos({ fotos, alQuitar }) {
  const [ampliada, setAmpliada] = useState(null);
  return (
    <>
      <View style={estilos.grilla}>
        {fotos.map((f, i) => (
          <Pressable key={f.id} onPress={() => setAmpliada(f)} style={estilos.celda}
            accessibilityRole="imagebutton" accessibilityLabel={f.descripcion ? `Trabajo: ${f.descripcion}` : `Trabajo ${i + 1}`}>
            <Image source={{ uri: f.url }} style={estilos.miniatura} />
            {f.descripcion ? <Text style={estilos.pie} numberOfLines={2}>{f.descripcion}</Text> : null}
          </Pressable>
        ))}
      </View>

      <Modal visible={Boolean(ampliada)} transparent animationType="fade" onRequestClose={() => setAmpliada(null)}>
        <Pressable style={estilos.fondoModal} onPress={() => setAmpliada(null)} accessibilityRole="button" accessibilityLabel="Cerrar foto">
          {ampliada ? (
            <>
              <Image source={{ uri: ampliada.url }} style={estilos.ampliada} resizeMode="contain" />
              {ampliada.descripcion ? <Text style={estilos.pieModal}>{ampliada.descripcion}</Text> : null}
              {alQuitar ? (
                <Pressable onPress={() => { alQuitar(ampliada); setAmpliada(null); }} style={estilos.quitar}
                  accessibilityRole="button" accessibilityLabel="Quitar del portafolio">
                  <Text style={estilos.quitarTexto}>Quitar del portafolio</Text>
                </Pressable>
              ) : null}
              <Text style={estilos.pieModal}>Toca para cerrar</Text>
            </>
          ) : null}
        </Pressable>
      </Modal>
    </>
  );
}

const estilos = crearEstilos((colores) => ({
  grilla: { flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s },
  celda: { width: '31%', minWidth: 96 },
  miniatura: { width: '100%', aspectRatio: 1, borderRadius: radio.s, backgroundColor: colores.fondo },
  pie: { fontSize: 13, color: colores.textoSuave, marginTop: 4 },
  fondoModal: { flex: 1, backgroundColor: 'rgba(0,0,0,0.88)', alignItems: 'center', justifyContent: 'center', padding: espacio.m },
  ampliada: { width: '100%', height: '70%' },
  pieModal: { color: '#FFFFFF', fontSize: 15, marginTop: espacio.s, textAlign: 'center' },   // sobre el fondo negro
  quitar: { marginTop: espacio.m, borderWidth: 1, borderColor: '#FCA5A5', borderRadius: radio.s, paddingVertical: 10, paddingHorizontal: espacio.m },
  quitarTexto: { color: '#FCA5A5', fontWeight: '700', fontSize: 15 },
}));
