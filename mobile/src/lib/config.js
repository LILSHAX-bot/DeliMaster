import { Platform } from 'react-native';

// Dirección de la API.
// - En web (Safari/Chrome): se usa el mismo computador desde el que se abrió la página,
//   así funciona con cualquier red (Wi-Fi de la casa, punto de acceso del celular) sin cambiar nada.
// - En el celular con Expo Go: la IP del computador, configurada en mobile/.env.local.
export const API_URL = Platform.OS === 'web' && typeof window !== 'undefined'
  ? `${window.location.protocol}//${window.location.hostname}:3000/api`
  : (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000/api');
