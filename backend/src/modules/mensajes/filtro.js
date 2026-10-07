// HU-04: filtro anti-fuga del chat.
// Mientras el pago no está asegurado, impide compartir datos que permitan cerrar el trato
// por fuera de la plataforma (teléfonos, correos, datos bancarios, redes de mensajería).
// Está pensado para resistir los trucos habituales: espacios o guiones entre dígitos,
// números escritos en palabras, "arroba" en vez de @, abreviaturas como "wsp".

const DIGITOS_EN_PALABRAS = {
  cero: '0', uno: '1', una: '1', dos: '2', tres: '3', cuatro: '4',
  cinco: '5', seis: '6', siete: '7', ocho: '8', nueve: '9',
};

function normalizar(texto) {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// "nueve ocho siete" → "9 8 7"
function palabrasADigitos(texto) {
  return texto.replace(/\b(cero|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\b/g, (p) => DIGITOS_EN_PALABRAS[p]);
}

const REGLAS = [
  {
    motivo: 'telefono',
    // 8 o más dígitos aunque estén separados por espacios, puntos, guiones o paréntesis.
    // Cubre celulares (+56 9 1234 5678), fijos, RUT y números de cuenta.
    probar: (t) => /\+?\d(?:[\s.\-()/]{0,3}\d){7,}/.test(t),
  },
  {
    motivo: 'correo',
    probar: (t) => /[a-z0-9._%+-]+\s*(?:@|\(at\)|\[at\]|\barroba\b)\s*[a-z0-9-]+\s*(?:\.|\bpunto\b)\s*[a-z]{2,}/.test(t),
  },
  {
    motivo: 'datos_bancarios',
    probar: (t) => /\b(cuenta\s*(?:rut|corriente|vista)|cuentarut|cta\.?\s*(?:cte|rut|vista)|n(?:u|ú)mero\s+de\s+cuenta|n(?:ro|°|º)\.?\s+de\s+cuenta|transfer(?:encia|ir|ime|ile|i|ido)|transfiere|deposit(?:o|a|ar|ame|ale)|bancoestado|banco\s+estado|rut\s*:?\s*\d)/.test(t),
  },
  {
    motivo: 'contacto_externo',
    probar: (t) => /\b(whats?app|wsp|wasap|guasap|wa\.me|telegram|instagram|insta|facebook|messenger|mi\s+(?:numero|fono|cel(?:u|ular)?|whats?app|wsp|correo|mail|instagram|insta)|llam(?:a|e)me|te\s+llamo)\b/.test(t),
  },
  {
    motivo: 'enlace',
    probar: (t) => /(https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|cl|net|org|me|ly)\b)/.test(t),
  },
];

const MENSAJES = {
  telefono: 'números de teléfono o de cuenta',
  correo: 'correos electrónicos',
  datos_bancarios: 'datos bancarios o de transferencia',
  contacto_externo: 'contactos por otras aplicaciones',
  enlace: 'enlaces',
};

export function analizarMensaje(texto) {
  // Los montos con signo $ son parte normal de la conversación ("$45.000"): no cuentan como número.
  const base = palabrasADigitos(normalizar(texto)).replace(/\$\s*[\d.,]+/g, ' ');
  const motivos = REGLAS.filter((r) => r.probar(base)).map((r) => r.motivo);
  return {
    bloqueado: motivos.length > 0,
    motivos,
    aviso: motivos.length
      ? `Por tu seguridad, no se pueden compartir ${motivos.map((m) => MENSAJES[m]).join(', ')} hasta que el pago esté protegido en DeliMaster.`
      : null,
  };
}
