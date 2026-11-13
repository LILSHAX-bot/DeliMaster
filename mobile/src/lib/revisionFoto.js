import { fechaCorta } from './formato';

// Textos de la revisión de una foto (datos de cámara). Son señales para decidir con más información,
// no una prueba: una foto real puede no traer datos y los datos se pueden alterar.
export function alertasDeFoto(revision) {
  if (!revision) return [];
  return (revision.alertas ?? []).map((a) => {
    switch (a) {
      case 'sin_datos_de_camara': return 'No trae datos de cámara: podría ser una captura de pantalla o una imagen descargada.';
      case 'foto_antigua': return `Fue tomada ${revision.tomada_en ? `el ${fechaCorta(revision.tomada_en)}, ` : ''}hace más de 30 días.`;
      case 'lejos_del_lugar': return `Fue tomada a ${(revision.distancia_m / 1000).toFixed(1).replace('.', ',')} km del lugar del trabajo.`;
      case 'editada': return 'Fue pasada por un programa de edición.';
      default: return null;
    }
  }).filter(Boolean);
}

export const fotoConfiable = (revision) => Boolean(revision?.fuente) && !revision.alertas?.length;
