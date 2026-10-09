import { Pressable, Text, View } from 'react-native';
import { colores, crearEstilos, espacio, radio } from '../theme';
import { Estrellas } from './Estrellas';

export function iniciales(nombre) {
  return nombre.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
}

export function TarjetaPrestador({ prestador, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Ver perfil de ${prestador.nombre}`}
      style={({ pressed }) => [estilos.tarjeta, pressed && { opacity: 0.9 }]}
    >
      <View style={estilos.avatar}>
        <Text style={estilos.avatarTexto}>{iniciales(prestador.nombre)}</Text>
      </View>
      <View style={estilos.cuerpo}>
        <View style={estilos.fila}>
          <Text style={estilos.nombre} numberOfLines={1}>{prestador.nombre}</Text>
          <Estrellas promedio={prestador.calificacion_promedio} total={prestador.total_resenas} />
        </View>
        <Text style={estilos.categorias} numberOfLines={1}>
          {prestador.categorias.map((c, i) => (
            <Text key={c.slug}>
              {i > 0 ? ' · ' : ''}{c.nombre}
              {/* El verde se reserva para lo verificado con un organismo oficial */}
              {c.verificada ? <Text style={estilos.verificado}> ✓ Verificado</Text> : null}
            </Text>
          ))}
        </Text>
        {prestador.descripcion ? (
          <Text style={estilos.descripcion} numberOfLines={2}>{prestador.descripcion}</Text>
        ) : null}
        <Text style={estilos.comunas} numberOfLines={1}>📍 {prestador.comunas_atendidas.join(', ')}</Text>
      </View>
    </Pressable>
  );
}

const estilos = crearEstilos((colores) => ({
  tarjeta: {
    flexDirection: 'row',
    backgroundColor: colores.superficie,
    borderRadius: radio.m,
    padding: espacio.m,
    marginBottom: espacio.m,
    borderWidth: 1,
    borderColor: colores.borde,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colores.primarioSuave,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: espacio.m,
  },
  avatarTexto: { color: colores.primarioOscuro, fontWeight: '700', fontSize: 18 },
  cuerpo: { flex: 1 },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: espacio.s },
  nombre: { flex: 1, fontSize: 16, fontWeight: '700', color: colores.texto },
  categorias: { color: colores.texto, fontSize: 13, marginTop: 2, fontWeight: '600' },
  verificado: { color: colores.verificado },
  descripcion: { color: colores.textoSuave, fontSize: 14, marginTop: espacio.xs },
  comunas: { color: colores.textoSuave, fontSize: 13, marginTop: espacio.xs },
}));
