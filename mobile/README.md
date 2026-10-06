# DeliMaster Lite (app del cliente)

App en React Native con Expo SDK 57 y Expo Router. Las pantallas están en `src/app/`.

## Pantallas actuales
| Ruta | Pantalla | Historia |
|---|---|---|
| `/login` | Inicio de sesión | HU-10 |
| `/registro` | Registro de cliente | HU-10 |
| `/` | Catálogo filtrable por categoría y comuna | HU-01, HU-07 |
| `/prestador/[id]` | Perfil del prestador | HU-02 |

## Probar en el celular
1. Instala **Expo Go** (Play Store / App Store).
2. Celular y computador en la **misma red**.
3. Copia `.env.example` como `.env.local` y pon la IP de tu computador.
4. Con el backend corriendo (`cd ../backend` → `npm.cmd run dev`):
   ```bash
   npm.cmd start
   ```
5. Escanea el código QR con Expo Go (Android) o con la cámara (iOS).

Si el celular no conecta, Windows probablemente está bloqueando Node.js: en
"Firewall de Windows Defender → Permitir una aplicación" habilita **Node.js** en redes **privadas**.

## Probar en el navegador
```bash
npm.cmd run web
```
