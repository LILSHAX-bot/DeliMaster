import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rutasSalud } from './routes/salud.js';
import { rutasAuth } from './modules/auth/auth.rutas.js';
import { rutaNoEncontrada, manejadorErrores } from './middlewares/errores.js';

// La app se construye por separado del servidor para poder probarla sin abrir un puerto.
export function crearApp() {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  // Índice de la API: útil al abrir http://localhost:3000 en el navegador
  app.get('/', (_req, res) => {
    res.json({
      servicio: 'DeliMaster API',
      version: '0.1.0',
      rutas: {
        'GET /api/salud': 'Estado del servicio',
        'POST /api/auth/registro': 'Crear cuenta de cliente o prestador (HU-10)',
        'POST /api/auth/login': 'Iniciar sesión (HU-10)',
        'GET /api/auth/yo': 'Datos del usuario con sesión (requiere token)',
      },
    });
  });

  app.use('/api/salud', rutasSalud);
  app.use('/api/auth', rutasAuth);

  app.use(rutaNoEncontrada);
  app.use(manejadorErrores);
  return app;
}
