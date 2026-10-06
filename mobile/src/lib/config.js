// Dirección de la API. En el celular debe ser la IP del computador en la red local
// (no "localhost"): se configura en mobile/.env con EXPO_PUBLIC_API_URL.
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000/api';
