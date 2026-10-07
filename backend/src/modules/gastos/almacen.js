// Almacenamiento de las fotos de boletas.
// En desarrollo se guardan en backend/uploads/boletas (excluida de Git). En producción este módulo
// se reemplaza por un almacenamiento de objetos (como indica la arquitectura del informe).
import { mkdir, writeFile, readFile, unlink } from 'node:fs/promises';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';

const CARPETA = process.env.CARPETA_BOLETAS
  ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'uploads', 'boletas');
const MAX_BYTES = 6 * 1024 * 1024;

// Solo imágenes JPEG, PNG o WebP, reconocidas por su contenido (no por lo que diga el cliente)
function tipoDeImagen(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return { ext: 'png', mime: 'image/png' };
  if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
  return null;
}

export function decodificarImagen(base64) {
  const limpio = String(base64).replace(/^data:image\/\w+;base64,/, '');
  const buffer = Buffer.from(limpio, 'base64');
  if (!buffer.length) throw new AppError('La imagen está vacía', 422, 'IMAGEN_INVALIDA');
  if (buffer.length > MAX_BYTES) throw new AppError('La foto es demasiado grande (máximo 6 MB)', 413, 'IMAGEN_MUY_GRANDE');
  const tipo = tipoDeImagen(buffer);
  if (!tipo) throw new AppError('Solo se aceptan fotos JPG, PNG o WebP', 422, 'IMAGEN_INVALIDA');
  return { buffer, ...tipo };
}

export async function guardar({ buffer, ext }) {
  await mkdir(CARPETA, { recursive: true });
  const archivo = `${randomUUID()}.${ext}`;
  await writeFile(path.join(CARPETA, archivo), buffer);
  return archivo;
}

export async function leer(archivo) {
  return readFile(path.join(CARPETA, path.basename(archivo)));
}

export async function eliminar(archivo) {
  await unlink(path.join(CARPETA, path.basename(archivo))).catch(() => {});
}

// ------------------------------------------------------------------ enlaces firmados
// Las boletas son privadas: se entregan con un enlace que solo sirve para esa boleta y vence en 1 hora.
// Así la app puede mostrarlas en <Image> (que no envía el token de sesión) sin exponerlas.
const firmar = (boletaId, vence) => createHmac('sha256', config.jwtSecret).update(`boleta:${boletaId}:${vence}`).digest('hex');

export function urlFirmada(urlApi, boletaId, segundos = 3600) {
  const vence = Math.floor(Date.now() / 1000) + segundos;
  return `${urlApi}/boletas/${boletaId}/imagen?vence=${vence}&firma=${firmar(boletaId, vence)}`;
}

export function firmaValida(boletaId, vence, firma) {
  if (!/^\d+$/.test(String(vence)) || Number(vence) < Date.now() / 1000) return false;
  const esperada = Buffer.from(firmar(boletaId, vence));
  const recibida = Buffer.from(String(firma ?? ''));
  return esperada.length === recibida.length && timingSafeEqual(esperada, recibida);
}
