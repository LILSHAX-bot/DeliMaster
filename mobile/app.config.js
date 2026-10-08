// Una base de código, dos apps (como define el informe):
//   DeliMaster Lite → clientes      (por defecto)
//   DeliMaster Pro  → prestadores   (APP_VARIANTE=pro)
// La variante viaja en `extra` y se lee en tiempo de ejecución con expo-constants.
const esPro = process.env.APP_VARIANTE === 'pro';

module.exports = ({ config }) => ({
  ...config,
  name: esPro ? 'DeliMaster Pro' : 'DeliMaster Lite',
  slug: esPro ? 'delimaster-pro' : 'delimaster-lite',
  scheme: esPro ? 'delimasterpro' : 'delimaster',
  ios: { ...config.ios, bundleIdentifier: esPro ? 'cl.delimaster.pro' : 'cl.delimaster.lite' },
  // OWASP M9: sin respaldo automático de los datos de la app en la nube de Google
  android: { ...config.android, package: esPro ? 'cl.delimaster.pro' : 'cl.delimaster.lite', allowBackup: false },
  extra: { ...config.extra, variante: esPro ? 'pro' : 'lite' },
});
