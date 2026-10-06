// Pruebas unitarias sin base de datos.
process.env.NODE_ENV = 'test';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizarComuna, COMUNAS_NUBLE } from '../src/utils/comunas.js';

const { puntajeReputacion } = await import('../src/modules/prestadores/prestadores.servicio.js');

test('Ñuble tiene 21 comunas', () => {
  assert.equal(COMUNAS_NUBLE.length, 21);
});

test('normaliza comunas sin importar tildes, mayúsculas ni espacios', () => {
  assert.equal(normalizarComuna('chillan'), 'Chillán');
  assert.equal(normalizarComuna('  SAN   CARLOS '), 'San Carlos');
  assert.equal(normalizarComuna('niquen'), 'Ñiquén');
  assert.equal(normalizarComuna('Santiago'), null);
});

test('puntaje de reputación: un prestador nuevo parte en 4,0', () => {
  assert.equal(puntajeReputacion(0, 0), 4);
});

test('puntaje de reputación: el volumen de reseñas pesa', () => {
  assert.ok(puntajeReputacion(4.8, 40) > puntajeReputacion(5, 1));
  assert.ok(puntajeReputacion(3, 10) < puntajeReputacion(0, 0));
});
