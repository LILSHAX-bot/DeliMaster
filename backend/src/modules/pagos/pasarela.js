// Pasarela de pago Webpay Plus (Transbank).
// Se aísla en este módulo para que el resto del sistema no dependa del SDK y para que las pruebas
// automáticas puedan reemplazarla (nadie puede "pagar con tarjeta" dentro de una prueba).
import tbk from 'transbank-sdk';

const { WebpayPlus, IntegrationCommerceCodes, IntegrationApiKeys } = tbk;

function crearTransaccion() {
  if (process.env.WEBPAY_AMBIENTE === 'produccion') {
    // En producción se usan las credenciales que Transbank entrega al comercio (variables de entorno)
    return WebpayPlus.Transaction.buildForProduction(process.env.WEBPAY_CODIGO_COMERCIO, process.env.WEBPAY_API_KEY);
  }
  // Ambiente de integración: credenciales públicas de prueba incluidas en el SDK oficial
  return WebpayPlus.Transaction.buildForIntegration(IntegrationCommerceCodes.WEBPAY_PLUS, IntegrationApiKeys.WEBPAY);
}

const webpay = {
  nombre: 'webpay',
  // Crea la transacción: devuelve { token, url } para redirigir al cliente al formulario de pago
  async crear({ ordenCompra, sesion, monto, urlRetorno }) {
    return crearTransaccion().create(ordenCompra, sesion, monto, urlRetorno);
  },
  // Confirma la transacción al volver de Webpay (sin esto el pago no se concreta)
  async confirmar(token) {
    return crearTransaccion().commit(token);
  },
  // Reembolso total (por ejemplo, si la solicitud se canceló mientras el cliente pagaba)
  async reembolsar(token, monto) {
    return crearTransaccion().refund(token, monto);
  },
};

let pasarelaActual = webpay;

export const pasarela = {
  crear: (...a) => pasarelaActual.crear(...a),
  confirmar: (...a) => pasarelaActual.confirmar(...a),
  reembolsar: (...a) => pasarelaActual.reembolsar(...a),
};

// Solo para pruebas automáticas
export function usarPasarela(otra) {
  pasarelaActual = otra ?? webpay;
}
