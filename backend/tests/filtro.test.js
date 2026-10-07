// HU-04: pruebas del filtro anti-fuga (sin base de datos).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analizarMensaje } from '../src/modules/mensajes/filtro.js';

const bloquea = (texto, motivo) => {
  const r = analizarMensaje(texto);
  assert.equal(r.bloqueado, true, `debió bloquear: "${texto}"`);
  if (motivo) assert.ok(r.motivos.includes(motivo), `"${texto}" debió marcarse como ${motivo}; fue ${r.motivos}`);
};
const permite = (texto) => {
  const r = analizarMensaje(texto);
  assert.equal(r.bloqueado, false, `no debió bloquear: "${texto}" (${r.motivos})`);
};

test('bloquea teléfonos en sus formatos habituales', () => {
  bloquea('mi número es +56 9 8765 4321', 'telefono');
  bloquea('llámame al 987654321', 'telefono');
  bloquea('9-87-65-43-21', 'telefono');
  bloquea('9.8765.4321', 'telefono');
  bloquea('(42) 2 123 456', 'telefono');
});

test('bloquea teléfonos escritos en palabras', () => {
  bloquea('nueve ocho siete seis cinco cuatro tres dos uno', 'telefono');
  bloquea('9 ocho 7 seis 5 cuatro 3 dos 1', 'telefono');
});

test('bloquea correos, aunque escriban "arroba" y "punto"', () => {
  bloquea('escríbeme a juan.soto@gmail.com', 'correo');
  bloquea('juansoto arroba gmail punto com', 'correo');
});

test('bloquea datos bancarios e intentos de pago por fuera', () => {
  bloquea('te paso mi cuenta rut', 'datos_bancarios');
  bloquea('mejor transfiéreme directo y te hago descuento', 'datos_bancarios');
  bloquea('deposita en BancoEstado', 'datos_bancarios');
  bloquea('mi rut 12.345.678-9');
});

test('bloquea contactos por otras aplicaciones y enlaces', () => {
  bloquea('háblame por wsp', 'contacto_externo');
  bloquea('agrégame a WhatsApp', 'contacto_externo');
  bloquea('mira mis trabajos en instagram', 'contacto_externo');
  bloquea('ve mi página www.maestrojuan.cl', 'enlace');
});

test('permite una conversación normal de trabajo', () => {
  permite('Hola, ¿puede venir mañana a las 10?');
  permite('El árbol mide como 8 metros, tiene ramas sobre el techo');
  permite('Serían $45.000 con materiales incluidos');
  permite('Cobro 45000 pesos, demoro dos horas');
  permite('Llego en 20 minutos, voy con 2 ayudantes');
  permite('Necesito una escalera de 6 metros');
});

test('el aviso explica qué se bloqueó', () => {
  const r = analizarMensaje('mi wsp es 987654321');
  assert.match(r.aviso, /teléfono/);
  assert.match(r.aviso, /otras aplicaciones/);
});
