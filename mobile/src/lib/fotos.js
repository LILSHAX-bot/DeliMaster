import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

// En la web no hay cámara directa: se abre el selector de archivos, que en el celular ofrece
// tomar la foto o elegirla de la galería
export const CAMARA_DIRECTA = Platform.OS !== 'web';

// Elegir una foto con la cámara o desde la galería (ambas apps).
// Devuelve { base64, uri, metadatos } o null si se cancela; lanza un error si no hay permiso de cámara.
// `metadatos` son los datos de cámara de la foto original (marca, modelo, fecha, ubicación y programa),
// leídos antes de comprimirla: el servidor los usa para avisar de posibles fotos falsas o ajenas.
export async function elegirFoto(desdeCamara) {
  const opciones = { mediaTypes: ['images'], quality: 0.6, base64: true, exif: true };
  const camara = desdeCamara && CAMARA_DIRECTA;
  if (camara) {
    const permiso = await ImagePicker.requestCameraPermissionsAsync();
    if (!permiso.granted) throw new Error('Necesitamos permiso para usar la cámara.');
  }
  const r = camara ? await ImagePicker.launchCameraAsync(opciones) : await ImagePicker.launchImageLibraryAsync(opciones);
  const foto = r.canceled ? null : r.assets?.[0];
  if (!foto?.base64) return null;
  if (Platform.OS === 'web') {
    const metadatos = await leerEnWeb(foto);
    return { ...(await reducirEnWeb(foto)), metadatos };
  }
  return { base64: foto.base64, uri: foto.uri, metadatos: desdeExif(foto.exif) };
}

const numero = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const textoCorto = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

// Datos de cámara en el formato que espera el servidor. En iOS vienen agrupados ({TIFF}, {Exif}, {GPS})
// y en Android como etiquetas sueltas; la latitud y longitud llegan positivas, con su hemisferio aparte.
export function desdeExif(exif) {
  if (!exif || typeof exif !== 'object') return null;
  const tiff = exif['{TIFF}'] ?? {};
  const ex = exif['{Exif}'] ?? {};
  const gps = exif['{GPS}'] ?? {};
  let latitud = numero(exif.GPSLatitude ?? gps.Latitude);
  let longitud = numero(exif.GPSLongitude ?? gps.Longitude);
  if (latitud != null && (exif.GPSLatitudeRef ?? gps.LatitudeRef) === 'S') latitud = -Math.abs(latitud);
  if (longitud != null && (exif.GPSLongitudeRef ?? gps.LongitudeRef) === 'W') longitud = -Math.abs(longitud);
  const datos = {
    marca: textoCorto(exif.Make ?? tiff.Make, 60),
    modelo: textoCorto(exif.Model ?? tiff.Model, 60),
    fecha: textoCorto(exif.DateTimeOriginal ?? ex.DateTimeOriginal ?? exif.DateTime ?? tiff.DateTime, 40),
    software: textoCorto(exif.Software ?? tiff.Software, 80),
    ...(latitud != null && longitud != null ? { latitud, longitud } : {}),
  };
  return Object.values(datos).some((v) => v != null) ? datos : null;
}

// En la web los datos de cámara se leen del archivo original, antes de pasarlo por el lienzo
// (que los elimina). Si no se pueden leer, la foto se sube igual.
async function leerEnWeb(foto) {
  try {
    const { default: exifr } = await import('exifr/dist/lite.umd.js');
    const bytes = foto.file?.arrayBuffer
      ? new Uint8Array(await foto.file.arrayBuffer())
      : Uint8Array.from(atob(foto.base64), (c) => c.charCodeAt(0));
    const m = await exifr.parse(bytes, { gps: true });
    if (!m) return null;
    const fecha = m.DateTimeOriginal ?? m.CreateDate;
    return desdeExif({
      Make: m.Make, Model: m.Model, Software: m.Software,
      DateTimeOriginal: fecha instanceof Date ? fecha.toISOString() : fecha,
      GPSLatitude: m.latitude, GPSLongitude: m.longitude,   // exifr ya las entrega con signo
    });
  } catch {
    return null;
  }
}

// En la web la foto llega tal cual (la del iPhone puede pesar varios MB): se reduce a 1600 px por lado
// y se comprime antes de subirla. Si el navegador no puede, se usa la original.
async function reducirEnWeb(foto) {
  try {
    const img = new window.Image();
    img.src = foto.uri;
    await img.decode();
    const escala = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(img.naturalWidth * escala);
    lienzo.height = Math.round(img.naturalHeight * escala);
    lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height);
    const uri = lienzo.toDataURL('image/jpeg', 0.7);
    return { base64: uri.split(',')[1], uri };
  } catch {
    return { base64: foto.base64, uri: foto.uri };
  }
}

// Cuerpo para subir una foto: incluye los datos de cámara solo si los hay
export const cuerpoFoto = (foto, extra = {}) => ({
  imagen_base64: foto.base64, ...extra, ...(foto.metadatos ? { metadatos: foto.metadatos } : {}),
});
