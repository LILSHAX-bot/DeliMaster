// Tratamiento de las fotos que suben las personas.
// · Se guardan como WebP de hasta 1600 px por lado: pesan mucho menos y no conservan metadatos,
//   así la ubicación del celular no queda en el archivo.
// · Antes de convertirlas se leen sus datos de cámara para avisar de posibles fotos falsas: una captura
//   o imagen descargada no trae marca ni fecha de cámara, una foto vieja o tomada lejos del lugar del
//   trabajo no corresponde al problema, y algunos programas de edición dejan su nombre en el archivo.
//   Son señales para el maestro y el equipo, no una prueba: los metadatos se pueden borrar o falsificar.
import sharp from 'sharp';
import exifr from 'exifr';
import { distanciaMetros } from './geo.js';

const LADO_MAXIMO = 1600;
const CALIDAD_WEBP = 80;
export const DIAS_FOTO_ANTIGUA = 30;
export const METROS_LEJOS_DEL_LUGAR = 2_000;
const EDITORES = /photoshop|lightroom|gimp|snapseed|picsart|canva|facetune|remini|meitu|pixlr|fotor|airbrush/i;

// Devuelve la imagen como WebP, o null si no se puede procesar (se guarda entonces la original)
export async function aWebp(buffer) {
  try {
    const salida = await sharp(buffer)
      .rotate()   // respeta la orientación de la cámara antes de descartar los metadatos
      .resize({ width: LADO_MAXIMO, height: LADO_MAXIMO, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: CALIDAD_WEBP })
      .toBuffer();
    return { buffer: salida, ext: 'webp', mime: 'image/webp' };
  } catch {
    return null;
  }
}

const numero = (v) => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const fecha = (v) => {
  if (!v) return null;
  // EXIF usa "2026:11:12 18:30:00"
  const d = v instanceof Date ? v : new Date(String(v).replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3'));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

// Los datos de cámara del archivo valen más; si no vienen (el celular los borra al reducir la foto),
// se usan los que la app leyó antes de comprimirla.
export async function leerMetadatos(buffer, informados = null) {
  let m = null;
  try {
    m = await exifr.parse(buffer, {
      pick: ['Make', 'Model', 'Software', 'DateTimeOriginal', 'CreateDate', 'latitude', 'longitude'], gps: true,
    });
  } catch {
    m = null;
  }
  const delArchivo = Boolean(m && (m.Make || m.Model || m.DateTimeOriginal));
  const i = informados ?? {};
  const delDispositivo = Boolean(i.marca || i.modelo || i.fecha);
  if (!delArchivo && !delDispositivo) return { fuente: null };
  return delArchivo
    ? { fuente: 'archivo', camara: [m.Make, m.Model].filter(Boolean).join(' ') || null, tomada_en: fecha(m.DateTimeOriginal ?? m.CreateDate),
      latitud: numero(m.latitude), longitud: numero(m.longitude), software: m.Software ?? null }
    : { fuente: 'dispositivo', camara: [i.marca, i.modelo].filter(Boolean).join(' ') || null, tomada_en: fecha(i.fecha),
      latitud: numero(i.latitud), longitud: numero(i.longitud), software: i.software ?? null };
}

// Señales para el maestro y el equipo. No se guarda la ubicación de la foto, solo su distancia al lugar.
export function revisarFoto(meta, lugar = {}, ahora = new Date()) {
  const alertas = [];
  if (!meta.fuente) alertas.push('sin_datos_de_camara');
  if (meta.tomada_en && ahora - new Date(meta.tomada_en) > DIAS_FOTO_ANTIGUA * 86_400_000) alertas.push('foto_antigua');
  let distancia = null;
  if (meta.latitud != null && meta.longitud != null && lugar.latitud != null && lugar.longitud != null) {
    distancia = Math.round(distanciaMetros(meta.latitud, meta.longitud, Number(lugar.latitud), Number(lugar.longitud)));
    if (distancia > METROS_LEJOS_DEL_LUGAR) alertas.push('lejos_del_lugar');
  }
  if (meta.software && EDITORES.test(meta.software)) alertas.push('editada');
  return { fuente: meta.fuente, camara: meta.camara ?? null, tomada_en: meta.tomada_en ?? null, distancia_m: distancia, alertas };
}
