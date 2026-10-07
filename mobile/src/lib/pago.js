import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { api } from './api';

// HU-03: inicia el pago en garantía con Webpay y lleva al cliente al formulario de Transbank.
// Al terminar, Transbank devuelve al cliente a la pantalla de la solicitud con ?pago=aprobado|rechazado|cancelado.
export async function pagarConWebpay(solicitudId) {
  const ruta = `/solicitud/${solicitudId}`;

  if (Platform.OS === 'web') {
    const { url_pago } = await api.post(`/solicitudes/${solicitudId}/pago`, { volver_a: `${window.location.origin}${ruta}` });
    window.location.href = url_pago; // la página completa va a Webpay y vuelve
    return null;
  }

  // Celular: navegador seguro dentro de la app; vuelve por el enlace profundo de DeliMaster
  const volverA = Linking.createURL(ruta);
  const { url_pago } = await api.post(`/solicitudes/${solicitudId}/pago`, { volver_a: volverA });
  const r = await WebBrowser.openAuthSessionAsync(url_pago, volverA);
  if (r.type === 'success') return new URL(r.url).searchParams.get('pago');
  return 'cancelado';
}
