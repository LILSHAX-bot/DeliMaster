import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { colores } from '../theme';

// "1 d 3 h", "5 h 20 min" o "12:34" (en la última hora se ven los segundos)
export function textoRestante(ms) {
  if (ms <= 0) return 'Plazo vencido';
  const min = Math.floor(ms / 60000);
  if (min >= 24 * 60) return `${Math.floor(min / 1440)} d ${Math.floor((min % 1440) / 60)} h`;
  if (min >= 60) return `${Math.floor(min / 60)} h ${min % 60} min`;
  return `${min}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
}

// Muestra el tiempo que queda hasta `hasta` (HU-05: plazo de respuesta del prestador, un día hábil)
// y avisa con `alVencer` cuando llega a cero. Se pone roja en la última hora.
export function CuentaRegresiva({ hasta, alVencer, estilo }) {
  const calcular = () => Math.max(0, new Date(hasta).getTime() - Date.now());
  const [restante, setRestante] = useState(calcular);

  useEffect(() => {
    const t = setInterval(() => {
      const r = calcular();
      setRestante(r);
      if (r === 0) {
        clearInterval(t);
        alVencer?.();
      }
    }, 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasta]);

  const urgente = restante < 60 * 60000;
  return (
    <Text style={[{ fontWeight: '700', color: urgente ? colores.error : colores.texto }, estilo]}>
      {textoRestante(restante)}
    </Text>
  );
}
